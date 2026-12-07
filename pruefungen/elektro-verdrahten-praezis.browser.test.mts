import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-verdrahten-praezis.test/';
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

// Prüft, dass jeder Abschnitt eines Pfades waagrecht oder senkrecht ist.
const rechtwinklig = (d: string) => {
  const punkte = [...d.matchAll(/[ML]\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
  assert.ok(punkte.length >= 2, 'Pfad hat keine Strecke: ' + d);
  for (let i = 1; i < punkte.length; i++) {
    const [a, b] = [punkte[i - 1]!, punkte[i]!];
    assert.ok(a[0] === b[0] || a[1] === b[1], 'Schräger Abschnitt in ' + d + ' bei ' + i);
  }
  return punkte;
};

try {
  for (const handy of [false, true]) {
    const context = await browser.newContext({
      viewport: handy ? { width: 390, height: 950 } : { width: 1366, height: 900 },
      deviceScaleFactor: handy ? 2 : 1, isMobile: handy, hasTouch: handy, serviceWorkers: 'block'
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
    const klick = (name: string) => werkstattKlick(labor, name, handy);
    const plan = labor.locator('.ta-plan');
    const palette = labor.getByRole('complementary', { name: 'Bauteilpalette' });
    const suche = palette.getByRole('searchbox', { name: 'Bauteile suchen' });
    const leiste = labor.getByRole('toolbar', { name: 'Neue Ader' });
    const dialog = page.getByRole('dialog');
    const pin = (id: string) => plan.locator('.ta-pin[data-id="' + id + '"]');
    // Bildschirmpunkt eines Plan-Punktes (in Planeinheiten), nach dem Scrollen.
    const punkt = async (x: number, y: number) => plan.evaluate((svg, [x, y]) => {
      svg.scrollIntoView({ block: 'center', inline: 'start' });
      const p = new DOMPoint(x, y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
      return { x: p.x, y: p.y };
    }, [x, y]);
    // Bildschirmpunkt in der Mitte eines gezeichneten Pfades, damit ein echter Klick ihn trifft.
    const mitte = (weg: ReturnType<typeof plan.locator>) => weg.evaluate((el: Element) => {
      const pfad = el as SVGPathElement;
      pfad.scrollIntoView({ block: 'center', inline: 'center' });
      const p = pfad.getPointAtLength(pfad.getTotalLength() / 2);
      const q = new DOMPoint(p.x, p.y).matrixTransform(pfad.getScreenCTM()!);
      return { x: q.x, y: q.y };
    });
    const adern = () => plan.locator('.ta-ader');
    const aderLinie = (n: number) => adern().nth(n).locator('path.ta-aderlinie');

    await klick('Leeres Projekt');
    await klick('Bauteilpalette');
    await suche.fill('Wechselspannungsquelle');
    if (handy) {
      await klick('Wechselspannungsquelle');
      const p = await punkt(110, 110);
      await page.touchscreen.tap(p.x, p.y);
    } else {
      await labor.getByRole('button', { name: 'Wechselspannungsquelle', exact: true })
        .dragTo(plan, { targetPosition: { x: 100, y: 130 } });
    }
    await plan.locator('.ta-symbol[data-id="G1"]').waitFor();
    await suche.fill('Lampe');
    await klick('Lampe');
    const lampe = await punkt(250, 310);
    if (handy) await page.touchscreen.tap(lampe.x, lampe.y);
    else await page.mouse.click(lampe.x, lampe.y);
    await plan.locator('.ta-symbol[data-id="P1"]').waitFor();
    await klick('Bauteilpalette schliessen');

    if (handy) {
      // Am Telefon zeigt sich nur die Leiste „Neue Ader“, 44 px hoch.
      await pin('G1:L').press('Enter');
      await leiste.waitFor();
      assert.ok(await leiste.isVisible());
      const hoehe = (await leiste.boundingBox())!.height;
      assert.ok(Math.abs(hoehe - 44) <= 1, 'Leiste Neue Ader ist ' + hoehe + ' px hoch');
      await page.keyboard.press('Escape');
      await leiste.waitFor({ state: 'hidden' });
    } else {
      // 1. Ader mit einer Ecke: der Pfad muss ganz rechtwinklig sein.
      await pin('G1:L').press('Enter');
      const ecke = await punkt(350, 220);
      await page.mouse.move(ecke.x, ecke.y);
      await plan.locator('.ta-drahtvorschau path').waitFor();
      await page.mouse.click(ecke.x, ecke.y);
      await pin('P1:X1').press('Enter');
      assert.equal(await adern().count(), 1);
      const erste = rechtwinklig(await aderLinie(0).getAttribute('d') ?? '');
      assert.ok(erste.length >= 3, 'Ader hat keine Ecke: ' + JSON.stringify(erste));

      // Leiste „Neue Ader“: Farbe Blau und Kennzeichen N für die Ader, die gerade entsteht.
      await pin('G1:N').press('Enter');
      await leiste.waitFor();
      assert.match(await leiste.innerText(), /Ader \d+/);
      await leiste.getByLabel('Aderfarbe').selectOption('Blau');
      await leiste.getByLabel('Kennzeichen').selectOption('N');
      await pin('P1:X2').press('Enter');
      await leiste.waitFor({ state: 'hidden' });
      assert.equal(await adern().count(), 2);
      const zweite = await adern().nth(1).getAttribute('aria-label') ?? '';
      assert.match(zweite, /· N · /);
      assert.match(zweite, /· Blau/);
      // Die Vorgabe bleibt für die nächste Ader.
      await pin('G1:N').press('Enter');
      await leiste.waitFor();
      assert.equal(await leiste.getByLabel('Aderfarbe').inputValue(), 'Blau');
      await page.keyboard.press('Escape');
      await leiste.waitFor({ state: 'hidden' });

      // Mehrfachauswahl: zwei Adern per Strg-Klick, gemeinsam umfärben, EIN Rückgängig.
      for (const n of [0, 1]) {
        const m = await mitte(aderLinie(n));
        await page.keyboard.down('Control');
        await page.mouse.click(m.x, m.y);
        await page.keyboard.up('Control');
      }
      const gruppe = labor.getByRole('group', { name: 'Ausgewählte Adern' });
      await gruppe.getByText('2 Adern ausgewählt').waitFor();
      await gruppe.getByRole('button', { name: 'Farbe …', exact: true }).click();
      await dialog.getByRole('radio', { name: 'Rot' }).check();
      await dialog.getByRole('button', { name: 'Farbe übernehmen' }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.match(await adern().nth(0).getAttribute('aria-label') ?? '', /· Rot/);
      assert.match(await adern().nth(1).getAttribute('aria-label') ?? '', /· Rot/);
      await klick('Rückgängig');
      assert.doesNotMatch(await adern().nth(0).getAttribute('aria-label') ?? '', /· Rot/);
      assert.match(await adern().nth(1).getAttribute('aria-label') ?? '', /· Blau/);
      assert.doesNotMatch(await adern().nth(1).getAttribute('aria-label') ?? '', /· Rot/);
      // Die Auswahl bleibt bis Escape.
      await page.keyboard.press('Escape');
      await gruppe.waitFor({ state: 'hidden' });

      // Knickpunkt ziehen: der Punkt rastet auf das Raster ein, der Pfad bleibt rechtwinklig.
      const m3 = await mitte(aderLinie(0));
      await page.mouse.click(m3.x, m3.y);
      const knick = plan.locator('.ta-knick').first();
      await knick.waitFor();
      const vorher = await knick.getAttribute('transform');
      const box = (await knick.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 2, { steps: 6 });
      await page.mouse.up();
      const nachher = await plan.locator('.ta-knick').first().getAttribute('transform');
      assert.notEqual(nachher, vorher);
      const [, kx, ky] = nachher!.match(/translate\((-?[\d.]+) (-?[\d.]+)\)/)!.map(Number);
      assert.equal(kx! % 10, 0, 'Knick x liegt nicht auf dem Raster: ' + kx);
      assert.equal(ky! % 10, 0, 'Knick y liegt nicht auf dem Raster: ' + ky);
      rechtwinklig(await aderLinie(0).getAttribute('d') ?? '');
      // Ein Verschieben ist EIN Rückgängig-Schritt.
      await klick('Rückgängig');
      // Rückgängig nimmt die Auswahl weg; die Ader wird wieder gewählt, um den Knick zu sehen.
      const m4 = await mitte(aderLinie(0));
      await page.mouse.click(m4.x, m4.y);
      assert.equal(await plan.locator('.ta-knick').first().getAttribute('transform'), vorher);
    }

    assert.deepEqual(fehler, [], 'Fehler auf der Seite: ' + fehler.join('; '));
    console.log((handy ? 'Handy' : 'Desktop') + ': Vorschau, Leiste Neue Ader, Mehrfachauswahl und Knickpunkt geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
