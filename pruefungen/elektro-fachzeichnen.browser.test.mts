import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

/* Etappe 8, Paket C: der Werkstattplan in einer Seite.
   Ablauf mit echten Klicks, bei 1366 und 390 px:
   Werkstatt öffnen → Beispiel öffnen → „In Seite einfügen …" (Grundriss) →
   auf der Seite ein Block mit Momentaufnahme (ein Bild, das wirklich lädt) →
   „In der Werkstatt öffnen" zeigt dieselbe Ansicht des gleichen Projekts →
   Projekt weg → Meldung statt Absturz. */

const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-fachzeichnen.test/';
const executablePath = process.env.REDION_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const SPEICHER = 'elektro:temperaturalarm:v1';
const FEHLT = 'Der Werkstattplan wurde gelöscht oder liegt auf einem anderen Gerät.';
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
    page.setDefaultTimeout(8500);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung);
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);

    // Eine Seite ist offen; die Werkstatt öffnet sich danach, die zuletzt geöffnete Seite bleibt.
    const seite = await page.evaluate(() => {
      const p = Store.addPage(null, { text: 'Fachzeichnung' });
      App.zeigeBlock(p.id);
      return p.id as string;
    });
    assert.equal(await page.evaluate(() => Store.getMeta('letzte')), seite, 'Die Seite wurde nicht geöffnet');
    await page.evaluate(() => { location.hash = '#elektro-werkstatt'; });

    const labor = page.locator('.ta-labor');
    const klick = (name: string) => werkstattKlick(labor, name, mobil);
    await labor.waitFor();

    // Das Beispiel öffnet einen Dialog; die erste Schaltung der Übungsreihe genügt.
    await klick('Beispiel öffnen');
    await page.getByRole('dialog', { name: 'Beispiel öffnen' }).getByRole('button', { name: 'Beispiel als Projekt öffnen', exact: true }).click();
    await page.getByRole('dialog', { name: 'Beispiel öffnen' }).waitFor({ state: 'detached' });

    // Einfügen: Dialog, Grundriss wählen, bestätigen.
    await klick('In Seite einfügen …');
    const dialog = page.getByRole('dialog', { name: 'In Seite einfügen' });
    await dialog.waitFor();
    await dialog.getByLabel('Grundriss', { exact: true }).check();
    await dialog.getByRole('button', { name: 'Einfügen', exact: true }).click();
    await page.getByText('Der Werkstattplan steht jetzt auf der Seite.').first().waitFor();

    // Der Block: Projekt und Ansicht stehen am Block, das Bild ist eine Datei.
    const block = await page.evaluate(id => {
      const b = Store.childrenOf(id).find((k: any) => k.type === 'werkstattansicht') as any;
      return b ? { id: b.id, bildId: b.bildId, projekt: b.werkstattProjekt, ansicht: b.werkstattAnsicht } : null;
    }, seite);
    assert.ok(block, 'Auf der Seite fehlt der Werkstattplan-Block');
    assert.ok(block.bildId, 'Der Block trägt kein Bild');
    assert.equal(block.ansicht, 'grundriss');
    const projektId = await page.evaluate(s => (Store.getMeta(s, []) as any[]).map(p => p.id), SPEICHER);
    assert.ok(projektId.includes(block.projekt), 'Der Block zeigt auf kein gespeichertes Projekt');

    // Auf der Seite: ein Bild, das wirklich lädt, und der Knopf.
    await page.evaluate(id => App.zeigeBlock(id), block.id);
    const figur = page.locator('.wa-block').first();
    await figur.waitFor();
    const bild = figur.locator('img.wa-bild');
    await bild.waitFor();
    await page.waitForFunction(() => {
      const img = document.querySelector('img.wa-bild') as HTMLImageElement | null;
      return !!img && img.complete && img.naturalWidth > 0;
    });
    assert.ok(await bild.evaluate((el: HTMLImageElement) => el.naturalWidth) > 0, 'Die Momentaufnahme lädt nicht');
    const knopf = figur.getByRole('button', { name: 'In der Werkstatt öffnen', exact: true });
    assert.ok(await knopf.isVisible());
    const hoehe = await knopf.evaluate(el => el.getBoundingClientRect().height);
    assert.ok(hoehe >= 44 || !mobil, `Der Knopf misst am Telefon ${hoehe} px`);

    // Der Knopf öffnet die Werkstatt mit demselben Projekt und der Ansicht „Grundriss".
    await knopf.click();
    await labor.waitFor();
    const gewaehlt = await page.evaluate(() => {
      const knopfAnsicht = document.querySelector('.ta-labor [data-aktion="ansicht"][aria-pressed="true"]');
      return knopfAnsicht?.getAttribute('data-id') ?? null;
    });
    assert.equal(gewaehlt, 'grundriss', 'Die Werkstatt öffnet nicht die Ansicht des Blocks');
    const offenesProjekt = await page.evaluate(() => (document.querySelector('.ta-labor [data-feld="projekt"]') as HTMLSelectElement | null)?.value ?? null);
    assert.equal(offenesProjekt, block.projekt, 'Die Werkstatt öffnet ein anderes Projekt');

    // Projekt weg: der Knopf meldet es, statt abzustürzen.
    await page.evaluate(([id, s]) => {
      Store.setMeta(s, (Store.getMeta(s, []) as any[]).filter(p => p.id !== id));
    }, [block.projekt, SPEICHER]);
    await page.evaluate(id => App.zeigeBlock(id), block.id);
    await figur.getByRole('button', { name: 'In der Werkstatt öffnen', exact: true }).click();
    await page.getByText(FEHLT).first().waitFor();

    assert.deepEqual(fehler, [], 'Seitenfehler: ' + fehler.join(' | '));
    await context.close();
  }
  console.log('elektro-fachzeichnen: 1366 und 390 px grün');
} finally {
  await browser.close();
}
