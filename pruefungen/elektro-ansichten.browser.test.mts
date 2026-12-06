import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

declare const App: { zeichneBaum(): void; oeffne(id: string): void };
declare const Store: {
  addPage(parent: null, data: { text: string }): { id: string };
  addBlock(parent: string, art: string, data: { text: string }): unknown;
  flush(): Promise<void>;
};

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-ansichten.test/';
const screenshots = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const mobil of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: mobil ? 390 : 1440, height: mobil ? 950 : 1140 },
      deviceScaleFactor: mobil ? 2 : 1, isMobile: mobil, hasTouch: mobil, serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const request = route.request();
      return request.isNavigationRequest() && request.url() === url
        ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(url + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await page.evaluate(async () => {
      const seite = Store.addPage(null, { text: 'Fachzeichnen' });
      Store.addBlock(seite.id, 'schaltplan', { text: '' });
      await Store.flush();
      App.zeichneBaum();
      App.oeffne(seite.id);
    });
    const labor = page.locator('.ta-labor');
    const plan = page.locator('.sp-wrap');
    const einstieg = plan.getByRole('group', { name: 'Leerer Schaltplan' }).getByRole('button', { name: 'Elektro-Werkstatt' });
    await einstieg.waitFor();
    if (screenshots && !mobil) {
      await plan.screenshot({ path: join(screenshots, 'Redion-Schaltplan-Werkstatt.png'), animations: 'disabled' });
    }
    if (mobil) {
      await plan.getByRole('button', { name: 'Bereiche' }).click();
      await page.locator('[data-bereich="elektro-werkstatt"]').click();
    } else {
      await einstieg.click();
    }
    await labor.waitFor();
    const taste = (name: string) => labor.getByRole('button', { name, exact: true });
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const ansichten = labor.getByRole('group', { name: 'Ansichten', exact: true });
    const bild = labor.locator('.ta-bild');
    await click('Beispiel öffnen');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await labor.getByRole('heading', { level: 1, name: /Stern/ }).waitFor();
    if (mobil) {
      const wahl = labor.getByRole('combobox', { name: 'Ansicht', exact: true });
      // Seit der Oberflächenarbeit (elektro-oberflaeche) bleibt die Knopfleiste auch am Telefon sichtbar.
      assert.equal(await ansichten.isVisible(), true);
      assert.equal(await wahl.locator('option').count(), 5);
      assert.equal(await wahl.locator('option:checked').textContent(), 'Stromlaufschema');
    } else {
      assert.equal(await ansichten.getByRole('button').count(), 5);
      assert.equal(await taste('Stromlaufschema').getAttribute('aria-pressed'), 'true');
      assert.equal(await ansichten.locator('[aria-pressed=true]').count(), 1);
    }
    assert.ok(await bild.locator('.ta-ader.aktiv').count() >= 3);
    assert.ok(await taste('Bauteil hinzufügen').isVisible());

    const menue = labor.locator('.ta-projektmenue summary');
    await menue.click();
    await taste('Projekt exportieren').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await taste('Projekt exportieren').isVisible(), false);
    assert.equal(await menue.evaluate(el => document.activeElement === el), true);
    await click('Geräteansicht');
    await bild.locator('.ta-motor-front').waitFor();
    if (!mobil) {
      await taste('Geräteansicht').press('ArrowRight');
      assert.equal(await taste('Grundriss').getAttribute('aria-pressed'), 'true');
      assert.equal(await taste('Grundriss').evaluate(el => document.activeElement === el), true);
      await taste('Grundriss').press('End');
      assert.equal(await taste('Verdrahtung').getAttribute('aria-pressed'), 'true');
      await bild.getByRole('table').waitFor();
    } else {
      await click('Installationsplan');
      await taste('Kabelweg zeichnen').waitFor();
    }
    await click('Stromlaufschema');
    const scrollX = await bild.evaluate(el => {
      el.scrollLeft = 140;
      return el.scrollLeft;
    });
    if (mobil) assert.ok(scrollX > 0);
    await click('Grundriss');
    await click('Stromlaufschema');
    assert.equal(await bild.evaluate(el => el.scrollLeft), scrollX);
    if (mobil) {
      await click('Anschlüsse');
      assert.equal(await labor.locator('.ta-inspektor').evaluate(el => document.activeElement === el), true);
      await click('Zum Plan');
      assert.equal(await labor.locator('.ta-haupt').evaluate(el => document.activeElement === el), true);
      await click('Plan einpassen');
      assert.equal(await bild.getAttribute('data-eingepasst'), 'true');
      assert.equal(await bild.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
      await click('Geräteansicht');
      assert.equal(await bild.getAttribute('data-eingepasst'), 'false');
      await click('Stromlaufschema');
      assert.equal(await bild.getAttribute('data-eingepasst'), 'true');
      await labor.locator('.ta-ansichtsbereich').evaluate(el => {
        const scroll = document.getElementById('scroll')!;
        scroll.scrollTop = 0;
        scroll.scrollTop = el.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 7;
      });
    } else {
      await labor.locator('.ta-inspektor').getByRole('button', { name: 'M1', exact: true }).click();
      await page.evaluate(() => document.getElementById('scroll')?.scrollTo(0, 0));
    }
    if (screenshots) await page.screenshot({
      path: join(screenshots, mobil ? 'Redion-Elektro-Werkstatt-Handy.png' : 'Redion-Elektro-Werkstatt-Desktop.png'),
      animations: 'disabled'
    });
    assert.deepEqual(fehler, []);
    console.log(mobil ? 'Handy: Einstieg, Ansichten, Anschlüsse und Einpassen geprüft.'
      : 'Desktop: Einstieg, Tastatur, Ansichten und Stromfluss geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
