import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-zeichenflaeche.test/';
const screenshots = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const mobil of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: mobil ? 390 : 1440, height: mobil ? 950 : 1150 },
      deviceScaleFactor: mobil ? 2 : 1, isMobile: mobil, hasTouch: mobil, serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const request = route.request();
      return request.isNavigationRequest() && request.url() === url
        ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(url + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    const labor = page.locator('.ta-labor');
    const taste = (name: string) => labor.getByRole('button', { name, exact: true });
    const klick = (name: string) => werkstattKlick(labor, name, mobil);
    const plan = labor.locator('.ta-plan');
    const palette = labor.getByRole('complementary', { name: 'Bauteilpalette' });
    const suche = palette.getByRole('searchbox', { name: 'Bauteile suchen' });
    const dialog = page.getByRole('dialog');
    const punkt = async (x: number, y: number) => plan.evaluate((svg, [x, y]) => {
      svg.scrollIntoView({ block: 'center', inline: 'start' });
      const p = new DOMPoint(x, y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
      return { x: p.x, y: p.y };
    }, [x, y]);
    const g1 = plan.locator('.ta-symbol[data-id="G1"]');

    await klick('Leeres Projekt');
    await klick('Bauteilpalette');
    await suche.fill('Minuterie');
    await taste('Treppenhausautomat').focus();
    const vorschau = labor.getByRole('region', { name: 'Vorschau Treppenhausautomat', exact: true });
    await vorschau.getByText('A1, A2', { exact: true }).waitFor();
    assert.equal(await vorschau.locator('svg').count(), 1);
    await suche.fill('Wechselspannungsquelle');
    if (mobil) {
      await klick('Wechselspannungsquelle');
      const p = await punkt(110, 110);
      await page.touchscreen.tap(p.x, p.y);
    } else {
      const quelle = taste('Wechselspannungsquelle');
      await quelle.dragTo(plan, { targetPosition: { x: 100, y: 130 } });
    }
    await g1.waitFor();

    await suche.fill('Lampe');
    await klick('Lampe');
    const lampenOrt = await punkt(250, 310);
    if (mobil) await page.touchscreen.tap(lampenOrt.x, lampenOrt.y);
    else await page.mouse.click(lampenOrt.x, lampenOrt.y);
    const lampe = plan.locator('.ta-symbol[data-id="P1"]');
    await lampe.waitFor();

    await klick('Bauteilpalette schliessen');
    if (mobil) {
      await klick('P1');
      await klick('Kennzeichen ändern');
    } else {
      const symbol = lampe.locator('.ta-symboltreffer');
      await symbol.dblclick();
    }
    await dialog.getByLabel('Betriebsmittelkennzeichen').fill('H1');
    await dialog.getByRole('button', { name: 'Kennzeichen speichern' }).click();
    await lampe.getByText('H1', { exact: true }).waitFor();
    if (!mobil) {
      const vorher = await lampe.getAttribute('transform');
      await lampe.press('ArrowRight');
      const verschoben = await lampe.getAttribute('transform');
      assert.notEqual(verschoben, vorher);
      assert.equal(await lampe.evaluate(el => document.activeElement === el), true);
      const rueck = labor.getByRole('button', { name: 'Rückgängig', exact: true, includeHidden: true });
      assert.equal(await rueck.getAttribute('aria-description'), 'Rückgängig: Bauteil verschieben');
      await klick('Rückgängig');
      assert.equal(await lampe.getAttribute('transform'), vorher);
      await labor.locator('.ta-meldung').getByText('Rückgängig: Bauteil verschieben', { exact: true }).waitFor();
      await klick('Wiederholen');
      assert.equal(await lampe.getAttribute('transform'), verschoben);
    }

    const pin = (id: string) => plan.locator('.ta-pin[data-id="' + id + '"]');
    await pin('G1:L').press('Enter');
    assert.ok(await pin('P1:X1').evaluate(el => el.classList.contains('ta-anschlussziel')));
    if (!mobil) {
      const ecke = await punkt(350, 220);
      await page.mouse.move(ecke.x, ecke.y);
      await plan.locator('.ta-drahtvorschau path').waitFor();
      await page.mouse.click(ecke.x, ecke.y);
      await page.keyboard.press('Escape');
      assert.equal(await plan.locator('.ta-ader').count(), 0);
      assert.equal(await plan.locator('.ta-drahtvorschau path').count(), 0);
      await pin('G1:L').press('Enter');
      await pin('P1:X1').hover();
      await plan.locator('.ta-drahtvorschau text').getByText('H1:X1').waitFor();
      const wegpunkt = await punkt(350, 220);
      await page.mouse.click(wegpunkt.x, wegpunkt.y);
    }
    await pin('P1:X1').press('Enter');
    await pin('G1:N').press('Enter');
    await pin('P1:X2').press('Enter');
    assert.equal(await plan.locator('.ta-ader.aktiv').count(), 2);
    assert.equal(await labor.getByRole('button', { name: 'Rückgängig', exact: true, includeHidden: true })
      .getAttribute('aria-description'), 'Rückgängig: Ader zeichnen');
    if (!mobil) {
      await plan.locator('.ta-ader[data-id="a1"]').press('Enter');
      const knick = plan.getByRole('button', { name: 'Knickpunkt 1', exact: true });
      const vorher = await knick.getAttribute('transform');
      await knick.press('ArrowDown');
      assert.notEqual(await knick.getAttribute('transform'), vorher);
      await klick('Rückgängig');
      await plan.locator('.ta-ader[data-id="a1"]').press('Enter');
      assert.equal(await knick.getAttribute('transform'), vorher);
      assert.equal(await plan.locator('.ta-ader.aktiv').count(), 2);
    }
    await klick('Geräteansicht');
    await plan.locator('.ta-gehaeuse[data-id="H1"]').waitFor();
    await klick('Grundriss');
    await plan.locator('.ta-ort[data-id="H1"]').waitFor();
    await klick('Stromlaufschema');
    await lampe.press('Enter');
    await klick('Anschlüsse');
    await klick('Bauteil ersetzen');
    await dialog.getByLabel('Ersatzbauteil').selectOption('widerstand');
    await dialog.getByLabel('H1:X1').selectOption('1');
    await dialog.getByLabel('H1:X2').selectOption('1');
    await dialog.getByRole('button', { name: 'Bauteil und Adern übernehmen' }).click();
    await dialog.getByText('Ordne jedem Anschluss eine eigene Klemme zu.', { exact: true }).waitFor();
    await dialog.getByLabel('H1:X2').selectOption('2');
    if (screenshots) await dialog.screenshot({ path: join(screenshots, 'Redion-Bauteiltausch-' + (mobil ? 'Handy' : 'Desktop') + '.png') });
    await dialog.getByRole('button', { name: 'Bauteil und Adern übernehmen' }).click();
    await plan.locator('.ta-pin[data-id="P1:1"]').waitFor();
    assert.equal(await plan.locator('.ta-pin[data-id="P1:X1"]').count(), 0);
    assert.equal(await plan.locator('.ta-ader.aktiv').count(), 2);
    await klick('Zum Plan');
    await klick('Rückgängig');
    await plan.locator('.ta-pin[data-id="P1:X1"]').waitFor();
    assert.equal(await plan.locator('.ta-ader.aktiv').count(), 2);
    if (screenshots && !mobil) {
      await klick('Bauteilpalette');
      await suche.fill('Lampe');
      await page.evaluate(() => document.getElementById('scroll')?.scrollTo(0, 0));
      await page.screenshot({ path: join(screenshots, 'Redion-Bauteilpalette-Desktop.png'), animations: 'disabled' });
    }
    // Eigener Schnellzeichen-Ablauf: keine Seitenleisten nötig, feste Klemmenposition.
    await klick('Leeres Projekt');
    await klick('Schnell zeichnen');
    await labor.locator('.ta-schnellwahl').waitFor();
    const schnell = labor.getByRole('searchbox', { name: 'Schnell Bauteile suchen' });
    await schnell.fill('Wechselspannungsquelle');
    await klick('Schnell platzieren: Wechselspannungsquelle');
    const q = await punkt(110, 110);
    if (mobil) await page.touchscreen.tap(q.x, q.y);
    else await page.mouse.click(q.x, q.y);
    await plan.locator('.ta-symbol[data-id="G1"]').waitFor();
    await schnell.fill('Lampe');
    await klick('Schnell platzieren: Lampe');
    const p2 = await punkt(340, 310);
    if (mobil) await page.touchscreen.tap(p2.x, p2.y);
    else await page.mouse.click(p2.x, p2.y);
    await plan.locator('.ta-symbol[data-id="P1"]').waitFor();
    const zielPin = pin('P1:X1');
    const mitte = (element: typeof plan) => element.evaluate(el => {
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    // Tastaturaktivierung verhindert automatisches Scrollen des Testwerkzeugs.
    await pin('G1:L').focus();
    const vorher = await mitte(zielPin);
    await pin('G1:L').press('Enter');
    const nachher = await mitte(zielPin);
    assert.ok(Math.hypot(vorher.x - nachher.x, vorher.y - nachher.y) <= 1,
      'Die Zielklemme springt beim Beginn der Ader: ' + JSON.stringify({ vorher, nachher }));
    await zielPin.press('Enter');
    await pin('G1:N').press('Enter');
    await pin('P1:X2').press('Enter');
    assert.equal(await plan.locator('.ta-ader.aktiv').count(), 2);
    await klick('Rückgängig');
    assert.equal(await plan.locator('.ta-ader').count(), 1);
    await klick('Wiederholen');
    assert.equal(await plan.locator('.ta-ader.aktiv').count(), 2);
    if (!mobil) {
      await labor.locator('.ta-haupt').focus();
      await page.keyboard.press('b');
      assert.equal(await schnell.evaluate(el => document.activeElement === el), true);
      await schnell.fill('Widerstand');
      await schnell.press('Enter');
      await plan.locator('.ta-symbol[data-id="R1"]').waitFor();
      await schnell.press('Escape');
      await page.keyboard.press('p');
      await labor.getByRole('button', { name: 'Versorgung einschalten', exact: true }).waitFor();
      await page.keyboard.press('p');
      await plan.locator('.ta-ader.aktiv').first().waitFor();
    }
    if (screenshots) await page.screenshot({ path: join(screenshots, 'Redion-Schnellzeichnen-' + (mobil ? 'Handy' : 'Desktop') + '.png'), animations: 'disabled' });
    assert.deepEqual(fehler, []);
    console.log((mobil ? 'Handy' : 'Desktop') + ': Palette, Klemmenvorschau, Verdrahtung und Kennzeichen in mehreren Ansichten geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
