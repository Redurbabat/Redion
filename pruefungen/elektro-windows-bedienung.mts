// Gemeinsame Hilfen für die Windows-Prüfungen der Elektro-Werkstatt (Plan-Punkt 47 und 48).
// Gestartet wird entweder eine paketierte Redion.exe (--packaged=…) oder die unpaketierte
// App aus windows/ (Electron aus windows/node_modules). Beides nutzt dasselbe isolierte
// Testprofil, damit ein Update dieselben Projekte sieht.
import { randomBytes } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

export type App = Awaited<ReturnType<typeof electron.launch>>;

const require = createRequire(import.meta.url);
export const root = path.resolve(import.meta.dirname, '..');

// Argumente: --packaged=<exe>, --profil=<32 Hex-Zeichen> (gleiches Profil über Update hinweg).
export function argument(name: string): string | undefined {
  return process.argv.find(s => s.startsWith('--' + name + '='))?.slice(name.length + 3);
}

export async function einrichten() {
  const paket = argument('packaged');
  const kennung = argument('profil') ?? randomBytes(16).toString('hex');
  if (paket && !/^[a-f0-9]{32}$/.test(kennung)) throw new Error('--profil braucht 32 Hex-Zeichen.');
  const temp = await mkdtemp(path.join(os.tmpdir(), 'redion-elektro-win-'));
  const appData = paket ? path.join(os.tmpdir(), 'Redion-Testprofile', kennung) : path.join(temp, 'appdata');
  let bootstrap = '';
  if (!paket) {
    await mkdir(appData, { recursive: true });
    bootstrap = path.join(temp, 'start.cjs');
    await writeFile(bootstrap, `require('electron').app.setPath('appData', ${JSON.stringify(appData)});
require(${JSON.stringify(path.join(root, 'windows/main.cjs'))});`);
  }
  const starten = (): Promise<App> => electron.launch({
    executablePath: paket ? path.resolve(root, paket) : require('../windows/node_modules/electron'),
    args: paket ? ['--redion-test-profile=' + kennung]
      : [bootstrap, ...(process.platform === 'linux' ? ['--disable-dev-shm-usage', '--no-sandbox'] : [])]
  });
  const aufraeumen = async () => {
    await rm(temp, { recursive: true, force: true });
    if (paket) await rm(appData, { recursive: true, force: true });
  };
  return { paket, kennung, temp, starten, aufraeumen };
}

// Speichern- und PDF-Dialoge in der Hauptprozess-Ebene auf feste Pfade umleiten.
export async function dialoge(app: App, datei: string, planDatei: string): Promise<void> {
  await app.evaluate(({ dialog }, files) => {
    dialog.showSaveDialog = async (_fenster: unknown, options: { defaultPath?: string }) => ({
      canceled: false, filePath: options?.defaultPath?.endsWith('.pdf') ? files.planDatei : files.datei
    });
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [files.datei] });
  }, { datei, planDatei });
}

export async function oeffneWerkstatt(page: import('playwright').Page): Promise<void> {
  await page.waitForFunction(() => typeof Store !== 'undefined' && !!document.querySelector('#page')?.firstElementChild);
  await page.evaluate(async () => {
    Store.setMeta('rundgangGesehen', true);
    Store.setMeta('neuerungenGesehen', 100000);
    document.querySelector('#rg-willkommen')?.remove();
    await Store.flush();
    Elektrostart.oeffne();
  });
  await page.locator('button[data-weg="e-temperaturalarm"]').click();
}

export async function wartenAufDatei(datei: string): Promise<number> {
  for (let i = 0; i < 100; i++) {
    try { return (await stat(datei)).size; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Die App hat keine Datei gespeichert: ' + datei);
}

export async function lesen(datei: string): Promise<string> {
  return readFile(datei, 'utf8');
}

declare const Store: { setMeta(k: string, v: unknown): void; flush(): Promise<void> };
declare const Elektrostart: { oeffne(): void };
