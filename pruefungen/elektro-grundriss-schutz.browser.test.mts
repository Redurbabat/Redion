import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Etappe 6, Punkte 19, 20 und 25: Raum auf dem Grundriss, Leitungsweg mit anklickbarer Strecke,
// Fehlerfall im Modus Bedienen (Körperschluss löst den FI aus, Fehler beheben räumt den Fall weg).
const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-grundriss-schutz.test/';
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
    page.setDefaultTimeout(8500);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);

    const labor = page.locator('.ta-labor');
    const click = (name: string) => werkstattKlick(labor, name, mobil);
      const flaeche = labor.locator('.ta-plan').first();
    // Ein Punkt im Plan, Anteil der Ansichtsbox (0 bis 1); der Plan rollt in die Mitte, damit der Punkt sichtbar ist.
    const punkt = async (x: number, y: number) => flaeche.evaluate((svg, [x, y]: [number, number]) => {
      const sichtbar = svg as SVGSVGElement;
      sichtbar.scrollIntoView({ block: 'center', inline: 'center' });
      const vb = sichtbar.viewBox.baseVal;
      const p = new DOMPoint(vb.x + vb.width * x, vb.y + vb.height * y).matrixTransform(sichtbar.getScreenCTM()!);
      return { x: p.x, y: p.y };
    }, [x, y] as [number, number]);
    // Raum und Massstab: zwei Klicks, erster Punkt und zweiter Punkt (kein Ziehen).
    const zweiKlicks = async (von: [number, number], bis: [number, number]) => {
      const a = await punkt(...von);
      const b = await punkt(...bis);
      await page.mouse.click(a.x, a.y);
      await page.mouse.click(b.x, b.y);
    };
    // Punkt 19: ein Raum wird auf dem Grundriss aufgezogen, benannt und bekommt nach dem Massstab eine Fläche.
    await click('Leeres Projekt');
    await click('Grundriss');
    await click('Raum');
    await zweiKlicks([0.4, 0.3], [0.65, 0.55]);
    await page.getByLabel('Name des Raums').fill('Büro');
    await page.getByRole('button', { name: 'Raum übernehmen', exact: true }).click();
    await labor.locator('.ta-raumname', { hasText: 'Büro' }).waitFor();
    await click('Massstab kalibrieren');
    await zweiKlicks([0.4, 0.8], [0.65, 0.8]);
    await page.getByLabel('Tatsächliche Länge in Metern').fill('4');
    await page.getByRole('button', { name: 'Massstab speichern', exact: true }).click();
    await labor.locator('.ta-raumflaeche', { hasText: /m²/ }).first().waitFor();

    // Punkt 20: ein Leitungsweg wird gezeichnet; eine Strecke ist anklickbar und zeigt sich im Inspektor.
    await click('Installationsplan');
    await click('Leitungsweg zeichnen');
    const a = await punkt(0.4, 0.5);
    const b = await punkt(0.65, 0.5);
    await page.mouse.click(a.x, a.y);
    await page.mouse.click(b.x, b.y);
    await click('Leitungsweg fertig');
    const strecke = labor.locator('[data-aktion="strecke-waehlen"]').first();
    // Die Strecke ist eine Schaltfläche in der Tastenreihe: Fokus und Enter, wie jeder andere Griff.
    await strecke.focus();
    await page.keyboard.press('Enter');
    await labor.getByRole('heading', { name: /Leitungsweg/ }).waitFor();
    assert.match(await labor.locator('.ta-inspektor').innerText(), /Strecke 1 von 1/);

    // Punkt 25: Fehlerfall im Modus Bedienen; der Körperschluss löst den FI aus, Fehler beheben räumt den Fall weg.
    await click('Beispiel öffnen');
    await page.locator('select[name="beispiel"]').selectOption('verteilung');
    await page.getByRole('button', { name: 'Beispiel als Projekt öffnen', exact: true }).click();
    await click('Stromlaufschema');
    await labor.getByRole('radio', { name: 'Bedienen', exact: true }).click();
    await click('Fehlerfall');
    // Körperschluss am Verbraucher P1: der Fehlerstrom-Schutz F1 (FI) löst aus.
    const option = page.locator('select[name="fehler"] option', { hasText: 'Isolationsfehler' }).first();
    await page.locator('select[name="fehler"]').selectOption(await option.getAttribute('value') ?? '');
    await page.getByRole('button', { name: 'Fehler setzen', exact: true }).click();
    await labor.getByText(/Fehlerfall: .*Körperschluss/).waitFor();
    // Das Schutzgerät ist ausgelöst: sein Zustand steht im Plan und in den Signalen.
    await labor.locator('.ta-schutz-aus').first().waitFor();
    await click('Fehler beheben');
    assert.equal(await labor.getByText(/Fehlerfall: /).count(), 0);
    assert.deepEqual(fehler, []);
    console.log((mobil ? 'Handy 390 px' : 'Desktop 1366 px') + ': Raum, Massstab, Leitungsweg mit Strecke im Inspektor, Fehlerfall und Fehler beheben geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
