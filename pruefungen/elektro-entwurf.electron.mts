import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

declare const Store: { setMeta(k: string, v: unknown): void; flush(): Promise<void> };
declare const Elektrostart: { oeffne(): void };
declare const RedionDesktop: { pick(): Promise<void> };

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const paket = process.argv.find(s => s.startsWith('--packaged='))?.slice('--packaged='.length);
const temp = await mkdtemp(path.join(os.tmpdir(), 'redion-elektro-'));
const kennung = randomBytes(16).toString('hex');
const appData = paket ? path.join(os.tmpdir(), 'Redion-Testprofile', kennung) : path.join(temp, 'appdata');
const bootstrap = path.join(temp, 'start.cjs');
if (!paket) {
  await mkdir(appData);
  await writeFile(bootstrap, `require('electron').app.setPath('appData', ${JSON.stringify(appData)});
require(${JSON.stringify(path.join(root, 'windows/main.cjs'))});`);
}

const starten = (aufnahme?: string) => electron.launch({
    executablePath: paket ? path.resolve(root, paket) : require('../windows/node_modules/electron'),
    args: [...(paket ? ['--redion-test-profile=' + kennung]
      : [bootstrap, ...(process.platform === 'linux' ? ['--disable-dev-shm-usage', '--no-sandbox'] : [])]),
      ...(aufnahme ? [aufnahme] : [])]
});

let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
try {
  app = await starten();
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), path.join(appData, 'Redion'));
  const datei = path.join(temp, 'Windows-Rufanlage.redion-elektro');
  const planDatei = path.join(temp, 'Windows-Rufanlage.pdf');
  await app.evaluate(({ dialog }, files) => {
    dialog.showSaveDialog = async (_fenster: unknown, options: { defaultPath?: string }) => ({
      canceled: false, filePath: options?.defaultPath?.endsWith('.pdf') ? files.planDatei : files.datei
    });
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [files.datei] });
  }, { datei, planDatei });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.waitForFunction(() => typeof Store !== 'undefined' && !!document.querySelector('#page')?.firstElementChild);
  assert.match(page.url(), /^redion-local:\/\/app\/index.html/);
  await page.evaluate(async () => {
    Store.setMeta('rundgangGesehen', true);
    Store.setMeta('neuerungenGesehen', 100000);
    document.querySelector('#rg-willkommen')?.remove();
    await Store.flush();
    Elektrostart.oeffne();
  });
  await page.locator('button[data-weg="e-temperaturalarm"]').click();
  const labor = page.locator('.ta-labor');
  const taste = (name: string) => labor.getByRole('button', { name, exact: true });
  await werkstattKlick(labor, 'Leeres Projekt');
  const projekt = labor.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true });
  const original = await projekt.inputValue();
  for (const art of ['quelle', 'taster', 'glocke']) {
    await werkstattKlick(labor, 'Bauteil hinzufügen');
    const dialog = page.getByRole('dialog', { name: 'Bauteil hinzufügen' });
    await dialog.getByRole('combobox', { name: 'Bauteil', exact: true }).selectOption(art);
    await dialog.getByRole('button', { name: 'Einsetzen' }).click();
  }
  const pin = async (name: string) => {
    await labor.locator('svg [data-aktion="pin"][data-id="' + name + '"]').focus();
    await page.keyboard.press('Enter');
  };
  for (const name of ['G1:L','S1:3','S1:4','P1:X1','P1:X2','G1:N']) await pin(name);
  await werkstattKlick(labor, 'Ton einschalten');
  await taste('Ton ausschalten').waitFor();
  await werkstattKlick(labor, 'S1 · Taster');
  await labor.locator('.ta-signale').getByText('P1 · Glocke ertönt', { exact: true }).waitFor();
  assert.ok(await labor.locator('.ta-ader.aktiv').count() > 0);
  await labor.locator('.ta-projektmenue summary').click();
  await werkstattKlick(labor, 'Projekt exportieren');
  await expectDatei(datei);
  const exportiert = JSON.parse(await readFile(datei, 'utf8'));
  assert.equal(exportiert.projekt.id, original);
  assert.equal(exportiert.projekt.adern.length, 3);
  await labor.locator('.ta-projektmenue summary').click();
  await werkstattKlick(labor, 'Plan als PDF speichern');
  await labor.getByRole('status').getByText('Plan-PDF erstellt.').waitFor({ timeout: 40000 });
  await expectDatei(planDatei);
  assert.equal((await readFile(planDatei)).subarray(0, 5).toString(), '%PDF-');
  await page.evaluate(() => RedionDesktop.pick());
  await page.getByRole('button', { name: 'Übernehmen', exact: true }).click();
  await labor.getByText('Projekt als neue Kopie importiert.', { exact: true }).waitFor();
  assert.notEqual(await projekt.inputValue(), original);
  const importiert = await projekt.inputValue();
  await werkstattKlick(labor, 'S1 · Taster');
  await labor.locator('.ta-signale').getByText('P1 · Glocke ertönt', { exact: true }).waitFor();
  await page.evaluate(text => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], 'Rufanlage-alt.redion-elektro.json', { type: 'application/json' }));
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, JSON.stringify(exportiert));
  await page.getByRole('button', { name: 'Übernehmen', exact: true }).click();
  await labor.locator('.ta-zuletzt button').nth(2).waitFor({ state: 'attached' });
  const importId = await projekt.inputValue();
  assert.notEqual(importId, importiert);
  await labor.locator('.ta-projektmenue summary').click();
  await werkstattKlick(labor, 'Werkstatt beim Start öffnen');
  await page.evaluate(() => Store.flush());
  assert.deepEqual(errors, []);
  await app.close();
  app = await starten();
  const neu = await app.firstWindow();
  await neu.waitForFunction(() => typeof Store !== 'undefined' && !!document.querySelector('#page')?.firstElementChild);
  const wieder = neu.locator('.ta-labor');
  const liste = wieder.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true });
  await wieder.locator('.ta-zuletzt button').nth(2).waitFor({ state: 'attached' });
  assert.equal(await liste.inputValue(), importId);
  await werkstattKlick(wieder, 'S1 · Taster');
  await wieder.locator('.ta-signale').getByText('P1 · Glocke ertönt', { exact: true }).waitFor();
  await app.close();
  app = await starten(datei);
  const dateiStart = await app.firstWindow();
  await dateiStart.getByRole('button', { name: 'Übernehmen', exact: true }).click();
  await dateiStart.locator('.ta-labor').getByText('Projekt als neue Kopie importiert.', { exact: true }).waitFor();
  console.log('Start mit Projektdatei, Dateiauswahl, Dateiablage per Ziehen, PDF und zuletzt geöffnete Projekte geprüft: '
    + (paket ? 'Windows-EXE' : 'Electron auf ' + process.platform));
} finally {
  await app?.close();
  await rm(temp, { recursive: true, force: true });
  if (paket) await rm(appData, { recursive: true, force: true });
}

async function expectDatei(datei: string): Promise<void> {
  for (let i = 0; i < 70; i++) {
    try { await readFile(datei); return; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Die App hat keine Projektdatei gespeichert.');
}
