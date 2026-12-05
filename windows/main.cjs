'use strict';
/*
 * Redion for Windows. A real offline desktop process with a native window,
 * Start-menu entry and installer. The renderer uses the existing Redion UI.
 * No Node APIs reach notes or the editor; all app files are read-only.
 */
const { app, BrowserWindow, Menu, protocol, net, shell, dialog, ipcMain, screen, nativeTheme } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { resolveBundledAsset } = require('./paths.cjs');
const { NVIDIA_CHAT_PATH, nvidiaChat } = require('./generated/nvidia.cjs');
const { startRedionAutoUpdates } = require('./auto-update.cjs');
const { configuredSource, saveConfiguredSource, startSourceUpdates, validateSource } =
  require('./generated/local-source.cjs');
const { destinationFromArgs, jumpTasks, readWindowState, windowStateToSave, defaultWindowBounds, windowLayout } = require('./generated/desktop-shell.cjs');
const { NativeFiles, trustedSender, safeExportName } = require('./generated/files.cjs');
const { AutomationBridge, secureDirectory } = require('./generated/automation-bridge.cjs');
const { VisualCapture } = require('./generated/visual-capture.cjs');
const { actionErrorMessage } = require('./generated/automation-contract.cjs');
const { randomUUID } = require('node:crypto');

const SCHEME = 'redion-local';
const START_URL = 'redion-local://app/index.html';
const APP_ID = 'ch.redurbabat.redion.windows';
// Bewusst getrennte Abnahme einer GEBAUTEN EXE. Keine freien Profilpfade,
// keine Änderung der normalen Ablage und keine Abschwächung der MCP-Rechte.
const testFlag = process.argv.find(value => value.startsWith('--redion-test-profile='));
// Packaged Studio previews use a dedicated disposable profile even when
// opened by double-click; the normal release retains its existing profile.
const STUDIO_PREVIEW = app.isPackaged && require('./package.json').studioPreview === true;
const TEST_PROFILE = testFlag ? testFlag.slice('--redion-test-profile='.length) :
  STUDIO_PREVIEW ? '72656473747564696f70726576696577' : null;
if (TEST_PROFILE !== null) {
  if (process.platform !== 'win32' || !/^[a-f0-9]{32}$/.test(TEST_PROFILE)) throw new Error('Ungültiges isoliertes Windows-Testprofil.');
  const base = path.join(app.getPath('temp'), 'Redion-Testprofile');
  secureDirectory(base);
  const directory = path.join(base, TEST_PROFILE);
  secureDirectory(directory);
  app.setPath('appData', directory);
}

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, allowServiceWorkers: true, stream: true }
}]);

// Stable profile is critical: Chromium IndexedDB lives here across updates.
// Never remove this folder, rename it based on release versions, or run the
// app with a temporary session.
app.setName('Redion');
app.setPath('userData', path.join(app.getPath('appData'), 'Redion'));
// Live development is intentionally separate from the installed user's notes.
// Only an explicitly chosen, read-only snapshot is served, in an isolated profile.
const LIVE = !app.isPackaged && process.env.REDION_WINDOWS_LIVE === '1' &&
  process.argv.includes('--redion-live');
// A configured checkout is never served with the real notes / production profile.
const LOCAL_SOURCE = app.isPackaged ? configuredSource(app.getPath('appData')) : null;
if (LIVE || LOCAL_SOURCE)
  app.setPath('userData', path.join(app.getPath('appData'), 'Redion-Entwicklung'));
if (process.platform === 'win32') app.setAppUserModelId(STUDIO_PREVIEW ? 'ch.redurbabat.redion.studio.preview' : APP_ID);

