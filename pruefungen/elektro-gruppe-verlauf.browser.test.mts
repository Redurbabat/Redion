import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Gruppen duplizieren, ausrichten, verschieben und der Verlauf, der sagt, was er zurücknimmt (Plan-Punkte 8 und 10).
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-gruppe-verlauf.test/';
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

// Stern-Beispiel: Teile G1 und M1, sechs Adern zwischen ihnen, keine nach aussen.
const offenesProjekt = async (page: import('playwright').Page, labor: import('playwright').Locator) => {
  await werkstattKlick(labor, 'Beispiel öffnen');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Schaltung').selectOption('stern');
  await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
};

try {
  for (const mobil of [false, true]) {
    const breite = mobil ? 390 : 1366;
    const context = await browser.newContext({
      viewport: { width: breite, height: 900 }, deviceScaleFactor: 1,
      isMobile: mobil, hasTouch: mobil, acceptDownloads: true, serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const req = route.request();
      return req.isNavigationRequest() && req.url() === ursprung ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    const labor = page.locator('.ta-labor');
    const plan = labor.locator('.ta-bild .ta-plan');
    const gruppenwerkzeuge = labor.getByRole('group', { name: 'Ausgewählte Bauteile' });
    const knopf = (name: string) => labor.getByRole('button', { name, exact: true, includeHidden: true });
    const zaehle = async () => ({
      teile: await plan.locator('.ta-symbol').count(),
      adern: await plan.locator('.ta-ader').count()
    });
    const lage = async (id: string) => {
      const t = await plan.locator(`.ta-symbol[data-id="${id}"]`).getAttribute('transform');
      const m = /translate\((\S+)[ ,](\S+?)\)/.exec(t ?? '');
      return { x: Number(m?.[1]), y: Number(m?.[2]) };
    };
    const rueckTitel = () => knopf('Rückgängig').getAttribute('title');
    const wiederTitel = () => knopf('Wiederholen').getAttribute('title');

    await offenesProjekt(page, labor);
    await werkstattKlick(labor, 'Mehrfachauswahl');
    const start = await zaehle();
    assert.deepEqual(start, { teile: 2, adern: 6 }, 'Stern-Beispiel: zwei Teile, sechs Adern');

    // 1. Nur G1 duplizieren: keine Ader geht nach aussen mit.
    await plan.locator('.ta-symbol[data-id="G1"]').press('Enter');
    await gruppenwerkzeuge.getByText('1 ausgewählt', { exact: true }).waitFor();
    await page.keyboard.press('Control+d');
    await gruppenwerkzeuge.getByText('1 ausgewählt', { exact: true }).waitFor();
    assert.deepEqual(await zaehle(), { teile: 3, adern: 6 }, 'G1 allein: ein Teil neu, keine Ader nach aussen kopiert');
    assert.equal(await rueckTitel(), 'Rückgängig: Duplizieren (1 Teil)');
    await page.keyboard.press('Control+z');
    await labor.getByRole('status').getByText('Rückgängig: Duplizieren (1 Teil)').waitFor();
    assert.deepEqual(await zaehle(), start, 'Strg+Z nimmt das Duplikat weg');
    assert.equal(await wiederTitel(), 'Wiederholen: Duplizieren (1 Teil)');

    // 2. G1 und M1 duplizieren: beide Teile samt der sechs Adern zwischen ihnen.
    await page.keyboard.press('Escape');
    await werkstattKlick(labor, 'Mehrfachauswahl');
    await plan.locator('.ta-symbol[data-id="G1"]').press('Enter');
    await plan.locator('.ta-symbol[data-id="M1"]').press('Enter');
    await gruppenwerkzeuge.getByText('2 ausgewählt', { exact: true }).waitFor();
    await page.keyboard.press('Control+d');
    await gruppenwerkzeuge.getByText('2 ausgewählt', { exact: true }).waitFor();
    assert.deepEqual(await zaehle(), { teile: 4, adern: 12 }, 'Zwei Teile: zwei neu, alle Adern zwischen ihnen kopiert');
    assert.equal(await rueckTitel(), 'Rückgängig: Duplizieren (2 Teile)');
    assert.equal(await knopf('Rückgängig').getAttribute('aria-label'), 'Rückgängig');

    // Export vor dem Zurücknehmen, damit der Import danach den Stand mit Duplikaten prüft.
    const [datei] = await Promise.all([page.waitForEvent('download'), werkstattKlick(labor, 'Projekt exportieren')]);
    const inhalt = await readFile((await datei.path())!);

    // Ein Strg+Z stellt alles wieder her (Teile und Adern) und sagt es an.
    await page.keyboard.press('Control+z');
    await labor.getByRole('status').getByText('Rückgängig: Duplizieren (2 Teile)').waitFor();
    assert.deepEqual(await zaehle(), start, 'Strg+Z entfernt Teile und Adern');
    assert.equal(await wiederTitel(), 'Wiederholen: Duplizieren (2 Teile)');

    // 3. Ausrichten rechts und unten setzt die gleiche Koordinate.
    await page.keyboard.press('Escape');
    await werkstattKlick(labor, 'Mehrfachauswahl');
    await plan.locator('.ta-symbol[data-id="G1"]').press('Enter');
    await plan.locator('.ta-symbol[data-id="M1"]').press('Enter');
    await gruppenwerkzeuge.getByText('2 ausgewählt', { exact: true }).waitFor();
    await werkstattKlick(labor, 'Rechts ausrichten');
    assert.equal((await lage('G1')).x, (await lage('M1')).x, 'Rechts ausrichten: gleiche x-Koordinate');
    assert.equal(await rueckTitel(), 'Rückgängig: Gruppe rechts ausgerichtet (2 Teile)');
    await werkstattKlick(labor, 'Rückgängig');
    await werkstattKlick(labor, 'Unten ausrichten');
    assert.equal((await lage('G1')).y, (await lage('M1')).y, 'Unten ausrichten: gleiche y-Koordinate');
    await werkstattKlick(labor, 'Rückgängig');

    // 4. Gruppe verschieben ist EIN Schritt.
    const vorher = { g: await lage('G1'), m: await lage('M1') };
    const mitte = await plan.locator('.ta-symbol[data-id="G1"]').boundingBox();
    assert.ok(mitte, 'G1 hat eine Fläche');
    await page.mouse.move(mitte.x + mitte.width / 2, mitte.y + mitte.height / 2);
    await page.mouse.down();
    await page.mouse.move(mitte.x + mitte.width / 2 + 80, mitte.y + mitte.height / 2 + 40, { steps: 6 });
    await page.mouse.up();
    assert.equal(await rueckTitel(), 'Rückgängig: Gruppe verschoben (2 Teile)', 'das Verschieben ist EIN Verlaufsschritt');
    assert.notDeepEqual(await lage('G1'), vorher.g, 'die Gruppe ist verschoben');
    await page.keyboard.press('Control+z');
    await labor.getByRole('status').getByText('Rückgängig: Gruppe verschoben (2 Teile)').waitFor();
    assert.deepEqual(await lage('G1'), vorher.g, 'ein Strg+Z bringt G1 zurück');
    assert.deepEqual(await lage('M1'), vorher.m, 'ein Strg+Z bringt M1 zurück');

    // Der exportierte Stand mit Duplikaten wird als neue Kopie eingelesen: er muss gültig sein.
    await labor.locator('input[data-feld=import]').setInputFiles({
      name: 'Gruppe.redion-elektro', mimeType: 'application/json', buffer: inhalt
    });
    await labor.getByRole('status').getByText('Projekt als neue Kopie importiert.').waitFor();
    assert.deepEqual(await zaehle(), { teile: 4, adern: 12 }, 'Export→Import nach Duplizieren bleibt vollständig');

    assert.deepEqual(fehler, [], 'keine Laufzeitfehler');
    console.log(`${breite} px: Duplizieren, Ausrichten und Verlauf gruppiert geprüft.`);
    await context.close();
  }
} finally {
  await browser.close();
}
