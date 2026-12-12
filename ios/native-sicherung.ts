/*
 * Redion iOS – native Sicherungen und Dateiexporte.
 *
 * Die Website und PWA laden diese Datei niemals: Codemagic buendelt sie
 * ausschliesslich in das iOS-www. Der Inhalt der Web-App bleibt gleich.
 *
 * Im App-Container:
 *   Dateien → Auf meinem iPhone → Redion → Backups   (.json/.redion)
 *   Dateien → Auf meinem iPhone → Redion → Exporte   (PDF, Fotos usw.)
 *
 * Die Share Sheet bietet eine zweite Kopie ausserhalb der App an.
 * Eine Kopie in diesem Container wird beim Deinstallieren geloescht!
 */
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Haptics } from '@capacitor/haptics';
import { Browser } from '@capacitor/browser';
import { createNativeFileExporter } from './native-file-export.mjs';
import { withNativeExportFeedback } from './native-export-feedback.mjs';
import { startIosNativeFeel } from './native-feel.mjs';
import { installIosNativeLayout } from './native-layout.mts';
import { installIosSettingsNavigation } from './native-settings-navigation.mts';
import { createHomeShortcutRouter } from './home-shortcuts.mjs';
import { enableIosSafariLinks } from './native-safari-links.mjs';
import { createIosShareInbox } from './incoming-share.mjs';
import { createIosShareReadiness } from './incoming-share-readiness.mjs';
import { createNativeDocumentInbox } from './native-documents.mts';

// The same global lexical store used by Redion's classic browser scripts.
// A Share Extension never sees these objects; only the foreground host does.
declare const Store: any;
declare const App: any;
declare const Ereignisse: any;
declare const DeviceIntegration: any;
declare const Register: { menueband?: { melde: (eintrag: {
  reiter: string;
  gruppe: string;
  id: string;
  name: string;
  zeichen: string;
  hinweis: string;
  gross: boolean;
  tun: () => void;
}) => boolean } };
declare const UI: { toast: (message: string) => void };

const REDHOME_RUFANLAGE = 'http://redhome/inhalte/Rufanlage-6-V-Glocke-und-12-V-Tueroeffner.html';
const REDHOME_RUFANLAGE_TITEL = 'Rufanlage · 6-V-Glocke und 12-V-Türöffner';
declare const Konten: { darf: (aktion: string, seite?: string) => boolean };

function starteRedHomeOrdner(ready: () => boolean) {
  const code = 'ios.redhome.rufanlage.v1';
  let laeuft = false;
  let fertig = false;
  let versuche = 0;
  let warten: ReturnType<typeof setTimeout> | undefined;
  const darf = (seite?: string) => typeof Konten === 'undefined' ||
    typeof Konten.darf !== 'function' || (seite ? Konten.darf('bearbeiten', seite) : Konten.darf('bearbeiten'));
  const vorhanden = (seite: any) => seite?.alive !== false && seite?.type === 'page';

  const beenden = () => {
    fertig = true;
    clearTimeout(warten);
    window.removeEventListener('hashchange', versuchen);
    window.removeEventListener('focus', versuchen);
    document.removeEventListener('visibilitychange', versuchen);
  };
  async function ablegen() {
    if (!ready() || typeof Store === 'undefined' || !Store?.cache || !darf() ||
        typeof Store.rootPages !== 'function' || typeof Store.flush !== 'function' ||
        Store.speichertNicht?.()) return;
    if (Store.getMeta(code)) { beenden(); return; }

    const wurzel = Store.rootPages();
    const name = wurzel.some((p: any) => p.text === 'Schaltungen' && (p.heftArt !== 'fach' || !darf(p.id)))
      ? 'Schaltungen · REDHome' : 'Schaltungen';
    const ordner = wurzel.find((p: any) => vorhanden(p) && p.text === name &&
      p.heftArt === 'fach' && darf(p.id)) || Store.addPage(null, { text: name, icon: '📁', heftArt: 'fach' });
    if (!ordner?.id) return;
    const seite = Store.childrenOf(ordner.id).find((p: any) => vorhanden(p) &&
      p.text === REDHOME_RUFANLAGE_TITEL && darf(p.id)) ||
      Store.addPage(ordner.id, { text: REDHOME_RUFANLAGE_TITEL, icon: '⚡' });
    if (!seite?.id) return;
    if (!Store.childrenOf(seite.id).some((b: any) => b.type === 'bookmark' && b.src === REDHOME_RUFANLAGE)) {
      Store.addBlock(seite.id, 'bookmark', { text: 'Rufanlage starten', src: REDHOME_RUFANLAGE });
    }
    await Store.flush();
    if (Store.speichertNicht?.()) return;
    Store.setMeta(code, true);
    await Store.flush();
    beenden();
  }
  function versuchen() {
    if (fertig || laeuft || document.hidden) return;
    if (!ready()) {
      clearTimeout(warten);
      if (versuche++ < 50) warten = setTimeout(versuchen, 400);
      return;
    }
    laeuft = true;
    void ablegen().catch(error => console.warn('[REDHome] Rufanlage konnte nicht abgelegt werden.', error))
      .finally(() => { laeuft = false; });
  }

  // The bookmark is rendered by Redion. Only this exact URL can use the local
  // HTTP viewer exception. All other links use their existing route rules.
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey ||
        event.metaKey || event.altKey || event.shiftKey || !(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>('a[href][target="_blank"]');
    if (link?.href !== REDHOME_RUFANLAGE || link.hasAttribute('download')) return;
    event.preventDefault();
    oeffneRedHome(REDHOME_RUFANLAGE);
  }, true);
  window.addEventListener('hashchange', versuchen);
  window.addEventListener('focus', versuchen);
  document.addEventListener('visibilitychange', versuchen);
  versuchen();
}

