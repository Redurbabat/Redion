// Altbestand im Browser (Plan-Punkt 47): Projektdateien aus der Basis und aus v1819 werden über
// die Import-Oberfläche der Werkstatt geladen, der Plan erscheint, die Versorgung schaltet ein.
// Bei 1366 px und 390 px. Die Dateien liegen in pruefungen/fixtures/elektro-alt/ (erzeugen.mts).
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ordner = new URL('./fixtures/elektro-alt/', import.meta.url);
const namen = (await readdir(ordner)).filter(n => n.endsWith('.redion-elektro.json')).sort();
assert.equal(namen.length, 5, 'erwartet 5 Altdateien der Basis');
const projekte = [...namen.map(name => new URL(name, ordner)),
  new URL('./fixtures/elektro-v1819-motorschutz.redion-elektro.json', import.meta.url)];
const ursprung = 'https://elektro-altbestand.test/';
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
    page.setDefaultTimeout(10000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);

    const labor = page.locator('.ta-labor');
    const plan = labor.locator('.ta-bild .ta-plan');
    const versorgung = labor.locator('[data-aktion="versorgung"]');

    for (const projekt of projekte) {
      const name = projekt.pathname.split('/').at(-1)!;
      const bytes = await readFile(projekt);
      await labor.locator('input[data-feld=import]').setInputFiles({
        name: 'Altbestand.redion-elektro.json', mimeType: 'application/json', buffer: bytes
      });
      await labor.getByRole('status').getByText('Projekt als neue Kopie importiert.').waitFor();
      // Der Plan erscheint und hat einen Titel.
      await plan.waitFor();
      assert.equal(await plan.isVisible(), true, breite + ' px: Plan nicht sichtbar bei ' + name);
      const titel = (await labor.locator('.ta-projekttitel h1').textContent())?.trim() ?? '';
      assert.ok(titel.length > 0, breite + ' px: leerer Titel bei ' + name);
      // Versorgung einschalten: der Zustand wird »ein«, nicht »aus«.
      if (await versorgung.getAttribute('aria-label') === 'Versorgung einschalten') await versorgung.click();
      await page.locator('.ta-labor[data-zustand="ein"]').waitFor();
      assert.equal(await versorgung.getAttribute('aria-label'), 'Versorgung ausschalten', breite + ' px: ' + name);
    }
    assert.deepEqual(fehler, [], breite + ' px: Seitenfehler');
    await context.close();
  }
  console.log(`${projekte.length} Altdateien bei 1366 px und 390 px geladen, Plan da, Versorgung ein.`);
} finally {
  await browser.close();
}
