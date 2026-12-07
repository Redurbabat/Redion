import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

/* ============================================================================
 * elektro-messen-einmal — «Messen» steht in der Werkzeugzeile nur EINMAL (Etappe 10).
 *
 * Vorher standen in der Tätigkeitsreihe der Schalter «Messen» (role=radio) und daneben
 * ein Modusknopf «Messen» mit dem aria-label «Spannung messen». Der Modusknopf heisst jetzt
 * «Spannung» (aria-label bleibt, Tests benutzen ihn weiter). Geprüft wird mit echten Klicks
 * bei 1366 px (Maus) und 390 px (Touch): genau ein sichtbarer Eintrag mit dem Text «Messen»,
 * der Schalter schaltet die Messwerkzeuge ein, der Knopf «Spannung messen» tut dasselbe,
 * und Zeichnen schaltet sie wieder aus.
 * ==========================================================================*/

const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-messen-einmal.test/';
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});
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

    const labor = page.locator('.ta-labor');
    const taste = (name: string) => labor.getByRole('button', { name, exact: true });
    const tatigkeit = (name: string) => labor.getByRole('radio', { name, exact: true });
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const tippe = (ziel: ReturnType<typeof taste>) => mobil ? ziel.tap() : ziel.click();
    const messgeraet = labor.locator('.ta-messgeraet');
    const dialog = page.getByRole('dialog');

    // Ein Beispiel als Projekt öffnen (wie elektro-taetigkeit).
    await click('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('verteilung');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await taste('Bauteil hinzufügen').waitFor();

    // (1) Genau ein sichtbarer Eintrag mit dem Namen «Messen» in der Werkzeugzeile.
    const messenEintraege = async () => {
      const eintraege = labor.locator('.ta-werkzeuge button, .ta-werkzeuge [role="radio"]');
      const namen: string[] = [];
      for (const e of await eintraege.all()) {
        if (!(await e.isVisible())) continue;
        const text = ((await e.textContent()) ?? '').trim().replace(/\s+/g, ' ');
        if (text === 'Messen') namen.push(text);
      }
      return namen.length;
    };
    assert.equal(await messenEintraege(), 1, 'In der Werkzeugzeile steht «Messen» nicht genau einmal');
    assert.equal(await taste('Spannung messen').isVisible(), false, 'Das Messwerkzeug erscheint schon beim Zeichnen');

    // (2) Der Schalter «Messen» schaltet die Messwerkzeuge ein, Zeichnen schaltet sie aus.
    await tippe(tatigkeit('Messen'));
    assert.equal(await tatigkeit('Messen').getAttribute('aria-checked'), 'true');
    assert.ok(await messgeraet.isVisible(), 'Der Schalter «Messen» zeigt keine Messwerkzeuge');
    assert.ok(await taste('Rote Messspitze setzen').isVisible());
    assert.ok(await taste('Durchgang prüfen').isVisible());
    await tippe(tatigkeit('Zeichnen'));
    assert.equal(await messgeraet.isVisible(), false, 'Zeichnen lässt die Messwerkzeuge stehen');

    // (3) Der Knopf «Spannung messen» schaltet denselben Modus, ohne dass «Messen» doppelt steht.
    await click('Spannung messen');
    assert.ok(await messgeraet.isVisible(), 'Der Knopf «Spannung messen» zeigt keine Messwerkzeuge');
    assert.equal(await messenEintraege(), 1, 'Nach dem Knopf «Spannung messen» steht «Messen» nicht mehr genau einmal');
    await tippe(tatigkeit('Zeichnen'));

    assert.deepEqual(fehler, []);
    await context.close();
    console.log((mobil ? 'Touch 390' : 'Maus 1366') + ': «Messen» steht einmal; Schalter und «Spannung» schalten die Messwerkzeuge.');
  }
} finally {
  await browser.close();
}