const REDHOME = 'http://redhome/';
const REDHOME_EINSTELLUNGEN = REDHOME + 'einstellungen';

function oeffneRedHome(ziel: string) {
  if (ziel !== REDHOME && ziel !== REDHOME_EINSTELLUNGEN && ziel !== REDHOME_RUFANLAGE) return;
  void Browser.open({ url: ziel, presentationStyle: 'fullscreen' }).catch(() => {
    const meldung = 'REDHome konnte nicht geöffnet werden. Prüfe die Verbindung zu Tailscale.';
    if (typeof UI !== 'undefined') UI.toast(meldung);
    else alert(meldung);
  });
}

function integriereRedHomeEinstellungen() {
  if (typeof DeviceIntegration === 'undefined' || typeof DeviceIntegration.overview !== 'function') return;
  const bisher = DeviceIntegration.overview;
  DeviceIntegration.overview = () => '<section class="dev-overview" aria-label="REDHome">' +
    '<h3>REDHome</h3><dl><dt>Mini-PC</dt><dd>Feste Adresse <code>redhome</code> über Tailscale</dd></dl>' +
    '<div class="dev-actions"><button type="button" data-redhome="inhalte">REDHome-Inhalte öffnen</button>' +
    '<button type="button" data-redhome="einstellungen">Verbindung und Aktualisierung</button></div>' +
    '</section>' + bisher();
  document.addEventListener('click', event => {
    const button = event.target instanceof Element && event.target.closest<HTMLElement>('button[data-redhome]');
    if (!button || event.defaultPrevented) return;
    if (button.dataset.redhome === 'inhalte') oeffneRedHome(REDHOME);
    if (button.dataset.redhome === 'einstellungen') oeffneRedHome(REDHOME_EINSTELLUNGEN);
  });
}

function registerRedHomeInhalte() {
  if (typeof Register === 'undefined' || !Register.menueband) return;
  Register.menueband.melde({
    reiter: 'elektro',
    gruppe: 'Üben',
    id: 'e-redhome-inhalte',
    name: 'REDHome-Inhalte',
    zeichen: 'bolt',
    gross: true,
    hinweis: 'Schaltungslabor und neue Dateien vom Mini-PC. Tailscale muss verbunden sein.',
    tun: () => {
      // Open the fixed Tailnet entry in the isolated iOS browser sheet.
      // Do not navigate the Capacitor web view or pass it Redion data.
      oeffneRedHome(REDHOME);
    }
  });
}

const saveFile = withNativeExportFeedback(createNativeFileExporter({
  filesystem: Filesystem,
  share: Share,
  directory: Directory.Documents,
  createId: () => crypto.randomUUID(),
  now: () => new Date()
}), {
  haptics: Haptics,
  document,
  quiet: () => document.body?.dataset?.bewegung === 'ruhig'
});

