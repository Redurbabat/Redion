#!/usr/bin/env node
/* ============================================================================
 * werkstatt-bilder.mts — beschriftete Bilder der Elektro-Werkstatt
 * ----------------------------------------------------------------------------
 *     REDION_CHROMIUM=/usr/bin/google-chrome node werkstatt-bilder.mts
 *     REDION_CHROMIUM=/usr/bin/google-chrome node werkstatt-bilder.mts --handy
 *
 * Öffnet redion-einzeldatei.html über file://, startet die Elektro-Werkstatt
 * («Loslegen») und fotografiert die neuen Funktionen der Etappen 1 bis 8 mit
 * echten Klicks und Tasten. Vor jedem Foto legt sich ein Overlay mit
 * nummerierten Markierungen über die Seite: ein Kreis mit der Zahl an der
 * Ecke des Elements, daneben eine kurze Textmarke. Das Overlay wird nach dem
 * Foto wieder entfernt; es verändert nichts an der App.
 *
 * Ausgabe: bilder/werkstatt/NN-name.png und bilder/werkstatt/index.md
 *          (mit --handy: bilder/werkstatt/handy/ bei 390 × 844).
 * bilder/ steht in .gitignore. Bilder gehören NIE ins Repository (CLAUDE.md §55.4).
 *
 * Eine Funktion, die sich nicht erreichen lässt, wird übersprungen und im
 * Bericht genannt — der Lauf bricht nicht ab.
 * `.mts` statt `.ts`: Node führt die Datei direkt aus (E28).
 * ==========================================================================*/
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { werkstattKlick, werkstattMenue } from './pruefungen/elektro-bedienung.mts';

const WURZEL = dirname(fileURLToPath(import.meta.url));
const EINZELDATEI = join(WURZEL, 'redion-einzeldatei.html');
const HANDY = process.argv.includes('--handy');
const ZIEL = join(WURZEL, 'bilder', 'werkstatt', ...(HANDY ? ['handy'] : []));
const GROESSE = HANDY ? { width: 390, height: 844 } : { width: 1366, height: 768 };

type Kasten = { x: number; y: number; w: number; h: number };
type Marke = { nr: number; text: string; ziele: Locator[]; ecke?: 'rechts'; unten?: boolean };
type Kontext = {
  page: Page;
  labor: Locator;
  klick: (name: string) => Promise<void>;
  tippe: (ziel: Locator) => Promise<void>;
  beispiel: (schaltung: string) => Promise<void>;
};
type Funktion = {
  nr: number;
  name: string;
  titel: string;
  satz: string;
  ablauf: (c: Kontext) => Promise<Marke[]>;
};

/* Das Overlay läuft im Browser. Es misst nichts selbst: die Kästen kommen von
   der Node-Seite (boundingBox), damit es für jedes Element dieselbe Rechnung
   gibt. Die Schrift ist weiss auf fast Schwarz (Kontrast rund 18 : 1), der
   Kreis weiss auf dunklem Rot (rund 7 : 1). */
function setzeMarken(marken: { nr: number; text: string; k: Kasten; ecke: string; unten: boolean }[]): void {
  document.getElementById('werkstatt-marken')?.remove();
  const wurzel = document.createElement('div');
  wurzel.id = 'werkstatt-marken';
  wurzel.setAttribute('aria-hidden', 'true');
  wurzel.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483000;';
  /* Ein offener Dialog liegt in der obersten Ebene des Browsers und deckt
     alles ab, was nur per z-index darüber steht. Darum hängt das Overlay
     dann IN den Dialog — sonst wären die Markierungen unter dem Dialog. */
  (document.querySelector('dialog[open]') ?? document.body).appendChild(wurzel);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const kreisGroesse = 26;
  for (const m of marken) {
    const k = m.k;
    const kreis = document.createElement('div');
    kreis.textContent = String(m.nr);
    const rechts = m.ecke === 'rechts';
    const kx = rechts
      ? Math.max(2, Math.min(k.x + k.w + 4, vw - kreisGroesse - 2))
      : Math.max(2, Math.min(k.x - kreisGroesse - 4, vw - kreisGroesse - 2));
    const ky = Math.max(2, Math.min(k.y, vh - kreisGroesse - 2));
    kreis.style.cssText = 'position:fixed;box-sizing:border-box;width:26px;height:26px;border-radius:50%;' +
      'background:#b00020;color:#fff;border:2px solid #fff;font:700 13px/22px system-ui,sans-serif;' +
      'text-align:center;left:' + kx + 'px;top:' + ky + 'px;';
    const schild = document.createElement('div');
    schild.textContent = m.text;
    schild.style.cssText = 'position:fixed;background:#111;color:#fff;font:600 13px/1.3 system-ui,sans-serif;' +
      'padding:3px 8px;border-radius:6px;white-space:nowrap;';
    wurzel.append(kreis, schild);
    const lw = schild.offsetWidth;
    const lh = schild.offsetHeight;
    let ly = k.y - lh - 8;
    if (m.unten || ly < 2) ly = k.y + k.h + 8;
    schild.style.left = Math.max(2, Math.min(k.x, vw - lw - 2)) + 'px';
    schild.style.top = ly + 'px';
  }
}

