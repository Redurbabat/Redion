import { werkstattKlick, werkstattMenue, werkstattProjektwahl } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Geräusche der Werkstatt: Taster (druck/los), Wippe, Wahl, Schütz und Motor (anlauf, betrieb, auslauf).
// Geprüft wird das Protokoll TemperaturalarmTon.protokoll, nicht der Lautsprecher.
const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-geraeusche.test/';
const executablePath = process.env.REDION_CHROMIUM;
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--autoplay-policy=no-user-gesture-required'],
});

try {
  for (const breite of [1366, 390]) {
    const mobil = breite < 600;
    const context = await browser.newContext({
      viewport: { width: breite, height: mobil ? 844 : 960 }, isMobile: mobil, hasTouch: mobil,
      reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    await context.route('**/*', route => {
      const request = route.request();
      return request.url() === ursprung && request.isNavigationRequest()
        ? route.fulfill({ contentType: 'text/html', body: datei })
        : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);

    const labor = page.locator('.ta-labor');
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const schalter = (id?: string) => labor.locator('.ta-schalter button' + (id ? `[data-id="${id}"]` : '')).first();
    const schalten = async (id?: string) => {
      await werkstattMenue(labor, 'ta-simmenue');
      const ziel = schalter(id);
      if (mobil) await ziel.tap();
      else await ziel.click();
    };
    const protokoll = () => page.evaluate(() => TemperaturalarmTon.protokoll.map(e => e.klang + ' ' + e.phase));
    const leeren = () => page.evaluate(() => { TemperaturalarmTon.protokoll.length = 0; });
    const warteAuf = (zahl: number) => page.waitForFunction(n => TemperaturalarmTon.protokoll.length >= n, zahl);
    const beispiel = async (schaltung: string) => {
      await click('Beispiel öffnen');
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Schaltung').selectOption(schaltung);
      await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
    };

    // Kanäle unverändert: der Lautstärken-Dialog bedient alle sechs.
    const kanaele = await page.evaluate(() => Object.keys(TemperaturalarmTon.kanaele));
    assert.deepEqual(kanaele, ['taster', 'relais', 'summer', 'motor', 'hupe', 'glocke']);

    // 1. Motor mit Wippschalter und Schütz.
    await beispiel('motor');
    await click('Ton einschalten');
    await labor.getByRole('button', { name: 'Ton ausschalten', exact: true }).waitFor();
    await leeren();

    await schalten();
    await warteAuf(3);
    assert.deepEqual((await protokoll()).slice(0, 3), ['wippe an', 'schuetz an', 'motor anlauf']);
    await page.waitForTimeout(1000);
    assert.ok((await protokoll()).includes('motor betrieb'), 'Motor läuft nach dem Anlauf im Betrieb');

    await schalten();
    await page.waitForFunction(() => TemperaturalarmTon.protokoll.some(e => e.klang === 'motor' && e.phase === 'auslauf'));
    assert.deepEqual((await protokoll()).slice(-3), ['wippe aus', 'schuetz aus', 'motor auslauf']);

    // 2. Taster: Druck und Loslassen sind zwei verschiedene Einträge.
    await leeren();
    await beispiel('treppe');
    await werkstattMenue(labor, 'ta-simmenue');
    if (await labor.getByRole('button', { name: 'Ton einschalten', exact: true, includeHidden: true }).count()) await click('Ton einschalten');
    await labor.getByRole('button', { name: 'Ton ausschalten', exact: true }).waitFor();
    await leeren();
    await schalten();
    await warteAuf(2);
    await page.waitForTimeout(900);
    const taster = await protokoll();
    assert.ok(taster.includes('taster druck'), 'Taster druck');
    assert.ok(taster.includes('taster los'), 'Taster los');
    assert.equal(taster.indexOf('taster druck') < taster.indexOf('taster los'), true);

    // 3. Wechselschalter (Wippschalter, Katalog 'wechsler') in der Rufschaltung klingt wie eine Wippe.
    // Die Bedienungsart bleibt 'wahl' (Prüfungen lesen sie); nur der Klang folgt dem Bauteil, denn
    // der Wahlschalter mit drei Stellungen (stufen) hat seinen eigenen Klang mit Rasten.
    await leeren();
    await werkstattProjektwahl(labor, labor.locator('[data-feld=aufgabe]'), 'ruf');
    await schalten('S2');
    await warteAuf(1);
    await schalten('S2');
    await warteAuf(2);
    const wippe = await protokoll();
    assert.deepEqual(wippe.slice(0, 2), ['wippe an', 'wippe aus']);

    // 4. Lautstärken-Dialog zeigt alle sechs Kanäle.
    await click('Lautstärken');
    const dialog = page.getByRole('dialog');
    assert.equal(await dialog.locator('input[type=range]').count(), 6);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    assert.deepEqual(fehler, [], 'keine Fehler auf der Seite');
    await context.close();
    console.log(`geräusche ${breite} px: Motor, Taster, Wippe, Wahl und Lautstärken grün`);
  }
} finally {
  await browser.close();
}
