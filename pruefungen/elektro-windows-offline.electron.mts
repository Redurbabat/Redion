// Offline-Betrieb der Elektro-Werkstatt in der installierten Windows-App (Plan-Punkt 48).
// Zeichnen, Simulieren, Geräusch, Speichern (nach Neustart), PDF-Export. Dabei wird jede
// Anfrage der Seite an das Netz mitgeschrieben; erlaubt ist nur die lokale App-Adresse.
// Der Workflow sperrt den Netzzugang der App per Firewall-Regel, bevor er dieses Skript startet.
//
// Aufruf: node pruefungen/elektro-windows-offline.electron.mts --packaged=<Redion.exe> --profil=<32 Hex>
//         node pruefungen/elektro-windows-offline.electron.mts        (unpaketierte App unter windows/)
import assert from 'node:assert/strict';
import path from 'node:path';
import { werkstattKlick, werkstattProjektwahl } from './elektro-bedienung.mts';
import { dialoge, einrichten, lesen, oeffneWerkstatt, wartenAufDatei } from './elektro-windows-bedienung.mts';

declare const Store: { flush(): Promise<void> };
declare const TemperaturalarmTon: { protokoll: { klang: string; phase: string; zeit: number }[] };

const umgebung = await einrichten();
const datei = path.join(umgebung.temp, 'Offline-Rufanlage.redion-elektro.json');
const planDatei = path.join(umgebung.temp, 'Offline-Rufanlage.pdf');
const externe: string[] = [];
const erlaubt = (url: string) => /^(redion-local:|data:|blob:|file:)/.test(url) || url === 'about:blank';

let app: Awaited<ReturnType<typeof umgebung.starten>> | undefined;
let id = '';
try {
  app = await umgebung.starten();
  await dialoge(app, datei, planDatei);
  let page = await app.firstWindow();
  page.on('request', r => { if (!erlaubt(r.url())) externe.push(r.url()); });
  page.on('websocket', ws => externe.push('websocket ' + ws.url()));
  const fehler: string[] = [];
  page.on('pageerror', e => fehler.push(e.message));
  await oeffneWerkstatt(page);
  assert.match(page.url(), /^redion-local:\/\/app\/index\.html/);

  // Zeichnen: drei Bauteile, sechs Anschlüsse über den Zeiger (Ader ziehen).
  const labor = page.locator('.ta-labor');
  await werkstattKlick(labor, 'Leeres Projekt');
  const projekt = labor.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true });
  id = await projekt.inputValue();
  for (const art of ['quelle', 'taster', 'glocke']) {
    await werkstattKlick(labor, 'Bauteil hinzufügen');
    const dialog = page.getByRole('dialog', { name: 'Bauteil hinzufügen' });
    await dialog.getByRole('combobox', { name: 'Bauteil', exact: true }).selectOption(art);
    await dialog.getByRole('button', { name: 'Einsetzen' }).click();
  }
  for (const name of ['G1:L', 'S1:3', 'S1:4', 'P1:X1', 'P1:X2', 'G1:N']) {
    await labor.locator('svg [data-aktion="pin"][data-id="' + name + '"]').focus();
    await page.keyboard.press('Enter');
  }

  // Simulieren und Geräusch: Ton ein, Taster drücken, die Glocke ertönt und der Ton protokolliert es.
  await werkstattKlick(labor, 'Ton einschalten');
  await labor.getByRole('button', { name: 'Ton ausschalten', exact: true }).waitFor();
  await werkstattKlick(labor, 'S1 · Taster');
  await labor.locator('.ta-signale').getByText('P1 · Glocke ertönt', { exact: true }).waitFor();
  const protokoll = await page.evaluate(() => TemperaturalarmTon.protokoll.length);
  assert.ok(protokoll > 0, 'Der Ton hat im Offline-Betrieb nichts protokolliert');

  // Speichern: Projektdatei exportieren, Datenbank leeren, App beenden.
  await labor.locator('.ta-projektmenue summary').click();
  await werkstattKlick(labor, 'Projekt exportieren');
  await wartenAufDatei(datei);
  const exportiert = JSON.parse(await lesen(datei));
  assert.equal(exportiert.projekt.id, id);
  assert.equal(exportiert.projekt.adern.length, 3);
  await page.evaluate(() => Store.flush());
  await app.close();
  app = undefined;

  // Neustart ohne Netz: das Projekt ist noch da.
  app = await umgebung.starten();
  await dialoge(app, datei, planDatei);
  page = await app.firstWindow();
  page.on('request', r => { if (!erlaubt(r.url())) externe.push(r.url()); });
  await oeffneWerkstatt(page);
  const wieder = page.locator('.ta-labor');
  const liste = wieder.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true });
  await werkstattProjektwahl(wieder, liste, id);
  assert.equal(await liste.inputValue(), id);
  assert.ok(await wieder.locator('.ta-ader').count() > 0, 'Nach dem Neustart fehlen die Adern');
  await werkstattKlick(wieder, 'S1 · Taster');
  await wieder.locator('.ta-signale').getByText('P1 · Glocke ertönt', { exact: true }).waitFor();

  // PDF-Export ohne Netz.
  await wieder.locator('.ta-projektmenue summary').click();
  await werkstattKlick(wieder, 'Plan als PDF speichern');
  await wieder.getByRole('status').getByText('Plan-PDF erstellt.').waitFor({ timeout: 60000 });
  const groesse = await wartenAufDatei(planDatei);
  assert.ok(groesse > 1024, 'PDF zu klein: ' + groesse + ' Byte');
  assert.equal((await lesen(planDatei)).slice(0, 5), '%PDF-');

  assert.deepEqual(fehler, [], 'Seitenfehler');
  assert.deepEqual(externe, [], 'Netzanfragen trotz Offline-Betrieb: ' + externe.slice(0, 5).join(', '));
  console.log('Offline geprüft (' + (umgebung.paket ? 'Windows-EXE ' + umgebung.paket : 'Electron auf ' + process.platform)
    + '): Zeichnen, Simulation, ' + protokoll + ' Tonereignisse, Speichern nach Neustart, PDF '
    + groesse + ' Byte, 0 Netzanfragen.');
} finally {
  await app?.close();
  await umgebung.aufraeumen();
}
