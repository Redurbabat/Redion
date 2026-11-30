/* Schaltplan-Studio im echten Offline-Einstieg, nur synthetischer Bestand.
 * node --test pruefungen/schaltplan-studio-prototyp.test.mts */
import { chromium, type Page } from 'playwright';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

declare const Store: any;
declare const App: any;

const startdatei = process.env.REDION_STUDIO_EINZELDATEI ? 'redion-einzeldatei.html' : 'index.html';
const startpfad = process.env.REDION_STUDIO_DATEI ?? path.resolve(import.meta.dirname, '..', startdatei);
const index = pathToFileURL(startpfad).href;
const bilder = process.env.REDION_STUDIO_SNAPSHOTS;
const ladePlan = async (page: Page) => {
  await page.goto(index);
  await page.waitForFunction(() => typeof App !== 'undefined' && !!document.querySelector('#page')?.firstElementChild);
  return page.evaluate(async () => {
    Store.setMeta('rundgangGesehen', true);
    Store.setMeta('neuerungenGesehen', 99);
    Store.setMeta('kartenGemeldet', new Date().toISOString().slice(0, 10));
    const neu = Store.addPage(null, { text: 'Synthetischer Studio-Probeplan', icon: '⚡' });
    const api = (window as any).Schaltplan;
    const plan = api.neuerPlan();
    api.beispielBauen(plan, 'tuerklingel');
    plan.teile.push({ id: 'studio-k1', zeichen: 'spule', bmk: 'K1', x: 250, y: 150,
      drehung: 0, gespiegelt:false, nummern: {}, ebene: 'plan' });
    const b = Store.addBlock(neu.id, 'schaltplan', { text: 'Studio-Probe', plan });
    await Store.flush();
    App.zeichneBaum(); App.oeffne(neu.id);
    await new Promise(resolve => setTimeout(resolve, 800));
    document.querySelectorAll('.overlay,.produkt-onboarding-lage,#rg-willkommen,#rg-einladung').forEach(el => el.remove());
    return String(b.id);
  });
};
const planDaten = (page: Page, id: string) => page.evaluate(id => JSON.stringify(Store.getBlock(id).plan), id);