async function saveBackup(blob: Blob, name: string) {
  if (!/^redion-sicherung-\d{4}-\d{2}-\d{2}\.(json|redion)$/.test(name)) {
    throw new Error('Unerwarteter Sicherungsname.');
  }
  return saveFile(blob, name, 'Backups');
}

async function exportAttachment(blob: Blob, name: string) {
  return saveFile(blob, name, 'Exporte');
}

if (Capacitor.getPlatform() === 'ios' && Capacitor.isNativePlatform()) {
  (globalThis as any).RedionNativeSicherung = Object.freeze({ speichern: saveBackup });
  (globalThis as any).RedionNativeDateien = Object.freeze({ speichern: exportAttachment });

  // The web/PWA never loads this module. Do not alter Redion's routes,
  // TabShelf gestures, documents or CSS: only tell native UIKit when
  // touch selection and the existing theme change.
  const prepare = () => {
    installIosNativeLayout(document);
    installIosSettingsNavigation(document);
    registerRedHomeInhalte();
    integriereRedHomeEinstellungen();
    return startIosNativeFeel({
    document,
    haptics: Haptics,
    bars: SystemBars,
    styles: SystemBarsStyle,
    statusBar: SystemBarType.StatusBar,
    quiet: () => document.body?.dataset?.bewegung === 'ruhig'
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', prepare, { once: true });
  } else {
    prepare();
  }

  // When iOS returns from another app's Share Sheet, accept the App
  // Group item only after the ordinary Redion store has saved it. The
  // extension's JSON file stays on disk if Redion is not ready or fails.
  const readiness = createIosShareReadiness({
    // The native bridge is inserted before </body>; Redion's regular
    // scripts are deferred. Look up Ereignisse only during delivery,
    // NEVER while the native module itself is evaluated.
    events: () => typeof Ereignisse !== 'undefined'
      ? Ereignisse : (globalThis as any).Ereignisse,
    // This is the exact value of ARTEN.ablageGeladen in Redion's bus.
    // Avoid early access to a deferred global lexical constant.
    eventName: 'ablage.geladen',
    document
  });
  starteRedHomeOrdner(() => readiness.ready());

  // Home shortcuts and widget deep links use the same startup/lock guard
  // as incoming documents. Existing navigation remains the only router.
  (globalThis as any).RedionNativeShortcut =
    createHomeShortcutRouter({ document, ready: () => readiness.ready() });

  let incoming: ReturnType<typeof createIosShareInbox> | null = null;
  (globalThis as any).RedionNativeDocuments = createNativeDocumentInbox({
    filesystem: Filesystem, directory: Directory.Documents,
    ready: () => readiness.ready() && typeof DeviceIntegration !== 'undefined',
    importFile: (file: File) => DeviceIntegration.importFile(file),
    onError: (error: unknown) => alert('Datei nicht übernommen. Das Original und die native Arbeitskopie bleiben erhalten. ' +
      (error instanceof Error ? error.message : String(error)))
  });
  (globalThis as any).RedionNativeShare = Object.freeze({
    receive(raw: unknown): Promise<boolean> {
      const store = typeof Store !== 'undefined' ? Store : (globalThis as any).Store;
      // The classic Store is available before its async IndexedDB load.
      // Never create a page in an uninitialized/locked-out local cache.
      if (!readiness.ready() || !store?.cache ||
          typeof store.flush !== 'function' ||
          typeof store.getBlock !== 'function' ||
          typeof store.updateBlock !== 'function' ||
          typeof store.speichertNicht !== 'function') return Promise.resolve(false);
      if (!incoming) incoming = createIosShareInbox({
        store,
        app: typeof App !== 'undefined' ? App : (globalThis as any).App,
        document
      });
      return incoming.receive(raw);
    }
  });

  // An external HTTPS web link should not replace the local-first notes
  // view. Apple SFSafariViewController has a native Done button to return.
  // A failed browser presentation falls back to the existing native Share
  // sheet so the original Redion document stays in place.
  enableIosSafariLinks({
    document,
    browser: Browser,
    onFail: (url: string) => Share.share({ title: 'Weblink öffnen', url })
  });
}
