import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await page.goto(pathToFileURL(path.resolve(import.meta.dirname, '../index.html')).href);
  await page.waitForFunction(() => typeof App !== 'undefined' && !!document.querySelector('#page')?.firstElementChild);
  const result = await page.evaluate(async () => {
    function stromweg(name: string, folgen: string[][]) {
      const plan = Schaltplan.neuerPlan();
      Schaltplan.beispielBauen(plan, name);
      let spulen = {};
      return folgen.map(geschlossen => {
        const stellungen = Object.fromEntries(plan.teile.filter(t => geschlossen.includes(t.bmk)).map(t => [t.id, 1]));
        const erg = Stromfluss.rechne(plan, stellungen, spulen);
        spulen = erg.spulen;
        return plan.teile.filter(t => ['hupe','klingel','lampe','signalleuchte'].includes(t.zeichen) && erg.werte[t.id]?.fliesst)
          .map(t => [t.bmk, Math.round(erg.werte[t.id]!.Ubetrag)]);
      });
    }
    const alarm = stromweg('temperaturalarm', [[], ['B1'], ['B1','S1'], ['B1'], [], ['B1']]);
    const besuch = stromweg('besuchsanzeige', [[], ['S1'], ['S2'], ['S3'], ['S4'], ['S3','S4']]);
    const ruf = stromweg('werkstattruf', [[], ['S1'], ['S1','S2'], ['S2']]);
    Store.setMeta('rundgangGesehen', true); Store.setMeta('neuerungenGesehen', 1e9);
    const seite = Store.addPage(null, { text: 'Zeichenpult' });
    const block = Store.addBlock(seite.id, 'schaltplan', { plan: Schaltplan.neuerPlan() });
    await Store.flush(); App.zeichneBaum(); App.oeffne(seite.id);
    document.querySelectorAll('.overlay,.produkt-onboarding-lage,#rg-willkommen,#rg-einladung,#rg-neu').forEach(el => el.remove());
    return { alarm, besuch, ruf, id: block.id };
  });
  assert.deepEqual(result.ruf, [[], [['P2',12]], [['P1',230]], []]);
  assert.deepEqual(result.alarm, [[], [['P1',24],['P2',24]], [['P1',24]], [['P1',24]], [], [['P1',24],['P2',24]]]);
  assert.deepEqual(result.besuch.map(z => z.length), [0,1,2,2,2,4]);
  assert.ok(result.besuch.flat().every(([,v]) => v === 12));
  const suche = page.locator('.sp-pult-suche input');
  await suche.fill('Taster');
  await suche.press('Enter');
  const svg = page.locator('.sp-flaeche');
  await svg.click({ position: { x: 90, y: 90 } });
  await svg.click({ position: { x: 180, y: 130 } });
  assert.equal(await page.evaluate(id => Store.getBlock(id).plan.teile.length, result.id), 2);
  await page.locator('.sp-kopf [data-a="zurueck"]').click();
  assert.equal(await page.evaluate(id => Store.getBlock(id).plan.teile.length, result.id), 1);
  await page.locator('.sp-kopf [data-a="netz"]').click();
  await page.locator('.menu [data-s="werkstattruf"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.sp-wrap').length === 2);
  assert.equal(await page.evaluate(id => Store.getBlock(id).plan.teile.length, result.id), 1);
  console.log('Rufziele, Selbsthaltung, Besuchsanzeige, Zeichensuche, Serienplatzierung und Rückgängig geprüft.');
} finally {
  await browser.close();
}
