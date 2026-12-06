import { werkstattKlick, werkstattProjektwahl } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Gerät austauschen (Etappe 5, Punkt 9): Vorschau mit übernommenen Adern, Umhängen der Adern
// nach dem Austauschen, Abbrechen lässt alles, Rückgängig stellt das alte Teil wieder her.
const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-austauschen.test/';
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
    const tippe = async (ziel: ReturnType<typeof labor.getByRole>) => { if (mobil) await ziel.tap(); else await ziel.click(); };
    const auswahl = labor.locator('[data-feld=aufgabe]');
    const inspektor = labor.locator('.ta-inspektor');
    const dialog = page.getByRole('dialog', { name: 'Gerät austauschen', exact: true });
    const vorschau = dialog.locator('.ta-austausch');
    const pin = (id: string) => inspektor.locator('button[data-aktion="pin"][data-id="' + id + '"]');

    // Eine eigene Übung aus dem Temperaturalarm: S1 ist ein Taster mit den Klemmen 3 und 4, beide angeschlossen.
    await werkstattProjektwahl(labor, auswahl, 'alarm');
    await labor.getByRole('heading', { name: 'Temperaturalarm', exact: true }).waitFor();
    await click('Als eigene Übung kopieren');
    await labor.getByRole('heading', { name: 'Temperaturalarm · Kopie', exact: true }).waitFor();
    await click('Verdrahtung');
    await click('Stromlaufschema');
    await labor.locator('[data-aktion="teil"][data-id="S1"]').first().click();
    if (!(await inspektor.isVisible())) await click('Anschlüsse');
    await tippe(inspektor.getByRole('button', { name: 'Gerät austauschen', exact: true }));
    await dialog.waitFor();
    assert.equal(await pin('S1:4').count(), 1, 'vor dem Austausch hat der Taster die Klemme 4');

    // Wechselschalter: Klemme 3 bleibt am Namen, Klemme 4 kommt nach Reihenfolge auf 1. Nichts bleibt offen.
    await dialog.getByRole('combobox', { name: 'Ersatzgerät', exact: true }).selectOption({ label: 'Wechselschalter' });
    await vorschau.getByText('Wird übernommen: 2 Adern · Neu zuordnen: 0', { exact: true }).waitFor();
    assert.equal(await vorschau.getByText('übernommen', { exact: true }).count(), 2);
    assert.equal(await vorschau.getByText('neu zuordnen', { exact: true }).count(), 0);
    await tippe(dialog.getByRole('button', { name: 'Austauschen', exact: true }));
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await pin('S1:4').count(), 0, 'nach dem Austausch hat der Wechselschalter keine Klemme 4');
    assert.equal(await pin('S1:1').count(), 1, 'die Ader der alten Klemme 4 hängt an der Klemme 1');
    assert.equal(await pin('S1:3').count(), 1, 'die Ader der alten Klemme 3 hängt an der Klemme 3');

    // Rückgängig stellt den Taster mit Klemme 4 wieder her.
    await click('Rückgängig');
    await pin('S1:4').waitFor();

    // Wahlschalter: Abbrechen lässt den Taster unverändert.
    await click('Gerät austauschen');
    await dialog.waitFor();
    await dialog.getByRole('combobox', { name: 'Ersatzgerät', exact: true }).selectOption({ label: 'Wahlschalter' });
    await vorschau.getByText('Wird übernommen: 2 Adern · Neu zuordnen: 0', { exact: true }).waitFor();
    await tippe(dialog.getByRole('button', { name: 'Abbrechen', exact: true }));
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await pin('S1:4').count(), 1, 'Abbrechen lässt den Taster unverändert');
    assert.deepEqual(fehler, []);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log('elektro-austauschen: gruen (1366 und 390 px)');
