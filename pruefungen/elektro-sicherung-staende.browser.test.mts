import { werkstattKlick, werkstattMenue, werkstattProjektwahl } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Etappe 8, Punkte 41 und 42: Notsicherung nach einem Absturz und benannte Projektstände.
// Echte Klicks und Tasten in der fertigen Einzeldatei, bei 1366 und 390 px.
const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-sicherung.test/';
const executablePath = process.env.REDION_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath } : {});

try {
  for (const breite of [1366, 390]) {
    const mobil = breite < 600;
    const context = await browser.newContext({
      viewport: { width: breite, height: mobil ? 844 : 960 }, isMobile: mobil, hasTouch: mobil,
      reducedMotion: 'reduce', serviceWorkers: 'block'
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

    const oeffnen = async () => {
      await page.goto(ursprung + '#elektro-werkstatt');
      await page.locator('.ta-labor').waitFor();
    };
    await oeffnen();
    const loslegen = page.getByRole('button', { name: /Loslegen/ });
    await loslegen.click();
    await context.setOffline(true);

    const labor = page.locator('.ta-labor');
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const projektklick = async (name: string) => {
      await werkstattMenue(labor, 'ta-projektmenue');
      await click(name);
    };
    const dialog = () => page.getByRole('dialog');
    const balken = page.locator('.ta-notsicherung');
    // Schreibt den Speicher so, dass das reguläre Speichern scheitert, die Notsicherung aber nicht.
    const speichernScheitern = () => page.evaluate(() => {
      const store = new Function('return Store')() as { metaListeAendern: unknown };
      store.metaListeAendern = () => Promise.reject(new Error('Probe: Ablage nicht erreichbar'));
    });
    const umbenennen = async (name: string) => {
      await projektklick('Projekt benennen');
      await dialog().getByLabel('Projektname').fill(name);
      await dialog().getByRole('button', { name: 'Name speichern' }).click();
      await labor.getByRole('heading', { name, exact: true }).waitFor();
    };

    // Ein Projekt anlegen und einmal regulär speichern.
    await click('Leeres Projekt');
    await umbenennen('Notsicherung Probe');
    await page.waitForTimeout(1200);

    // §41: Speichern scheitert, die Änderung ist nur noch in der Notsicherung.
    await speichernScheitern();
    await umbenennen('Ungesichert');
    await page.waitForTimeout(1500);
    await page.reload();
    await labor.waitFor();
    await balken.getByText(/Ungesicherte Änderungen von \d{2}:\d{2} gefunden\./).waitFor();
    await balken.getByRole('button', { name: 'Wiederherstellen', exact: true }).click();
    await page.waitForTimeout(500);
    await labor.getByRole('heading', { name: 'Ungesichert', exact: true }).waitFor();
    assert.equal(await balken.count(), 0, 'Der Balken bleibt nach dem Wiederherstellen nicht stehen.');

    // §41: Verwerfen fragt zuerst; Abbrechen lässt die Notsicherung stehen.
    await speichernScheitern();
    await umbenennen('Zweiter Stand');
    await page.waitForTimeout(1500);
    await page.reload();
    await labor.waitFor();
    await balken.getByText(/Ungesicherte Änderungen/).waitFor();
    await balken.getByRole('button', { name: 'Verwerfen', exact: true }).click();
    await dialog().getByRole('heading', { name: 'Notsicherung verwerfen?' }).waitFor();
    await dialog().getByRole('button', { name: 'Abbrechen', exact: true }).click();
    await page.waitForTimeout(300);
    assert.equal(await balken.count(), 1, 'Abbrechen darf die Notsicherung nicht löschen.');
    await balken.getByRole('button', { name: 'Verwerfen', exact: true }).click();
    await dialog().getByRole('button', { name: 'Verwerfen', exact: true }).click();
    await page.waitForTimeout(300);
    assert.equal(await balken.count(), 0);
    await page.reload();
    await labor.waitFor();
    await page.waitForTimeout(400);
    assert.equal(await balken.count(), 0, 'Nach dem Verwerfen darf beim Neuladen nichts mehr erscheinen.');

    // §42: Stand «Aufgabe» speichern, weiterarbeiten, als Kopie öffnen.
    await labor.getByRole('heading', { name: 'Ungesichert', exact: true }).waitFor();
    await werkstattMenue(labor, 'ta-projektmenue');
    await click('Stand speichern …');
    await dialog().getByRole('button', { name: 'Aufgabe', exact: true }).click();
    await dialog().getByRole('button', { name: 'Stand speichern', exact: true }).click();
    await labor.getByText('Stand «Aufgabe» gespeichert.').waitFor();

    await umbenennen('Geändert');

    await projektklick('Gespeicherte Stände');
    await dialog().getByRole('heading', { name: 'Gespeicherte Stände' }).waitFor();
    await dialog().locator('.ta-stand-name', { hasText: 'Aufgabe' }).waitFor();
    await dialog().getByRole('button', { name: 'Als Kopie öffnen', exact: true }).click();
    await labor.getByRole('heading', { name: 'Ungesichert · Aufgabe', exact: true }).waitFor();

    // Das Original bleibt, wie es war; beide sind nach dem Neuladen da.
    await page.reload();
    await labor.waitFor();
    const auswahl = labor.locator('[data-feld=projekt] option');
    await werkstattMenue(labor, 'ta-projektmenue');
    const namen = await auswahl.allTextContents();
    assert.ok(namen.some(n => n.includes('Geändert')), 'Das Original fehlt nach dem Neuladen: ' + namen.join(' | '));
    assert.ok(namen.some(n => n.includes('Ungesichert · Aufgabe')), 'Die Kopie fehlt nach dem Neuladen: ' + namen.join(' | '));

    // §42: Löschen fragt zuerst; Nein lässt den Stand stehen. Die Stände hängen am Original, also dorthin zurück.
    await werkstattProjektwahl(labor, labor.locator('[data-feld=projekt]'), { label: 'Geändert' });
    await werkstattMenue(labor, 'ta-projektmenue');
    await click('Gespeicherte Stände');
    await dialog().getByRole('button', { name: 'Löschen', exact: true }).click();
    await dialog().getByText('Wirklich löschen?').waitFor();
    await dialog().getByRole('button', { name: 'Nein', exact: true }).click();
    await dialog().getByRole('button', { name: 'Löschen', exact: true }).waitFor();
    await dialog().getByRole('button', { name: 'Löschen', exact: true }).click();
    await dialog().getByRole('button', { name: 'Ja, löschen', exact: true }).click();
    await dialog().getByText('Noch keine Stände gespeichert.').waitFor();

    assert.deepEqual(fehler, []);
    await context.close();
    console.log(breite + ' px: Notsicherung (wiederherstellen, verwerfen mit Rückfrage) und Stände (speichern, als Kopie öffnen, löschen mit Rückfrage) geprüft.');
  }
} finally {
  await browser.close();
}
