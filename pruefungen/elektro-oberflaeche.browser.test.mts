import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, type Locator } from 'playwright';

const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-oberflaeche.test/';
const executablePath = process.env.REDION_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const ansichtenReihe = ['stromlauf', 'geraete', 'grundriss', 'installation', 'verdrahtung'];

const oeffne = async (breite: number, hoehe: number, mobil: boolean) => {
  const context = await browser.newContext({
    viewport: { width: breite, height: hoehe }, isMobile: mobil, hasTouch: mobil,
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
  await page.goto(ursprung + '#elektro-werkstatt');
  await page.getByRole('button', { name: /Loslegen/ }).click();
  const labor = page.locator('.ta-labor');
  await labor.locator('.ta-planfeld').waitFor();
  return { context, page, labor, fehler };
};

const groesse = (labor: Locator, sel: string) =>
  labor.locator(sel).evaluate(el => {
    const b = el.getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });

try {
  // 1366 x 960: Planfläche, Tastenkürzel, aria-current
  {
    const { context, page, labor, fehler } = await oeffne(1366, 960, false);
    const planfeld = () => groesse(labor, '.ta-planfeld');
    const offen = () => labor.locator('aside.ta-katalog').isVisible();
    const inspektorOffen = () => labor.locator('aside.ta-inspektor').evaluate(el => el.classList.contains('ta-inspektor-offen'));

    const anteil = await planfeld();
    const hoehe = anteil.h / 960, breite = anteil.w / 1366;
    console.log(`Planfläche bei 1366x960 (Anschlüsse zu): ${Math.round(anteil.w)}x${Math.round(anteil.h)} px = ${(hoehe * 100).toFixed(1)} % Höhe, ${(breite * 100).toFixed(1)} % Breite`);
    assert.ok(hoehe >= 0.6, 'Plan zu niedrig: ' + hoehe);
    assert.ok(breite >= 0.7, 'Plan zu schmal: ' + breite);

    // Alt+2 öffnet und schliesst den Inspektor, Fokus wandert mit
    assert.equal(await inspektorOffen(), false);
    await labor.locator('.ta-haupt').focus();
    await page.keyboard.press('Alt+Digit2');
    assert.equal(await inspektorOffen(), true);
    assert.equal(await labor.locator('aside.ta-inspektor').evaluate(el => el === document.activeElement), true);
    const mitInspektor = await planfeld();
    console.log(`Planfläche mit offenem Anschlüsse-Inspektor: ${Math.round(mitInspektor.w)}x${Math.round(mitInspektor.h)} px`);
    await page.keyboard.press('Alt+Digit2');
    assert.equal(await inspektorOffen(), false);
    assert.equal(await labor.locator('.ta-haupt').evaluate(el => el === document.activeElement), true);
    assert.equal(await labor.locator('[data-aktion="inspektor"]').getAttribute('title'), 'Anschlüsse und Messwerte (Alt+2)');

    // Alt+1 wird nur dort angeboten, wo die Palette auch erscheint
    await page.keyboard.press('Alt+Digit1');
    assert.equal(await offen(), false, 'Palette darf im Beispiel nicht aufgehen');

    await labor.locator('.ta-projektmenue summary').click();
    await labor.getByRole('button', { name: 'Leeres Projekt', exact: true }).click();
    await labor.locator('.ta-bild svg.ta-plan').first().waitFor();
    await page.keyboard.press('Alt+Digit1');
    assert.equal(await offen(), true);
    assert.equal(await labor.locator('.ta-katalog-suche').evaluate(el => el === document.activeElement), true);
    // Alt+1 schliesst die Palette auch aus ihrem eigenen Suchfeld.
    await page.keyboard.press('Alt+Digit1');
    assert.equal(await offen(), false);
    assert.equal(await labor.locator('.ta-haupt').evaluate(el => el === document.activeElement), true);

    // aria-current wandert in fester Reihenfolge
    const knopf = (id: string) => labor.locator('.ta-ansichten button[data-aktion="ansicht"][data-id="' + id + '"]');
    assert.deepEqual(await labor.locator('.ta-ansichten button[data-aktion="ansicht"]').evaluateAll(
      els => els.map(el => el.getAttribute('data-id'))), ansichtenReihe);
    for (const id of ansichtenReihe) {
      await knopf(id).click();
      assert.equal(await knopf(id).getAttribute('aria-current'), 'page', id);
      assert.equal(await labor.locator('.ta-ansichten [aria-current="page"]').count(), 1);
      const linie = await knopf(id).evaluate(el => getComputedStyle(el).boxShadow);
      assert.notEqual(linie, 'none', 'Unterstreichung fehlt bei ' + id);
      assert.equal(await knopf(id).getAttribute('aria-pressed'), 'true');
    }
    assert.deepEqual(fehler, []);
    await context.close();
  }

  // 390 x 844, Touch: Ansichten-Leiste erreichbar, Knöpfe mindestens 44 px
  {
    const { context, labor, fehler } = await oeffne(390, 844, true);
    const leiste = labor.locator('.ta-ansichten');
    assert.equal(await leiste.isVisible(), true);
    const alle = labor.locator('.ta-ansichten button[data-aktion="ansicht"]');
    assert.equal(await alle.count(), 5);
    for (let i = 0; i < 5; i++) {
      const knopf = alle.nth(i);
      await knopf.evaluate(el => el.scrollIntoView({ inline: 'nearest', block: 'nearest' }));
      const [r, l] = await Promise.all([knopf.boundingBox(), leiste.boundingBox()]);
      assert.ok(r && l, 'Knopf ' + i + ' nicht sichtbar');
      const mitte = r.x + r.width / 2;
      assert.ok(mitte >= l.x && mitte <= l.x + l.width, 'Knopf ' + i + ' ist nach dem Rollen nicht in der Leiste');
      assert.ok(r.height >= 44, 'Ansichtsknopf ' + i + ' nur ' + r.height + ' px hoch');
    }
    assert.equal(await labor.locator('.ta-ansichten button[data-aktion="ansicht"]').count(), 5);
    const werkzeuge = labor.locator('.ta-werkzeuge button:visible');
    const anzahl = await werkzeuge.count();
    assert.ok(anzahl > 0);
    for (let i = 0; i < anzahl; i++) {
      const box = await werkzeuge.nth(i).boundingBox();
      assert.ok(box && box.height >= 44, 'Werkzeugknopf ' + i + ' zu niedrig: ' + box?.height);
    }
    assert.deepEqual(fehler, []);
    await context.close();
  }
  // Kurzes Windows-Fenster (853 × 480 CSS-Pixel bei 150 %).
  {
    const { context, page, labor, fehler } = await oeffne(853, 480, false);
    const planfokus = labor.getByRole('button', { name: 'Planfokus', exact: true });
    await planfokus.click();
    const plan = await groesse(labor, '.ta-bild');
    const sichtbar = Math.min(853 - plan.x, plan.w) * Math.min(480 - Math.max(0, plan.y), plan.h) / (853 * 480);
    console.log(`Planfokus bei 853 × 480: ${(sichtbar * 100).toFixed(1)} % sichtbare Planfläche`);
    assert.ok(sichtbar >= .6, 'Planfläche im kurzen Fenster zu klein: ' + sichtbar);
    await page.keyboard.press('Escape');
    assert.equal(await planfokus.getAttribute('aria-pressed'), 'false');
    assert.deepEqual(fehler, []);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log('elektro-oberflaeche: alle Zusagen gruen');
