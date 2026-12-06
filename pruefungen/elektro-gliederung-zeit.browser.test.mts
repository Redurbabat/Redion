import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Etappe 6, Punkte 17 und 24: Stromlaufschema nach Stromkreisen gliedern (Alles · Hauptstromkreis ·
// Steuerstromkreis), Querverweise von der Spule zum Kontakt, und die Schaltfolge mit Zeitmarker zurückspulen.
// Geprüft am Beispiel „Motor mit Minuterie“ bei 1366 px und 390 px.
const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const executablePath = process.env.REDION_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  for (const breite of [1366, 390]) {
    const mobil = breite < 600;
    const ursprung = `https://elektro-gliederung-${mobil ? 'handy' : 'desktop'}.test/`;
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
    const plan = labor.locator('.ta-plan');
    const klick = (name: string) => werkstattKlick(labor, name, mobil);
    const umschalter = labor.getByRole('radiogroup', { name: 'Stromkreis anzeigen' });
    const kreis = (name: string) => umschalter.getByRole('radio', { name, exact: true });
    const teil = (id: string) => plan.locator(`[data-teil="${id}"]`);

    // Beispiel „Motor mit Minuterie“ öffnen und ins Stromlaufschema wechseln.
    await klick('Beispiel öffnen');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Schaltung').selectOption('motorMinuterie');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await labor.getByRole('heading', { name: 'Motor mit Minuterie und Betriebsanzeige' }).waitFor();
    await klick('Stromlaufschema');
    await umschalter.waitFor();

    // Umschaltung: Alles ist gewählt, und sie wirkt wirklich auf das Bild.
    assert.equal(await kreis('Alles').getAttribute('aria-checked'), 'true');
    assert.equal(await teil('M1').count(), 1, 'Alles zeigt den Motor');
    assert.equal(await teil('Q1').count(), 1, 'Alles zeigt die Schützspule');

    // Steuerstromkreis: der Motor ist ausgeblendet, die Spule und der Taster bleiben.
    await kreis('Steuerstromkreis').click();
    assert.equal(await kreis('Steuerstromkreis').getAttribute('aria-checked'), 'true');
    assert.equal(await teil('M1').count(), 0, 'Steuerstromkreis blendet M1 aus');
    assert.equal(await teil('Q1').count(), 1, 'Steuerstromkreis zeigt die Spule Q1');
    assert.equal(await teil('S1').count(), 1, 'Steuerstromkreis zeigt den Taster S1');
    const knopf = await kreis('Hauptstromkreis').boundingBox();
    if (mobil) assert.ok(knopf && knopf.height >= 43.5, 'Am Telefon misst die Umschaltung 44 px');

    // Hauptstromkreis: der Motor kommt zurück, die Spule geht.
    await kreis('Hauptstromkreis').click();
    assert.equal(await teil('M1').count(), 1, 'Hauptstromkreis zeigt M1');
    assert.equal(await teil('Q1').count(), 0, 'Hauptstromkreis blendet die Spule aus');
    // Pfeil nach rechts wechselt die Gruppe und lässt den Fokus folgen.
    await kreis('Hauptstromkreis').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await kreis('Steuerstromkreis').getAttribute('aria-checked'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Steuerstromkreis');
    await kreis('Alles').click();

    // Kontaktspiegel: die Spule nennt ihre Kontakte, und der Kontakt holt die Stelle ins Bild.
    const spiegel = labor.getByRole('region', { name: 'Kontaktspiegel der Spulen', exact: true });
    await spiegel.scrollIntoViewIfNeeded();
    const kontakt = spiegel.getByRole('button', { name: /Hilfsschliesser Q1/ }).first();
    await kontakt.waitFor();
    await kontakt.click();
    const fokus = await page.evaluate(() => document.activeElement?.getAttribute('data-id') ?? '');
    assert.match(fokus, /^Q1k\d(:\d+)?$/, 'der Kontakt hat die Stelle im Schaltplan genommen');
    await spiegel.getByRole('button', { name: /Zur Spule Q1/ }).first().click();
    assert.match(await page.evaluate(() => document.activeElement?.getAttribute('data-id') ?? ''), /^Q1s?(:A[12])?$/, 'zurück zur Spule');

    // Simulation: Schaltfolge öffnen, Taster S1 halten und wieder loslassen; die Folge zeigt den Verlauf.
    await klick('Schaltfolge');
    const folge = labor.getByRole('region', { name: 'Schaltfolge', exact: true });
    await folge.scrollIntoViewIfNeeded();
    const regler = folge.getByRole('slider', { name: 'Zeitmarker', exact: true });
    await regler.waitFor();
    assert.match(await regler.getAttribute('aria-valuetext') ?? '', /^t = \d+,\d s$/, 'der Regler nennt seine Zeit');
    const zustand = folge.locator('.ta-zeitstand');
    await labor.getByRole('radio', { name: 'Bedienen', exact: true }).click();
    const taster = plan.locator('[data-aktion="bedienen"][data-id="S1"]').first();
    await taster.scrollIntoViewIfNeeded();
    const feld = await taster.boundingBox();
    assert.ok(feld, 'der Taster steht im Bild');
    await page.mouse.move(feld.x + feld.width / 2, feld.y + feld.height / 2);
    await page.mouse.down();
    await folge.locator('.ta-zeitstand', { hasText: 'S1: gedrückt' }).waitFor();
    await page.mouse.up();
    await labor.locator('.ta-ereignisse').getByText(/Spule angezogen/).first().waitFor();
    assert.match(await zustand.innerText(), /K1: angezogen/, 'nach dem Drücken zieht das Relais an');

    // Regler auf den Anfang: der Taster ist losgelassen, das Relais ist abgefallen.
    await regler.focus();
    await page.keyboard.press('Home');
    assert.match(await zustand.innerText(), /K1: abgefallen/, 'am Anfang ist das Relais abgefallen');
    assert.match(await zustand.innerText(), /S1: losgelassen/, 'am Anfang ist der Taster losgelassen');

    // Umschalt mit Pfeil springt zum nächsten Ereignis; dessen Zeit steht in der Liste.
    await page.keyboard.press('Shift+ArrowRight');
    assert.match(await regler.getAttribute('aria-valuetext') ?? '', /^t = \d+,\d s$/);
    assert.match(await zustand.innerText(), /K1 zog bei \d+,\d s an/, 'die letzte Änderung nennt die Zeit');
    assert.match(await folge.locator('.ta-ereignisse').innerText(), /\d+,\d s/, 'die Ereignisliste trägt Zeiten');

    // Vergleichen merkt den Zeitpunkt A; am Ende liegt der Unterschied offen.
    await folge.getByRole('button', { name: 'Zeitpunkt A merken', exact: true }).click();
    await regler.focus();
    await page.keyboard.press('End');
    assert.match(await zustand.innerText(), /S1: gedrückt → losgelassen/, 'der Vergleich nennt den Unterschied zu A');

    assert.deepEqual(fehler, [], 'keine Seitenfehler');
    await context.close();
    console.log((mobil ? 'Handy' : 'Desktop') + ': Stromkreis, Kontaktspiegel und Zeitmarker geprüft.');
  }
} finally {
  await browser.close();
}