async function kastenVon(ziele: Locator[]): Promise<Kasten | null> {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const ziel of ziele) {
    const b = await ziel.first().boundingBox({ timeout: 3000 }).catch(() => null);
    if (!b || b.width === 0 || b.height === 0) continue;
    x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height);
  }
  return x1 === Infinity ? null : { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/* ---------------------------------------------------------------------------
 * DIE 13 FUNKTIONEN. Jede Funktion führt die echten Klicks aus und gibt ihre
 * Markierungen zurück. Die Namen stehen so in der Oberfläche (aus den
 * Browserläufen pruefungen/elektro-*.browser.test.mts übernommen).
 * -------------------------------------------------------------------------*/
const FUNKTIONEN: Funktion[] = [
  {
    nr: 1, name: 'taetigkeit-stromzustand', titel: 'Tätigkeit wählen und Stromzustand',
    satz: 'Oben im Stromlaufschema wählt man, ob man zeichnet, bedient oder misst; der Stromzustand steht daneben.',
    ablauf: async c => {
      await c.tippe(c.labor.getByRole('radio', { name: 'Bedienen', exact: true }));
      return [
        { nr: 1, text: 'Tätigkeit wählen', ecke: 'rechts', ziele: ['Zeichnen', 'Bedienen', 'Messen'].map(n => c.labor.getByRole('radio', { name: n, exact: true })) },
        { nr: 2, text: 'Strom ein oder aus', ziele: [c.labor.locator('.ta-stromknopf')] },
        { nr: 3, text: 'Stromzustand ablesen', ziele: [c.labor.locator('.ta-stromstatus')] }
      ];
    }
  },
  {
    nr: 2, name: 'strompfad', titel: 'Strompfad eines Verbrauchers',
    satz: 'Ein Klick auf den Verbraucher hebt den Weg des Stroms hervor; alles andere wird abgeblendet.',
    ablauf: async c => {
      await c.beispiel('motorMinuterie');
      await c.klick('Stromlaufschema');
      await c.tippe(c.labor.getByRole('radio', { name: 'Bedienen', exact: true }));
      await werkstattMenue(c.labor, 'ta-simmenue');
      await c.tippe(c.labor.locator('[data-aktion="bedienen"][data-id="S1"]').first());
      await c.page.waitForTimeout(500);
      await c.tippe(c.labor.locator('.ta-plan .ta-symbol[data-id="M1"]').first());
      await c.page.waitForTimeout(300);
      return [
        { nr: 1, text: 'Verbraucher anklicken', ziele: [c.labor.locator('.ta-plan .ta-symbol[data-id="M1"]')] },
        { nr: 2, text: 'Strompfad wird angezeigt', ziele: [c.labor.locator('.ta-planstatus')] }
      ];
    }
  },
  {
    nr: 3, name: 'klemmenleiste', titel: 'Klemmenleiste',
    satz: 'Reihenklemmen lassen sich zu einer Leiste zusammenfassen und in der Verdrahtung gemeinsam sehen.',
    ablauf: async c => {
      await c.klick('Leeres Projekt');
      for (let n = 1; n <= 3; n++) {
        await c.klick('Bauteil hinzufügen');
        const dialog = c.page.getByRole('dialog');
        await dialog.getByRole('combobox', { name: 'Bauteil', exact: true }).selectOption('reihenklemme');
        await dialog.getByRole('button', { name: 'Einsetzen', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
      }
      await c.klick('Verdrahtung');
      await c.labor.getByRole('heading', { name: 'Klemmenleisten', exact: true }).waitFor();
      const dialog = c.page.getByRole('dialog');
      for (const klemme of ['X2', 'X3']) {
        await c.tippe(c.labor.getByRole('button', { name: `Leiste von ${klemme} ändern`, exact: true }));
        await dialog.getByLabel('Leistenname').fill('X1');
        await c.tippe(dialog.getByRole('button', { name: 'Speichern', exact: true }));
        await dialog.waitFor({ state: 'hidden' });
      }
      return [
        { nr: 1, text: 'Leiste mit gemeinsamem Namen', ziele: [c.labor.locator('.ta-klemmenleisten').first()] },
        { nr: 2, text: 'Leiste einer Klemme ändern', ziele: [c.labor.getByRole('button', { name: 'Leiste von X2 ändern', exact: true })] }
      ];
    }
  },
  {
    nr: 4, name: 'multimeter', titel: 'Multimeter mit Messspitzen',
    satz: 'Zwei Messspitzen werden auf Klemmen gesetzt; die Anzeige nennt Wert, Einheit und die Stellen der Spitzen.',
    ablauf: async c => {
      await c.beispiel('stern');
      await c.tippe(c.labor.getByRole('radio', { name: 'Messen', exact: true }));
      await c.klick('Spannung messen');
      await c.klick('Rote Messspitze setzen');
      await c.labor.locator('.ta-plan .ta-pin[data-id="M1:U1"]').press('Enter');
      await c.klick('Schwarze Messspitze setzen');
      await c.labor.locator('.ta-plan .ta-pin[data-id="M1:U2"]').press('Enter');
      await c.page.waitForTimeout(300);
      return [
        { nr: 1, text: 'Multimeter', ziele: [c.labor.locator('.ta-messgeraet')] },
        { nr: 2, text: 'Rote Messspitze', ziele: [c.labor.locator('.ta-plan .ta-messspitze-rot')] },
        { nr: 3, text: 'Schwarze Messspitze', ziele: [c.labor.locator('.ta-plan .ta-messspitze-schwarz')] },
        { nr: 4, text: 'Messwert', unten: true, ziele: [c.labor.locator('.ta-messanzeige')] }
      ];
    }
  },
  {
    nr: 5, name: 'stromzange', titel: 'Stromzange mit Vergleichstabelle',
    satz: 'Ein Klick auf eine Ader liest ihren Strom ab; die letzten Leiter stehen zum Vergleich in einer Tabelle.',
    ablauf: async c => {
      await c.beispiel('stern');
      await c.tippe(c.labor.getByRole('radio', { name: 'Messen', exact: true }));
      await c.klick('Rote Messspitze setzen');
      await c.labor.locator('.ta-plan .ta-pin[data-id="M1:U1"]').press('Enter');
      await c.klick('Schwarze Messspitze setzen');
      await c.labor.locator('.ta-plan .ta-pin[data-id="M1:U2"]').press('Enter');
      await c.klick('Stromzange');
      await c.labor.locator('.ta-plan .ta-ader[data-id="a1"]').press('Enter');
      await c.labor.locator('.ta-plan .ta-stromzange').waitFor();
      return [
        { nr: 1, text: 'Stromzange einschalten', ziele: [c.labor.getByRole('button', { name: 'Stromzange', exact: true })] },
        { nr: 2, text: 'Ader anklicken', ziele: [c.labor.locator('.ta-plan .ta-ader[data-id="a1"]')] },
        { nr: 3, text: 'Vergleichstabelle', ziele: [c.labor.locator('table.ta-zangen')] }
      ];
    }
  },
  {
    nr: 6, name: 'bauteilsuche', titel: 'Bauteilsuche mit Vorschau',
    satz: 'Die Palette findet Bauteile auch über Schweizer Begriffe und Synonyme und zeigt vorher, wie das Zeichen aussieht.',
    ablauf: async c => {
      await c.klick('Leeres Projekt');
      await c.klick('Bauteilpalette');
      const palette = c.labor.getByRole('complementary', { name: 'Bauteilpalette' });
      await palette.getByRole('searchbox', { name: 'Bauteile suchen' }).fill('Minuterie');
      const treffer = palette.getByRole('button', { name: 'Treppenhausautomat', exact: true });
      await treffer.waitFor();
      await c.tippe(treffer);
      return [
        { nr: 1, text: 'Suche nach Begriff', ziele: [palette.getByRole('searchbox', { name: 'Bauteile suchen' })] },
        { nr: 2, text: 'Treffer', unten: true, ziele: [treffer] },
        { nr: 3, text: 'Vorschau des Zeichens', unten: true, ziele: [palette.getByRole('region', { name: 'Vorschau Treppenhausautomat' })] }
      ];
    }
  },
  {
    nr: 7, name: 'geraet-austauschen', titel: 'Gerät austauschen',
    satz: 'Ein Taster wird gegen ein anderes Gerät getauscht; die Vorschau zeigt vorher, welche Adern übernommen werden.',
    ablauf: async c => {
      await c.klick('Als eigene Übung kopieren');
      await c.labor.getByRole('heading', { name: 'Temperaturalarm · Kopie', exact: true }).waitFor();
      await c.klick('Verdrahtung');
      await c.klick('Stromlaufschema');
      await c.labor.locator('[data-aktion="teil"][data-id="S1"]').first().click();
      const inspektor = c.labor.locator('.ta-inspektor');
      if (!(await inspektor.isVisible())) await c.klick('Anschlüsse');
      await c.tippe(inspektor.getByRole('button', { name: 'Gerät austauschen', exact: true }));
      const dialog = c.page.getByRole('dialog', { name: 'Gerät austauschen', exact: true });
      await dialog.waitFor();
      await dialog.getByRole('combobox', { name: 'Ersatzgerät', exact: true }).selectOption({ label: 'Wechselschalter' });
      await dialog.locator('.ta-austausch').getByText('Wird übernommen: 2 Adern · Neu zuordnen: 0', { exact: true }).waitFor();
      return [
        { nr: 1, text: 'Ersatzgerät wählen', ziele: [dialog.getByRole('combobox', { name: 'Ersatzgerät', exact: true })] },
        { nr: 2, text: 'Vorschau: welche Adern bleiben', ziele: [dialog.locator('.ta-austausch')] },
        { nr: 3, text: 'Erst hier wird ausgetauscht', ziele: [dialog.getByRole('button', { name: 'Austauschen', exact: true })] }
      ];
    }
  },
  {
    nr: 8, name: 'stromkreise', titel: 'Haupt- und Steuerstromkreis',
    satz: 'Der Umschalter blendet den Hauptstromkreis oder den Steuerstromkreis ein und lässt den anderen weg.',
    ablauf: async c => {
      await c.beispiel('motorMinuterie');
      await c.klick('Stromlaufschema');
      const umschalter = c.labor.getByRole('radiogroup', { name: 'Stromkreis anzeigen' });
      await umschalter.waitFor();
      await c.tippe(umschalter.getByRole('radio', { name: 'Steuerstromkreis', exact: true }));
      return [
        { nr: 1, text: 'Stromkreis wählen', ziele: [umschalter] },
        { nr: 2, text: 'Steuerstromkreis: ohne Motor', ziele: [c.labor.locator('.ta-plan')] }
      ];
    }
  },
  {
    nr: 9, name: 'zeitmarker', titel: 'Zeitmarker der Schaltfolge',
    satz: 'Die Schaltfolge zeigt, was wann geschaltet wurde; ein Regler springt zu jedem Zeitpunkt.',
    ablauf: async c => {
      await c.beispiel('motorMinuterie');
      await c.tippe(c.labor.getByRole('radio', { name: 'Bedienen', exact: true }));
      const taster = c.labor.locator('.ta-plan [data-aktion="bedienen"][data-id="S1"]').first();
      await taster.scrollIntoViewIfNeeded();
      const feld = await taster.boundingBox();
      if (!feld) throw new Error('Der Taster S1 steht nicht im Bild.');
      await c.page.mouse.move(feld.x + feld.width / 2, feld.y + feld.height / 2);
      await c.page.mouse.down();
      await c.page.waitForTimeout(1200);
      await c.page.mouse.up();
      await c.klick('Schaltfolge');
      const folge = c.labor.getByRole('region', { name: 'Schaltfolge', exact: true });
      await folge.scrollIntoViewIfNeeded();
      await folge.getByRole('slider', { name: 'Zeitmarker', exact: true }).waitFor();
      return [
        { nr: 1, text: 'Schaltfolge öffnen', ziele: [folge] },
        { nr: 2, text: 'Zeitmarker verschieben', ziele: [folge.getByRole('slider', { name: 'Zeitmarker', exact: true })] }
      ];
    }
  },
  {
    nr: 10, name: 'schutz-ausgeloest', titel: 'Ausgelöstes Schutzgerät',
    satz: 'Eine Überlast löst die Sicherung aus; der Stromzustand sagt es, und das Schutzgerät ist im Plan markiert.',
    ablauf: async c => {
      await c.beispiel('verteilung');
      await c.klick('S1 · Überlast zuschalten');
      await c.labor.locator('.ta-schutz-aus').getByText(/F2 · Sicherung/).waitFor();
      return [
        { nr: 1, text: 'Ausgelöste Sicherung', ziele: [c.labor.locator('.ta-schutz-aus')] },
        { nr: 2, text: 'Ersetzen, dann wieder Ein', ziele: [c.labor.getByRole('button', { name: 'F2 ersetzen', exact: true })] }
      ];
    }
  },
  {
    nr: 11, name: 'uebungsreihe', titel: 'Übungsreihe',
    satz: 'Die Beispiele stehen als Übungsreihe in einer festen Folge, jede Stufe mit einem Lernziel.',
    ablauf: async c => {
      await c.klick('Beispiel öffnen');
      const dialog = c.page.getByRole('dialog', { name: 'Beispiel öffnen' });
      await dialog.locator('.ta-uebungsreihe li').first().waitFor();
      return [
        { nr: 1, text: 'Schritte der Übungsreihe', ziele: [dialog.locator('.ta-uebungsreihe')] },
        { nr: 2, text: 'Beispiel wählen', ziele: [dialog.getByLabel('Schaltung')] }
      ];
    }
  },
  {
    nr: 12, name: 'uebungsblatt-drucken', titel: 'Übungsblatt drucken',
    satz: 'Der Druckdialog wählt die Teile; mit wenigen Teilen wird das Blatt eine Seite, mit allen zwei.',
    ablauf: async c => {
      await c.beispiel('stern');
      await c.klick('Übung erstellen');
      const dialog = c.page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Aufgabenstellung' }).fill('Setze den Motor ein und verdrahte ihn in Stern.');
      await dialog.getByRole('button', { name: 'Weiter' }).click();
      await dialog.getByRole('checkbox', { name: /M1.*Motorenklemmenbrett/, exact: false }).check();
      await dialog.getByRole('button', { name: 'Weiter' }).click();
      await dialog.getByRole('button', { name: 'Übung speichern' }).click();
      await dialog.waitFor({ state: 'hidden' });
      await c.klick('Übungsblatt A4 quer');
      const wahl = c.page.getByRole('dialog', { name: 'Übungsblatt drucken' });
      await wahl.waitFor();
      return [
        { nr: 1, text: 'Teile wählen', ziele: [wahl.getByRole('checkbox', { name: 'Materialliste', exact: true })] },
        { nr: 2, text: 'PDF speichern', ziele: [wahl.getByRole('button', { name: 'PDF speichern' })] }
      ];
    }
  },
  {
    nr: 13, name: 'gespeicherte-staende', titel: 'Gespeicherte Stände',
    satz: 'Ein Projekt lässt sich als Stand festhalten, als Kopie öffnen und wieder löschen; Löschen fragt vorher.',
    ablauf: async c => {
      await c.klick('Leeres Projekt');
      await werkstattMenue(c.labor, 'ta-projektmenue');
      await c.klick('Stand speichern …');
      const dialog = c.page.getByRole('dialog');
      await dialog.getByRole('button', { name: 'Stand speichern', exact: true }).click();
      await c.labor.getByText(/gespeichert\./).first().waitFor();
      await c.klick('Gespeicherte Stände');
      const liste = c.page.getByRole('dialog').locator('.ta-stand-name').first();
      await liste.waitFor();
      return [
        { nr: 1, text: 'Gespeicherter Stand', ziele: [liste] },
        { nr: 2, text: 'Als Kopie öffnen', ziele: [c.page.getByRole('dialog').getByRole('button', { name: 'Als Kopie öffnen', exact: true })] }
      ];
    }
  }
];

/* ---------------------------------------------------------------------------
 * Der Ablauf je Funktion: frischer Kontext, frische Einzeldatei, Loslegen.
 * So kann ein Fehler in einer Funktion keine andere Funktion stören.
 * -------------------------------------------------------------------------*/
async function oeffne(browser: Browser): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({
    viewport: GROESSE, isMobile: HANDY, hasTouch: HANDY, reducedMotion: 'reduce', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  await page.goto(pathToFileURL(EINZELDATEI).href + '#elektro-werkstatt');
  await page.getByRole('button', { name: /Loslegen/ }).click();
  await page.locator('.ta-labor').waitFor();
  return { page, close: () => context.close() };
}

function kontextBauen(page: Page): Kontext {
  const labor = page.locator('.ta-labor');
  return {
    page,
    labor,
    klick: name => werkstattKlick(labor, name, HANDY),
    tippe: async ziel => { if (HANDY) await ziel.tap(); else await ziel.click(); },
    beispiel: async schaltung => {
      await werkstattKlick(labor, 'Beispiel öffnen', HANDY);
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Schaltung').selectOption(schaltung);
      await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
      await dialog.waitFor({ state: 'hidden' });
      await labor.locator('.ta-plan').waitFor();
    }
  };
}

const NUR = process.argv.slice(2).filter(a => !a.startsWith('--')).map(Number);
const auswahl = NUR.length ? FUNKTIONEN.filter(f => NUR.includes(f.nr)) : FUNKTIONEN;
mkdirSync(ZIEL, { recursive: true });

const browser = await chromium.launch(process.env['REDION_CHROMIUM'] ? { executablePath: process.env['REDION_CHROMIUM'] } : {});
const fertig: { f: Funktion; datei: string; marken: number }[] = [];
const uebersprungen: { f: Funktion; grund: string }[] = [];

try {
  for (const f of auswahl) {
    const nummer = String(f.nr).padStart(2, '0');
    const datei = join(ZIEL, `${nummer}-${f.name}.png`);
    const { page, close } = await oeffne(browser);
    try {
      const c = kontextBauen(page);
      const marken = await f.ablauf(c);
      /* Mitte statt Kante: ein Element am oberen Rand liegt sonst unter der
         festen Kopfzeile der App und die Markierung landet auf der Leiste. */
      for (const m of marken) for (const z of m.ziele) await z.first().evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' })).catch(() => {});
      const sichtbar: { nr: number; text: string; k: Kasten; ecke: string; unten: boolean }[] = [];
      for (const m of marken) {
        const k = await kastenVon(m.ziele);
        if (k) sichtbar.push({ nr: m.nr, text: m.text, k, ecke: m.ecke ?? '', unten: !!m.unten });
        else console.log(`  · Markierung ${m.nr} (${m.text}) liegt nicht im Bild und entfällt`);
      }
      await page.evaluate(setzeMarken, sichtbar);
      await page.waitForTimeout(150);
      await page.screenshot({ path: datei });
      await page.evaluate(() => document.getElementById('werkstatt-marken')?.remove());
      fertig.push({ f, datei, marken: sichtbar.length });
      console.log(`  ✓ ${nummer} ${f.titel} → ${datei.replace(WURZEL + '/', '')}`);
    } catch (fehler) {
      const grund = fehler instanceof Error ? fehler.message.split('\n')[0] ?? 'unbekannt' : String(fehler);
      uebersprungen.push({ f, grund });
      console.log(`  ✗ ${nummer} ${f.titel} übersprungen: ${grund}`);
    } finally {
      await close();
    }
  }
} finally {
  await browser.close();
}

/* index.md: Nummer, Titel, ein Satz, Dateiname. Übersprungenes steht
   darunter mit Grund — keine stille Lücke. */
const zeilen: string[] = [
  '# Elektro-Werkstatt: neue Funktionen (Bilder)',
  '',
  `Erzeugt mit \`node werkstatt-bilder.mts\`${HANDY ? ' --handy' : ''} · Fenster ${GROESSE.width} × ${GROESSE.height} px · dunkles Schema.`,
  'Die Zahlen auf den Bildern gehören zur Liste unten; jede Zahl steht an dem Element, das sie nennt.',
  '',
  '| Nr. | Titel | Erklärung | Datei |',
  '| --- | --- | --- | --- |'
];
for (const e of fertig) zeilen.push(`| ${e.f.nr} | ${e.f.titel} | ${e.f.satz} | ${e.datei.split('/').pop()} |`);
if (uebersprungen.length) {
  zeilen.push('', '## Nicht erzeugt', '');
  for (const u of uebersprungen) zeilen.push(`- ${u.f.nr}. ${u.f.titel}: ${u.grund}`);
}
zeilen.push('');
writeFileSync(join(ZIEL, 'index.md'), zeilen.join('\n'));

console.log(`\n  ${fertig.length} Bilder in ${ZIEL.replace(WURZEL + '/', '')}/ · ${uebersprungen.length} übersprungen`);
if (uebersprungen.length && !fertig.length) process.exitCode = 1;
