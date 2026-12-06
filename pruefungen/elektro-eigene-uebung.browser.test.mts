import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Etappe 7, Punkt 37: ein eigener Plan als Übung. Ein weggelassenes Gerät erscheint in der
// Startplan-Vorschau als Platzhalter, eine geleerte Beschriftung als «?». In der Lernkopie fehlt das
// Gerät, und die Beschriftung ist leer.
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-eigene-uebung.test/';
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});
try {
  for (const breite of [1366, 390]) {
    const mobil = breite < 600;
    const context = await browser.newContext({
      viewport: { width: breite, height: mobil ? 844 : 960 }, isMobile: mobil, hasTouch: mobil,
      reducedMotion: 'reduce', serviceWorkers: 'block'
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
    await context.setOffline(true);

    const labor = page.locator('.ta-labor');
    const plan = labor.locator('.ta-bild .ta-plan');
    const dialog = page.getByRole('dialog');
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const beschriftung = (ort: typeof plan, id: string) => ort.locator('.ta-symbol[data-id="' + id + '"]').getAttribute('aria-label');

    await click('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();

    await click('Übung erstellen');
    await dialog.getByRole('textbox', { name: 'Aufgabenstellung' }).fill('Setze den Motor ein. Die Stromquelle hat keine Beschriftung.');
    await dialog.getByRole('button', { name: 'Weiter' }).click();
    await dialog.getByRole('checkbox', { name: 'M1 · Motorenklemmenbrett', exact: true }).check();
    await dialog.getByRole('checkbox', { name: /^G1 · Beschriftung leeren$/ }).check();
    await dialog.getByRole('button', { name: 'Weiter' }).click();

    await dialog.locator('details[data-startvorschau] summary').click();
    const bild = dialog.locator('.ta-startbild');
    await bild.locator('.ta-platzhalter').getByText('hier fehlt ein Gerät').waitFor();
    assert.equal(await bild.locator('.ta-platzhalter').count(), 1);
    assert.equal(await bild.locator('.ta-symbol[data-id="M1"]').count(), 0, 'das weggelassene Gerät ist nicht gezeichnet');
    assert.equal((await beschriftung(bild, 'G1') ?? '').replace(/\s+$/, ''), 'G1 · ?', 'die geleerte Beschriftung zeigt ein Fragezeichen');

    await dialog.getByRole('button', { name: 'Übung speichern' }).click();
    await dialog.waitFor({ state: 'hidden' });

    const projekt = labor.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true });
    const original = await projekt.inputValue();
    const vorher = (await beschriftung(plan, 'G1')) ?? '';
    assert.ok(vorher.replace(/\s+$/, '') !== 'G1 ·', 'der Ausgangsplan hat eine Beschriftung');

    await click('Lernkopie erstellen');
    assert.notEqual(await projekt.inputValue(), original);
    assert.equal(await plan.locator('.ta-symbol[data-id="M1"]').count(), 0, 'in der Lernkopie fehlt das Gerät');
    assert.equal((await beschriftung(plan, 'G1') ?? '').replace(/\s+$/, ''), 'G1 ·', 'in der Lernkopie ist die Beschriftung leer');
    await labor.locator('.ta-autor').getByRole('button', { name: 'M1 · Motorenklemmenbrett', exact: true }).waitFor();
    const lernbereich = labor.locator('.ta-autor');
    await lernbereich.getByRole('heading', { name: 'Geräte beschriften · 0/1' }).waitFor();
    await click('G1 beschriften');
    await dialog.getByLabel('Deine Beschriftung').fill('Meine Antwort');
    await dialog.getByRole('button', { name: 'Antwort speichern' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await lernbereich.getByRole('heading', { name: 'Geräte beschriften · 1/1' }).waitFor();
    assert.match((await beschriftung(plan, 'G1')) ?? '', /Meine Antwort/);
    await click('Lösung prüfen');
    await lernbereich.getByText(/Noch nicht richtig/).waitFor();
    await click('G1 beschriften');
    await dialog.getByLabel('Deine Beschriftung').fill('');
    await dialog.getByRole('button', { name: 'Antwort speichern' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await lernbereich.getByRole('heading', { name: 'Geräte beschriften · 0/1' }).waitFor();

    assert.deepEqual(fehler, []);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log('elektro-eigene-uebung: Übung mit Gerät und Beschriftung in 1366 px und 390 px bestanden');