const lock = app.requestSingleInstanceLock();
if (!lock) {
  app.quit();
} else {
  let mainWindow = null;
  let referenceWindow = null;
  let referencePending = false;
  // A reference is a local, frozen image, never another Redion editor.
  const closeReference = () => {
    const old = referenceWindow;
    referenceWindow = null;
    if (old && !old.isDestroyed()) old.destroy();
  };
  let updateController = null;
  let liveReload = null;
  let localController = null;
  let servedAssets = null;
  let protocolReady = false;
  let rendererReady = false;
  let automationReady = false;
  const automationPending = new Map();
  const sendAutomation = (channel, ...args) => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return;
    mainWindow.webContents.send(channel, ...args);
  };
  const cancelAutomation = () => {
    visual.cancel();
    sendAutomation('redion:automation:cancel');
    for (const pending of automationPending.values()) {
      clearTimeout(pending.timer);
      pending.reject(Object.assign(new Error('Die App-Verbindung wurde unterbrochen.'), { code: 'APP_DISCONNECTED' }));
    }
    automationPending.clear();
  };
  const invokeAutomation = (tool, input) => new Promise((resolve, reject) => {
      if (!mainWindow || !automationReady || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
        reject(Object.assign(new Error('Die Redion-Arbeitsfläche ist noch nicht bereit.'), { code: 'APP_NOT_READY' })); return;
      }
      const id = randomUUID();
      const timer = setTimeout(() => {
        automationPending.delete(id);
        sendAutomation('redion:automation:cancel', id);
        reject(Object.assign(new Error('Die App hat nicht rechtzeitig geantwortet. Ergebnis in Redion prüfen; nicht blind wiederholen.'), { code: 'RESULT_UNKNOWN' }));
      }, 25000);
      automationPending.set(id, { resolve, reject, timer });
      sendAutomation('redion:automation:request', { id, tool, arguments: input });
    });
  const visual = new VisualCapture(() => mainWindow, input => invokeAutomation('redion_capture_view', input));
  const automation = process.platform === 'win32' ? new AutomationBridge({
    userData: app.getPath('userData'), profile: TEST_PROFILE ? 'test' : LIVE || LOCAL_SOURCE ? 'development' : 'production',
    ...(app.isPackaged && !TEST_PROFILE ? { executable: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath } : {}),
    invoke: invokeAutomation,
    capture: (input, check, confirm, confirmImage) => visual.capture(input, check, confirm, confirmImage),
    cancel: cancelAutomation,
    confirm: async (title, detail, signal, previewId) => {
      const owner = previewId === undefined ? mainWindow : visual.preview(previewId);
      if (!owner || owner.isDestroyed()) return false;
      if (owner.isMinimized()) owner.restore();
      owner.focus();
      const result = await dialog.showMessageBox(owner, { type: 'warning', title,
        message: title, detail, ...(signal ? { signal } : {}), buttons: ['Abbrechen', 'Erlauben'], defaultId: 0, cancelId: 0, noLink: true });
      return result.response === 1;
    },
    focus: () => { if (mainWindow?.isMinimized()) mainWindow.restore(); mainWindow?.show(); mainWindow?.focus(); },
    changed: () => sendAutomation('redion:automation:state')
  }) : null;
  const macOpenQueue = [];
  const files = new NativeFiles();
  let operations = Promise.resolve();
  const serial = fn => {
    const result = operations.then(fn);
    operations = result.catch(() => {});
    return result;
  };
  const offerFiles = paths => serial(async () => {
    let skipped = 0;
    for (const filename of paths) {
      try {
        if (!await files.offer(filename)) skipped++;
        else if (process.platform === 'win32' && /\.redion-elektro(?:\.json)?$/i.test(filename)) app.addRecentDocument(filename);
      }
      catch { skipped++; }
    }
    if (skipped) dialog.showErrorBox('Nicht alle Dateien geöffnet', skipped + ' Datei(en) konnten nicht geöffnet werden. Höchstens 16 Dateien gleichzeitig, unterstütztes Format und maximal 4 GB. Unlesbare oder veränderte Dateien bitte erneut auswählen. Originale bleiben unverändert.');
    mainWindow?.webContents.send('redion:files:available');
  });
  const argumentsFiles = args => args.filter(value => path.isAbsolute(value) && /\.(?:redion(?:-elektro(?:\.json)?)?|pdf)$/i.test(value));
  // macOS Finder opens documents using open-file, sometimes before app.ready.
  // Keep paths in memory until the existing read-only import bridge is ready.
  app.on('open-file', (event, filename) => {
    event.preventDefault();
    if (process.platform !== 'darwin' || typeof filename !== 'string' ||
        !path.isAbsolute(filename) || !/\.(redion|pdf)$/i.test(filename)) return;
    if (macOpenQueue.length >= 16) return;
    macOpenQueue.push(filename);
    if (rendererReady && mainWindow && !mainWindow.isDestroyed()) {
      void offerFiles(macOpenQueue.splice(0));
    }
  });
  const chooseFiles = async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'In Redion öffnen', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Redion, PDF, Notizen und Bilder', extensions: ['redion', 'redion-elektro', 'json', 'pdf', 'md', 'txt', 'png', 'jpg', 'jpeg', 'webp', 'gif'] }]
    });
    if (!result.canceled) await offerFiles(result.filePaths);
  };

  // Jeder privilegierte Aufruf muss vom Hauptframe DER lokalen App kommen.
  // Ein importiertes Dokument/iframe bekommt weder Pfade noch Systemrechte.
  const handle = (channel, fn) => ipcMain.handle(channel, (event, ...args) => {
    if (!trustedSender(event, mainWindow?.webContents)) throw new Error('Dateizugriff nicht erlaubt.');
    return serial(() => fn(...args));
  });
  // Nur der lokale Hauptframe darf die Darstellung ändern oder das App-Menü öffnen.
  let chromeTheme = null;
  const windowOverlay = () => {
    const forced = nativeTheme.shouldUseHighContrastColors || nativeTheme.inForcedColorsMode;
    const dark = forced || !chromeTheme ? nativeTheme.shouldUseDarkColors : chromeTheme === 'dark';
    return {
      color: forced ? (dark ? '#000000' : '#ffffff') : (dark ? '#202124' : '#f3f1ee'),
      symbolColor: dark ? '#f5f4f2' : '#252423',
      height: 48
    };
  };
  if (process.platform === 'win32') {
    const refreshOverlay = () => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setTitleBarOverlay(windowOverlay());
    };
    const chromeAction = (channel, action) => ipcMain.handle(channel, (event, ...args) => {
      if (!trustedSender(event, mainWindow?.webContents)) throw new Error('Fensterzugriff nicht erlaubt.');
      return action(...args);
    });
    nativeTheme.on('updated', refreshOverlay);
    chromeAction('redion:fenster:thema', thema => {
      if (thema !== 'light' && thema !== 'dark') throw new Error('Ungültiges Fensterthema.');
      chromeTheme = thema;
      refreshOverlay();
    });
    chromeAction('redion:fenster:menue', (x, y) => {
      if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0)
        throw new Error('Ungültige Menüposition.');
      const zoom = mainWindow.webContents.getZoomFactor();
      const { width, height } = mainWindow.getContentBounds();
      Menu.getApplicationMenu()?.popup({
        window: mainWindow,
        x: Math.min(width - 1, Math.round(x * zoom)),
        y: Math.min(height - 1, Math.round(y * zoom))
      });
    });
  }

  // Ziel aus der Sprungliste: der Hauptprozess merkt es, bis die App es abholt.
  // Nur Bezeichner aus der festen Liste, nie eine Adresse oder ein Pfad.
  let pendingDestination = destinationFromArgs(process.argv);
  ipcMain.handle('redion:ziel:holen', event => {
    if (!trustedSender(event, mainWindow?.webContents)) throw new Error('Zugriff nicht erlaubt.');
    const ziel = pendingDestination;
    pendingDestination = null;
    return ziel;
  });
  const nvidiaTicket = randomUUID();
  ipcMain.handle('redion:ki:nvidia:ticket', event => {
    if (process.platform !== 'win32' || !trustedSender(event, mainWindow?.webContents))
      throw new Error('NVIDIA ist nur im lokalen Redion-Hauptfenster verfügbar.');
    return nvidiaTicket;
  });
  const automationSender = event => {
    if (!trustedSender(event, mainWindow?.webContents)) throw new Error('Automatisierungszugriff nicht erlaubt.');
    if (!automation) throw new Error('Desktop-Automatisierung wird hier nicht unterstützt.');
    return automation;
  };
  ipcMain.handle('redion:automation:state', event => automationSender(event).state());
  ipcMain.handle('redion:automation:package', async event => {
    automationSender(event);
    const directory = app.isPackaged ? path.join(process.resourcesPath, 'redion-mcp') : path.resolve(__dirname, '../build/red-ion-plugin');
    if (!fs.existsSync(path.join(directory, 'mcp.json'))) throw new Error('Vorbereitetes MCP-Paket fehlt.');
    const error = await shell.openPath(directory);
    if (error) throw new Error('MCP-Paket konnte nicht geöffnet werden.');
    return { opened: true };
  });
  ipcMain.handle('redion:automation:configure', (event, policy) => serial(() => automationSender(event).configure(policy)));
  ipcMain.handle('redion:automation:disconnect', event => { automationSender(event).revokeClient(); return automation.state(); });
  ipcMain.handle('redion:automation:revoke', (event, id) => { automationSender(event).revokeClient(id); return automation.state(); });
  ipcMain.handle('redion:automation:ready', event => { automationSender(event); automationReady = true; });
  ipcMain.handle('redion:automation:reply', (event, reply) => {
    automationSender(event);
    if (!reply || typeof reply.id !== 'string' || typeof reply.ok !== 'boolean') return;
    const pending = automationPending.get(reply.id);
    if (!pending) return;
    if (JSON.stringify(reply).length > 2 * 1024 * 1024) {
      clearTimeout(pending.timer); automationPending.delete(reply.id);
      pending.reject(Object.assign(new Error('Die Ausgabe ist zu gross.'), { code: 'RESULT_TOO_LARGE' })); return;
    }
    clearTimeout(pending.timer); automationPending.delete(reply.id);
    if (reply.ok && reply.data && typeof reply.data === 'object' && !Array.isArray(reply.data)) pending.resolve(reply.data);
    else {
      const code = typeof reply.error?.code === 'string' && /^[A-Z_]{1,60}$/.test(reply.error.code) ? reply.error.code : 'ACTION_FAILED';
      pending.reject(Object.assign(new Error(actionErrorMessage(code)), { code }));
    }
  });
  handle('redion:files:list', () => files.pending());
  // pick() läuft außerhalb der serial-Kette, offerFiles reiht selbst ein.
  ipcMain.handle('redion:files:pick', async event => {
    if (!trustedSender(event, mainWindow?.webContents)) throw new Error('Dateizugriff nicht erlaubt.');
    await chooseFiles();
  });
  handle('redion:files:read', (id, offset) => files.read(id, offset));
  handle('redion:files:release', id => files.release(id));
  handle('redion:save:begin', async (name, size) => {
    name = safeExportName(name);
    if (!Number.isSafeInteger(size) || size < 0 || size >= 4 * 1024 ** 3) throw new Error('Export zu groß.');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Redion-Datei speichern', defaultPath: path.join(app.getPath('documents'), name),
      properties: ['showOverwriteConfirmation', 'createDirectory']
    });
    if (result.canceled || !result.filePath) return null;
    return files.begin(result.filePath, size);
  });
  handle('redion:save:write', (id, bytes) => files.write(id, bytes));
  handle('redion:save:commit', id => files.commit(id));
  handle('redion:save:cancel', id => files.cancel(id));

  const isInternal = (raw) => {
    try {
      const u = new URL(raw);
      return u.protocol === SCHEME + ':' && u.host === 'app' &&
        !u.username && !u.password && !u.port;
    } catch { return false; }
  };

  const openExternal = (raw) => {
    try {
      const u = new URL(raw);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        void shell.openExternal(raw);
      }
    } catch {}
  };

  app.on('second-instance', (_event, argv) => {
    void offerFiles(argumentsFiles(argv));
    const ziel = destinationFromArgs(argv);
    if (ziel) {
      pendingDestination = ziel;
      mainWindow?.webContents.send('redion:ziel:bereit');
    }
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  async function restartAfterSave(changeConfiguration) {
    try {
      if (mainWindow && !mainWindow.isDestroyed()) {
        await mainWindow.webContents.executeJavaScript(
          "typeof Store !== 'undefined' && typeof Store.flush === 'function' ? Store.flush() : Promise.resolve()");
      }
      // Only change the persistent launch mode after the previous notes were
      // safely stored. A failed flush must never silently switch profiles.
      changeConfiguration();
      app.relaunch();
      app.quit();
    } catch (error) {
      dialog.showErrorBox('Redion konnte nicht neu starten',
        'Die aktuelle Arbeit konnte nicht sicher gespeichert werden: ' + String(error));
    }
  }

  async function connectLocalSource() {
    const selected = await dialog.showOpenDialog(mainWindow, {
      title: 'Lokalen Redion-Projektordner auswählen',
      properties: ['openDirectory']
    });
    if (selected.canceled || !selected.filePaths[0]) return;
    const directory = selected.filePaths[0];
    try {
      validateSource(directory, app.getPath('appData'));
      const confirm = await dialog.showMessageBox(mainWindow, {
        type: 'warning', buttons: ['Abbrechen', 'Ordner verbinden'],
        defaultId: 0, cancelId: 0,
        title: 'Lokalen Entwicklungsstand verwenden?',
        message: 'Nur einem selbst bearbeiteten, vertrauenswürdigen Redion-Ordner zustimmen.',
        detail: 'Redion führt die lokal gespeicherten JavaScript-Dateien aus diesem Projekt aus. ' +
          'Die Windows-App nutzt dafür ein getrenntes Entwicklungsprofil; deine ' +
          'normalen Redion-Daten bleiben unverändert. Änderungen am nativen ' +
          'Windows-Programm benötigen weiterhin einen neuen Installer.\n\n' + directory
      });
      if (confirm.response !== 1) return;
      await restartAfterSave(() => saveConfiguredSource(app.getPath('appData'), directory));
    } catch (error) {
      dialog.showErrorBox('Redion-Ordner nicht verbunden', String(error));
    }
  }

  async function disconnectLocalSource() {
    if (!LOCAL_SOURCE) return;
    const answer = await dialog.showMessageBox(mainWindow, {
      type: 'question', buttons: ['Abbrechen', 'Trennen'],
      defaultId: 0, cancelId: 0,
      message: 'Lokalen Redion-Ordner trennen?',
      detail: 'Anschliessend startet Redion wieder mit dem installierten Programm ' +
        'und dem ursprünglichen Datenprofil. Die Entwicklungsdaten werden nicht gelöscht.'
    });
    if (answer.response !== 1) return;
    await restartAfterSave(() => saveConfiguredSource(app.getPath('appData'), null));
  }

  function showVersion() {
    let info = null;
    try {
      const source = servedAssets || (app.isPackaged
        ? path.join(process.resourcesPath, 'redion-web')
        : path.resolve(__dirname, '../build/windows-app'));
      info = JSON.parse(fs.readFileSync(path.join(source, 'version.json'), 'utf8'));
    } catch {}
    const version = typeof info?.version === 'string' ? info.version : app.getVersion();
    const changes = Array.isArray(info?.aenderungen)
      ? info.aenderungen.filter(x => typeof x === 'string').slice(0, 9) : [];
    dialog.showMessageBox(mainWindow, {
      type: 'info', title: 'Redion – Version und Änderungen',
      message: 'Redion ' + (process.platform === 'darwin' ? 'macOS ' : 'Windows ') + app.getVersion() + (LOCAL_SOURCE ? ' (lokaler Code)' : ''),
      detail: 'Webstand: ' + version + (info?.status ? ' · ' + info.status : '') +
        '\n\n' + changes.map(x => '• ' + x).join('\n') +
        (LOCAL_SOURCE ? '\n\nLokaler Ordner: ' + LOCAL_SOURCE : '') +
        '\n\nAlle Versionen: version.md im GitHub-Projekt.'
    });
  }

  function arrangeWindow(mode) {
    const win = mainWindow;
    if (!win || win.isDestroyed() || win.isFullScreen()) return;
    const display = screen.getDisplayMatching(win.getBounds());
    const target = windowLayout(display.workArea, win.getNormalBounds(), mode);
    if (!target) {
      void dialog.showMessageBox(win, { type: 'info', title: 'Fenster anordnen',
        message: 'Dieser Bildschirm ist für ein Halbfenster zu klein.',
        detail: 'Verwende ein grösseres Display oder zentriere das Fenster.' });
      return;
    }
    if (win.isMinimized()) win.restore();
    if (win.isMaximized()) win.unmaximize();
    win.setBounds(target);
  }

  async function openReference() {
    const source = mainWindow;
    if (referencePending || !source || source.isDestroyed() || source.isMinimized() || !rendererReady) return;
    referencePending = true;
    let next = null;
    try {
      // Only the explicitly selected Redion window, not the desktop or other apps.
      const captured = await source.webContents.capturePage();
      if (source !== mainWindow || source.isDestroyed() || captured.isEmpty()) return;
      const size = captured.getSize();
      const factor = Math.min(1, 1800 / Math.max(size.width, size.height));
      const image = factor < 1 ? captured.resize({
        width: Math.max(1, Math.round(size.width * factor)),
        height: Math.max(1, Math.round(size.height * factor)), quality: 'best'
      }) : captured;
      const bytes = image.toJPEG(88);
      const uri = 'data:image/jpeg;base64,' + bytes.toString('base64');
      bytes.fill(0);
      const html = '<!doctype html><html lang="de"><meta charset="utf-8">' +
        '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; img-src data:; style-src &#39;unsafe-inline&#39;">' +
        '<title>RED Studio · Referenz</title><style>html{color-scheme:light dark}body{margin:0;font:14px system-ui;background:Canvas;color:CanvasText}' +
        'header{padding:14px 18px;border-bottom:1px solid GrayText}h1{font-size:16px;margin:0 0 4px}p{margin:0}main{padding:12px}img{display:block;width:100%;height:auto;border-radius:6px}</style>' +
        '<header><h1>Schreibgeschützte Referenz</h1><p>Momentaufnahme · nicht live · nur lokal</p></header>' +
        '<main><img alt="Momentaufnahme der Redion-Arbeitsfläche" src="' + uri + '"></main></html>';
      const area = screen.getDisplayMatching(source.getBounds()).workArea;
      const right = windowLayout(area, source.getNormalBounds(), 'right');
      next = new BrowserWindow({
        title: 'RED Studio · Referenz', width: 900, height: 700,
        ...(right || defaultWindowBounds(area)), minWidth: 420, minHeight: 300,
        show: false, autoHideMenuBar: true,
        webPreferences: { partition: 'redion-reference-' + randomUUID(), sandbox: true,
          contextIsolation: true, nodeIntegration: false, webSecurity: true, devTools: false }
      });
      // No preload, data access, navigation, external network or downloads.
      next.removeMenu();
      next.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      next.webContents.on('will-navigate', event => event.preventDefault());
      next.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
      next.webContents.session.on('will-download', event => event.preventDefault());
      const created = next;
      created.on('closed', () => { if (referenceWindow === created) referenceWindow = null; });
      await created.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
      if (source !== mainWindow || source.isDestroyed() || created.isDestroyed()) return;
      closeReference();
      referenceWindow = created;
      next = null;
      // On wide screens put the working editor next to the frozen reference.
      if (right && !source.isFullScreen()) arrangeWindow('left');
      created.show();
    } catch {
      if (source === mainWindow && !source.isDestroyed())
        void dialog.showMessageBox(source, { type: 'info', title: 'Referenzansicht',
          message: 'Die lokale Momentaufnahme konnte nicht geöffnet werden.' });
    } finally {
      if (next && !next.isDestroyed()) next.destroy();
      referencePending = false;
    }
  }

  function appMenu() {
    const items = [
      { label: 'Datei', submenu: [
        { label: 'Öffnen …', accelerator: 'CmdOrCtrl+O', click: () => { void chooseFiles(); } },
        ...(process.platform === 'darwin' ? [] : [
          { type: 'separator' },
          { role: 'quit', label: 'Redion beenden' }
        ])
      ] },
      { label: 'Bearbeiten', submenu: [
        { role: 'undo', label: 'Rückgängig' },
        { role: 'redo', label: 'Wiederholen' },
        { type: 'separator' },
        { role: 'cut', label: 'Ausschneiden' },
        { role: 'copy', label: 'Kopieren' },
        { role: 'paste', label: 'Einfügen' },
        { role: 'selectAll', label: 'Alles auswählen' }
      ] },
      { label: 'Ansicht', submenu: [
        { role: 'reload', label: 'Neu laden' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Originalgröße' },
        { role: 'zoomIn', label: 'Vergrößern' },
        { role: 'zoomOut', label: 'Verkleinern' },
        { role: 'togglefullscreen', label: 'Vollbild' }
      ] },
      ...(process.platform === 'win32' ? [{ label: 'Fenster', submenu: [
        { id: 'studio-window-left', label: 'Linke Bildschirmhälfte', click: () => arrangeWindow('left') },
        { id: 'studio-window-right', label: 'Rechte Bildschirmhälfte', click: () => arrangeWindow('right') },
        { id: 'studio-window-center', label: 'Fenster zentrieren', click: () => arrangeWindow('center') },
        { type: 'separator' },
        { id: 'studio-reference-open', label: 'Aktuelle Ansicht als Referenz öffnen', click: () => { void openReference(); } },
        { id: 'studio-reference-close', label: 'Referenz schliessen', click: closeReference },
        { type: 'separator' },
        { role: 'minimize', label: 'Minimieren' }
      ] }] : []),
      { label: 'Entwicklung', submenu: [
        { label: 'Lokalen Redion-Ordner verbinden …', click: () => { void connectLocalSource(); } },
        { label: 'Lokalen Ordner trennen', enabled: !!LOCAL_SOURCE,
          click: () => { void disconnectLocalSource(); } }
      ] },
      { label: 'Hilfe', submenu: [
        { label: 'Version und Änderungen …', click: showVersion }
      ] }
    ];
    // macOS keeps its application menu and survives closing its last window.
    if (process.platform === 'darwin') items.unshift({ label: 'Redion', submenu: [
      { role: 'about', label: 'Über Redion' },
      { type: 'separator' },
      { role: 'services' },
      { type: 'separator' },
      { role: 'hide', label: 'Redion ausblenden' },
      { role: 'hideOthers', label: 'Andere ausblenden' },
      { role: 'unhide', label: 'Alle einblenden' },
      { type: 'separator' },
      { role: 'quit', label: 'Redion beenden' }
    ] });
    Menu.setApplicationMenu(Menu.buildFromTemplate(items));
  }

  function launchWindow() {
    const assets = app.isPackaged
      ? path.join(process.resourcesPath, 'redion-web')
      : path.resolve(__dirname, '../build/windows-app');
    servedAssets = assets;
    if (LOCAL_SOURCE) {
      try {
        localController = startSourceUpdates({
          source: LOCAL_SOURCE,
          previewBase: path.join(app.getPath('userData'), 'lokaler-code'),
          markerDir: path.join(app.getPath('userData'), 'lokaler-live'),
          appData: app.getPath('appData'),
          onReady(directory) { servedAssets = directory; }
        });
      } catch (error) {
        dialog.showErrorBox('Lokale Redion-Version nicht verfügbar',
          String(error) + '\n\nDie installierte Oberfläche bleibt in der Entwicklungsumgebung nutzbar. ' +
          'Unter Entwicklung kannst du den Ordner erneut verbinden oder trennen.');
      }
    }

    // Fixed secure origin for IndexedDB. Even in local-code mode only a staged,
    // allowlisted web snapshot is served, never arbitrary paths or source files.
    if (!protocolReady) {
      protocol.handle(SCHEME, request => {
        if (process.platform === 'win32' && request.url === SCHEME + '://app' + NVIDIA_CHAT_PATH)
          return nvidiaChat(request, nvidiaTicket);
        const file = resolveBundledAsset(servedAssets || assets, request.url);
        if (!file) return new Response('Nicht gefunden', { status: 404 });
        return net.fetch(pathToFileURL(file).href);
      });
      protocolReady = true;
    }

    const icon = path.join(assets, 'oeffentlich/icons/icon-512.png');
    // Eine eigene kleine Datei neben dem Profil. Sie enthält nur Fensterlage,
    // keine Notizen; ist sie kaputt, startet das Fenster in der Standardgröße.
    const stateFile = path.join(app.getPath('userData'), 'fenster.json');
    const remembered = readWindowState(() => fs.readFileSync(stateFile, 'utf8'),
      screen.getAllDisplays().map(display => display.workArea));
    const bounds = remembered ?? defaultWindowBounds(screen.getPrimaryDisplay().workArea);
    mainWindow = new BrowserWindow({
      title: STUDIO_PREVIEW ? 'RED Studio · Windows Vorschau' : TEST_PROFILE ? 'Redion · Isoliertes Testprofil' : LOCAL_SOURCE ? 'Redion · Lokaler Entwicklungsstand' : 'Redion',
      x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
      minWidth: 860,
      minHeight: 580,
      backgroundColor: '#211218',
      ...(process.platform === 'win32' ? {
        titleBarStyle: 'hidden',
        titleBarOverlay: windowOverlay(),
        autoHideMenuBar: true
      } : { autoHideMenuBar: false }),
      show: false,
      icon,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        preload: path.join(__dirname, 'generated/preload.cjs'),
        webSecurity: true,
        webviewTag: false
      }
    });

    // Imported notes and external links must not navigate the privileged
    // desktop window or gain Electron/Node privileges.
    mainWindow.webContents.on('will-navigate', (event, url) => {
      if (isInternal(url)) return;
      event.preventDefault();
      openExternal(url);
    });
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      openExternal(url);
      return { action: 'deny' };
    });
    mainWindow.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => {
      callback(false);
    });
    // L268: Redion lehnt das Entladen nur ab, wenn wegen vollen Speichers
    // Änderungen ungesichert im Arbeitsspeicher liegen (E802). Ohne diesen
    // Griff hielte Electron das Fenster ohne jeden Dialog fest. Beim
    // Abmelden oder Herunterfahren wird nicht gefragt: ein Dialog hielte
    // Windows an, retten könnte er bei vollem Speicher ohnehin nichts.
    let systemEnding = false;
    mainWindow.webContents.on('will-prevent-unload', (event) => {
      if (systemEnding || !mainWindow) { event.preventDefault(); return; }
      const choice = dialog.showMessageBoxSync(mainWindow, {
        type: 'warning',
        buttons: ['Bleiben', 'Trotzdem schliessen'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
        title: 'Änderungen nicht gesichert',
        message: 'Der Speicher dieses Geräts ist voll. Einige Änderungen sind noch nicht gesichert.',
        detail: 'Wenn du jetzt schliesst, gehen sie verloren. Schaffe Platz auf dem Gerät und bleib in Redion, bis die Meldung „alle Änderungen sind gesichert" erscheint.'
      });
      if (choice === 1) event.preventDefault();
    });
    // Do not run NSIS while Windows is logging off or shutting down.
    mainWindow.on('session-end', () => { systemEnding = true; updateController?.onSystemShutdown?.(); });
    mainWindow.once('ready-to-show', () => {
      if (remembered?.maximized) mainWindow?.maximize();
      mainWindow?.show();
    });
    mainWindow.on('close', () => {
      try {
        fs.writeFileSync(stateFile, JSON.stringify(windowStateToSave(
          mainWindow.getNormalBounds(), mainWindow.isMaximized())));
      } catch { /* Fensterlage ist Komfort; sie darf das Schliessen nie aufhalten */ }
    });
    mainWindow.on('closed', () => {
      closeReference();
      automationReady = false; cancelAutomation(); automation?.disconnect();
      liveReload?.stop(); liveReload = null;
      localController?.stop(); localController = null;
      mainWindow = null; rendererReady = false; void serial(() => files.close());
    });
    // New renderer after a reopen or reload: announce Finder files only
    // once the web app can receive the same IPC as Windows drag/drop.
    rendererReady = false;
    mainWindow.webContents.on('did-start-navigation', (_event, _url, inPlace, isMainFrame) => {
      if (!isMainFrame || inPlace) return;
      rendererReady = false; automationReady = false; cancelAutomation();
    });
    mainWindow.webContents.on('did-finish-load', () => {
      rendererReady = true;
      if (macOpenQueue.length) void offerFiles(macOpenQueue.splice(0));
    });
    mainWindow.loadURL(START_URL).catch(error => {
      dialog.showErrorBox('Redion konnte nicht starten', String(error));
    });
    if (LIVE || (LOCAL_SOURCE && localController)) {
      // Update only after a complete, atomically staged web snapshot.
      // Store.flush runs first; pending edits and dialogs defer the reload.
      liveReload = require('./generated/live-reload.cjs').startLiveReload({
        buildDir: LOCAL_SOURCE
          ? path.join(app.getPath('userData'), 'lokaler-live')
          : path.resolve(__dirname, '../build'),
        window: mainWindow
      });
    }
  }

  app.whenReady().then(() => {
    automation?.start().catch(() => { dialog.showErrorBox('Automatisierung nicht verfügbar', 'Die lokale MCP-Verbindung konnte nicht sicher gestartet werden. Redion bleibt offline benutzbar.'); });
    appMenu();
    if (process.platform === 'win32' && app.isPackaged && !TEST_PROFILE) {
      app.setUserTasks(jumpTasks(process.execPath));
    }
    launchWindow();
    void offerFiles(argumentsFiles(process.argv));
    // Silent background checks ONLY in a signed NSIS release with a verified
    // HTTPS feed. An ordinary local/unsigned build remains fully offline.
    if (process.platform === 'win32' && !TEST_PROFILE) updateController = startRedionAutoUpdates({
      app,
      updater: require('electron-updater').autoUpdater,
      yaml: require('js-yaml')
    });
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) launchWindow();
    });
  });
  app.on('before-quit', () => { void automation?.shutdown(); });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
