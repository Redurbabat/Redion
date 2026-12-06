import { werkstattKlick, werkstattProjektwahl } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Prüfergebnis mit dem Plan verbinden (Punkt 35) und „Warum läuft … nicht?" (Punkt 23).
// Echte Klicks und Tasten, 1366 px und 390 px, über die Einzeldatei.
const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-pruefergebnis.test/';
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
    const aufgaben = labor.locator('[data-feld=aufgabe]');
    const hervorhebung = labor.locator('.ta-bild .ta-hinweisziel');
    const imBild = async () => {
      const bild = await labor.locator('.ta-bild').boundingBox();
      const ziel = await hervorhebung.first().boundingBox();
      assert.ok(bild && ziel, 'Hervorhebung und Zeichenfläche sichtbar');
      const mitte = ziel.x + ziel.width / 2, mitteY = ziel.y + ziel.height / 2;
      assert.ok(mitte >= bild.x && mitte <= bild.x + bild.width, breite + ' px: Mitte waagrecht im Bild');
      assert.ok(mitteY >= bild.y && mitteY <= bild.y + bild.height, breite + ' px: Mitte senkrecht im Bild');
      assert.ok(mitte >= 0 && mitte <= breite && mitteY >= 0, breite + ' px: Mitte im Fenster');
    };

    // Übung „Temperaturalarm" als eigener Entwurf, ohne Verdrahtung: offene Adern und Klemmen.
    await werkstattProjektwahl(labor, aufgaben, 'alarm');
    await labor.getByRole('heading', { name: 'Temperaturalarm', exact: true }).waitFor();
    await click('Selbst verdrahten');
    assert.ok(await labor.locator('.ta-ader.lose').count() > 0, 'lose Adern nach „Selbst verdrahten"');

    // Punkt 35: ein Klick auf „… ist offen" bringt die Ader in den Bildausschnitt, markiert und fokussiert.
    const offen = labor.getByRole('button', { name: /ist offen/, includeHidden: true }).first();
    if (!(await offen.isVisible())) await labor.locator('summary', { hasText: 'Anschluss-Hinweise' }).click();
    const offenName = (await offen.textContent())!.trim();
    await click(offenName);
    await hervorhebung.first().waitFor();
    assert.ok(await hervorhebung.count() > 0, breite + ' px: Hervorhebung gesetzt');
    await imBild();
    assert.ok(await page.evaluate(() => !!(document.activeElement as HTMLElement | null)?.dataset.id), breite + ' px: Fokus auf der Stelle');
    await page.keyboard.press('Escape');
    assert.equal(await hervorhebung.count(), 0, breite + ' px: Escape hebt die Hervorhebung auf');
    console.log(breite + ' px: Klick auf „' + offenName + '" führt zur Ader, Escape hebt auf.');

    // Punkt 23: Verbraucher ohne Strom, „Warum läuft … nicht?" nennt die Stelle und führt dorthin.
    await click('P2');
    await labor.getByRole('button', { name: /Warum läuft P2 nicht\?/ }).waitFor();
    await click('Warum läuft P2 nicht?');
    const befund = labor.locator('.ta-befund');
    await befund.waitFor();
    const befundText = (await befund.textContent())!;
    assert.match(befundText, /unbelegt|nicht angeschlossen|ist offen|ausgelöst/, breite + ' px: Befund nennt eine Stelle: ' + befundText);
    await click('Zeigen');
    await hervorhebung.first().waitFor();
    await imBild();
    await page.keyboard.press('Escape');
    assert.equal(await hervorhebung.count(), 0, breite + ' px: Escape nach dem Befund');
    console.log(breite + ' px: Befund „' + befundText.trim() + '" führt per Zeigen zur Stelle.');

    // Ausnahme: in der Fehlersuche (Lernkopie) gibt es den Knopf nicht.
    await click('Fehlersuche');
    assert.ok(await labor.getByRole('button', { name: 'P2', exact: true, includeHidden: true }).count() > 0, 'P2 wählbar in der Fehlersuche');
    await click('P2');
    assert.equal(await labor.getByRole('button', { name: /Warum läuft/, includeHidden: true }).count(), 0, breite + ' px: keine Warum-Frage in der Fehlersuche');

    assert.deepEqual(fehler, []);
    await context.close();
    console.log(breite + ' px: Prüfergebnis-Zeigen und „Warum läuft … nicht?" geprüft.');
  }
} finally {
  await browser.close();
}
