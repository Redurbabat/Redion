import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-geraetewerte.test/';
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
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);

    const labor = page.locator('.ta-labor');
    const taste = (name: string) => labor.getByRole('button', { name, exact: true });
    const klick = (name: string) => werkstattKlick(labor, name, mobil);
    const plan = labor.locator('.ta-plan');
    const palette = labor.getByRole('complementary', { name: 'Bauteilpalette' });
    const suche = palette.getByRole('searchbox', { name: 'Bauteile suchen' });
    const punkt = async (x: number, y: number) => plan.evaluate((svg, [x, y]) => {
      svg.scrollIntoView({ block: 'center', inline: 'start' });
      const p = new DOMPoint(x, y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
      return { x: p.x, y: p.y };
    }, [x, y]);
    const symbol = (id: string) => plan.locator('.ta-symbol[data-id="' + id + '"]');

    // Ein Bauteil über die Palettensuche finden und auf den Plan setzen.
    const setze = async (name: string, x: number, y: number, id: string) => {
      await suche.fill(name);
      await taste(name).waitFor();
      if (mobil) {
        await klick(name);
        const p = await punkt(x, y);
        await page.touchscreen.tap(p.x, p.y);
      } else {
        await taste(name).dragTo(plan, { targetPosition: { x, y } });
      }
      await symbol(id).waitFor();
    };

    await klick('Leeres Projekt');
    await klick('Bauteilpalette');
    await setze('Wechselspannungsquelle', 100, 130, 'G1');

    // Motorschutz und Wahlschalter über ihren Namen, Endschalter über das Suchwort.
    await setze('Motorschutzschalter', 250, 130, 'Q1');
    await suche.fill('Positionsschalter');
    await taste('Endschalter (Positionsschalter)').waitFor();
    await suche.fill('Endschalter');
    await taste('Endschalter (Positionsschalter)').waitFor();
    await setze('Endschalter (Positionsschalter)', 400, 130, 'B1');
    await setze('Wahlschalter', 100, 260, 'S1');
    await setze('Lampe', 250, 330, 'P1');

    // Teildialog der Lampe: Leistung in Watt mit Hinweis.
    await klick('Bauteilpalette schliessen');
    await symbol('P1').locator('.ta-symboltreffer').click();
    await klick('Bauteil bearbeiten');
    const dialog = page.getByRole('dialog', { name: 'P1 bearbeiten' });
    await dialog.getByLabel('Leistung in Watt').waitFor();
    assert.ok((await dialog.locator('.ta-hinweis').allTextContents()).some(text => text.includes('R = Un² / P')));
    await dialog.getByLabel('Leistung in Watt').fill('100');
    await dialog.getByRole('button', { name: 'Bauteil speichern', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });

    // Der Inspektor zeigt die Werte mit Einheit.
    await symbol('P1').locator('.ta-symboltreffer').click();
    const werte = labor.locator('.ta-inspektor .ta-geraetewerte');
    await werte.waitFor();
    assert.match(await werte.innerText(), /Un 24 V · P 100 W/);

    // Der Motorschutzschalter zeigt seine Auslöseschwelle und die Verzögerung.
    await symbol('Q1').locator('.ta-symboltreffer').click();
    await klick('Bauteil bearbeiten');
    const motorschutz = page.getByRole('dialog', { name: 'Q1 bearbeiten' });
    await motorschutz.getByLabel('Auslöseschwelle in Ampere').waitFor();
    await motorschutz.getByLabel('Verzögerung in Sekunden').waitFor();
    assert.equal(await motorschutz.getByLabel('Leistung in Watt').count(), 0);
    await motorschutz.getByRole('button', { name: 'Abbrechen' }).click();
    await motorschutz.waitFor({ state: 'detached' });

    // Wahlschalter mit drei Stellungen in der Geräteansicht: dreimal bedienen läuft 0 → 1 → 2 → 0,
    // und Titel sowie zugänglicher Name nennen die Stellung.
    await klick('Geräteansicht');
    if (mobil) await klick('Plan einpassen');
    const wahl = plan.locator('.ta-frontbedienung[data-id="S1"]');
    await wahl.scrollIntoViewIfNeeded();
    const stellung = () => wahl.getAttribute('data-stellung');
    assert.equal(await stellung(), '0', 'Wahlschalter beginnt in Stellung 0');
    const folge: string[] = [];
    for (let i = 0; i < 3; i++) {
      const vorher = await stellung();
      if (mobil) await wahl.tap();
      else await wahl.click();
      await page.waitForFunction(alt => document.querySelector('.ta-frontbedienung[data-id="S1"]')?.getAttribute('data-stellung') !== alt, vorher);
      const jetzt = await stellung() ?? '';
      folge.push(jetzt);
      assert.match(await wahl.locator('title').textContent() ?? '', new RegExp('S1 · Stellung ' + jetzt + '$'));
      assert.match(await wahl.getAttribute('aria-label') ?? '', new RegExp('Wahlschalter bedienen, Stellung ' + jetzt + '$'));
    }
    assert.deepEqual(folge, ['1', '2', '0'], 'Wahlschalter läuft 0 → 1 → 2 → 0');

    assert.deepEqual(fehler, []);
    console.log((mobil ? 'Handy 390 px' : 'Desktop 1366 px') + ': Palettensuche, Motorschutz, Endschalter, Wahlschalter, Leistung in Watt, Inspektor-Werte und Wahlschalter in der Geräteansicht (0 → 1 → 2 → 0) geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