for (const width of [320, 390, 1440]) {
  test('Studio-Prototyp im Offline-Editor, ' + width + ' px', async () => {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({
        viewport: { width, height: width === 1440 ? 1000 : 844 },
        reducedMotion: 'reduce',
        hasTouch: width < 500,
        isMobile: width < 500,
      });
      await context.route(/^https?:/, route => route.abort());
      const page = await context.newPage();
      const fehler: string[] = [];
      page.on('pageerror', error => fehler.push(error.message));
      const id = await ladePlan(page);
      const plan = page.locator('.sp-wrap').first();
      const palette = plan.locator('.sp-palette');
      const fokus = plan.locator('[data-a="plan-fokus"]');
      const pruefen = plan.locator('.sp-pruef-fach');
      const vor = await planDaten(page, id);
      const breite = async () => (await plan.boundingBox())!.width;
      const schmal = (await breite()) <= 640;

      assert.equal(await palette.isVisible(), false, 'Bühne zuerst');
      await plan.evaluate((node: HTMLElement) => node.focus({ preventScroll: true }));
      await page.keyboard.press('/');
      const suche = palette.getByRole('searchbox', { name: 'Schaltzeichen suchen' });
      await suche.waitFor();
      assert.equal(await suche.evaluate(e => e === document.activeElement), true);
      await suche.fill('Lampe');
      await suche.press('Escape');
      assert.equal(await palette.isVisible(), false, 'Escape klappt die Palette aus dem Suchfeld zu');
      await plan.evaluate((node: HTMLElement) => node.focus({ preventScroll: true }));
      await page.keyboard.press('/');
      assert.equal(await suche.inputValue(), 'Lampe', 'Escape behält die Eingabe');
      const lampe = palette.locator('[data-sym="lampe"]').first();
      await lampe.waitFor();
      if (schmal) {
        const pane = (await palette.boundingBox())!;
        const body = (await plan.locator('.sp-koerper').boundingBox())!;
        assert.ok(pane.width > body.width * .8 && pane.width < body.width, 'unten breites, begrenztes Fach');
        assert.ok(pane.y > body.y && pane.height <= 275, 'oberer Teil der Bühne bleibt frei');
        const close = (await palette.locator('[data-p-close]').boundingBox())!;
        assert.ok(close.width >= 44 && close.height >= 44, 'Touch-Ziel zum Einklappen');
        assert.ok(close.x >= pane.x && close.x + close.width <= pane.x + pane.width,
          'Schliessen bleibt im sichtbaren Fach');
        await palette.locator('[data-p-close]').click({timeout:3000});
        assert.equal(await palette.isVisible(), false, 'Schliessen bleibt antippbar');
        await plan.evaluate((node: HTMLElement) => node.focus({ preventScroll: true }));
        await page.keyboard.press('/');
        await lampe.waitFor();
        if (bilder && width === 390) {
          await palette.evaluate(el => el.scrollIntoView({ block: 'center' }));
          await page.screenshot({path:path.join(bilder, 'schaltplan-fachzeichen-390.png')});
        }
        if (width < 500) await lampe.tap({timeout: 3000});
        else await lampe.click({timeout: 3000});
        assert.equal(await palette.isVisible(), false, 'Symbolwahl klappt das schmale Fach ein');
        assert.match(await plan.locator('.sp-platzierhinweis').innerText(), /Lampe.*Fläche tippen/i);
        await plan.getByRole('button',{name:'Platzieren abbrechen'}).click({timeout: 3000});
        assert.equal(await plan.locator('.sp-platzierhinweis').isVisible(), false);
      } else {
        await lampe.click({timeout: 3000});
        assert.equal(await palette.isVisible(), true, 'breite Palette bleibt für Serienplatzierung offen');
      }
      assert.equal(await planDaten(page, id), vor, 'kein Einfügen oder Modellzustand durch Auswahl');

      if (!(await palette.isVisible())) {
        await plan.evaluate((node: HTMLElement) => node.focus({ preventScroll: true }));
        await page.keyboard.press('b');
      }
      assert.equal(await suche.inputValue(), 'Lampe', 'Suche bleibt beim Einklappen erhalten');
      await fokus.click({timeout: 3000});
      assert.equal(await fokus.getAttribute('aria-pressed'), 'true');
      assert.equal(await palette.isVisible(), false);
      assert.equal(await plan.locator('.sp-leinwand svg').isVisible(), true);
      await fokus.press('Enter');
      assert.equal(await fokus.getAttribute('aria-pressed'), 'false');
      assert.equal(await planDaten(page, id), vor, 'Fokus ist reine Ansicht');

      await plan.evaluate((node: HTMLElement) => node.focus({ preventScroll: true }));
      await page.keyboard.press('1'); // Platziermodus (bis auf Desktop deaktiviert) zurücksetzen.
      const k1 = plan.locator('.sp-flaeche .sp-teil[data-id="studio-k1"]');
      await k1.click({timeout: 3000});
      const beiAuswahl = plan.locator('.sp-schnellkarte').getByRole('button', { name: 'Zeichnung prüfen' });
      await beiAuswahl.click({timeout: 3000});
      await pruefen.getByText('Schaltplan-Prüfzentrum', { exact: true }).waitFor();
      assert.match(await pruefen.innerText(), /keine elektrische Sicherheitsabnahme/);
      assert.equal(await planDaten(page, id), vor, 'Prüfzentrum ist lesend');
      if (bilder && width === 1440) {
        await pruefen.scrollIntoViewIfNeeded();
        await page.screenshot({path:path.join(bilder, 'schaltplan-pruefung-1440.png')});
      }
      await fokus.click({timeout: 3000});
      assert.equal(await pruefen.isVisible(), false);
      assert.equal(await fokus.getAttribute('aria-pressed'), 'true');
      assert.equal(await planDaten(page, id), vor);
      assert.deepEqual(fehler, []);
    } finally { await browser.close(); }
  });
}
