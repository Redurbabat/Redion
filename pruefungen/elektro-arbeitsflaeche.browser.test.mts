import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-arbeitsflaeche.test/';
const ordner = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});
try {
  for (const handy of [false, true]) {
    const breite = handy ? 390 : 1440;
    const hoehe = handy ? 900 : 1024;
    const kontext = await browser.newContext({
      viewport: { width: breite, height: hoehe }, deviceScaleFactor: handy ? 2 : 1,
      isMobile: handy, hasTouch: handy, serviceWorkers: 'block'
    });
    await kontext.route('**/*', route => {
      const req = route.request();
      return req.isNavigationRequest() && req.url() === ursprung ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const seite = await kontext.newPage();
    seite.setDefaultTimeout(12000);
    const fehler: string[] = [];
    seite.on('pageerror', e => fehler.push(e.message));
    await seite.goto(ursprung + '#elektro-werkstatt');
    await seite.getByRole('button', { name: /Loslegen/ }).click();
    const labor = seite.locator('.ta-labor');
    const projekt = labor.locator('.ta-projektmenue summary');
    const werkzeuge = labor.locator('.ta-werkzeugmenue summary');
    const simulation = labor.locator('.ta-simmenue summary');
    const taste = (name: string) => labor.getByRole('button', { name, exact: true });
    const plan = labor.locator('.ta-bild svg.ta-plan');

    await projekt.click();
    await taste('Beispiel öffnen').click();
    const dialog = seite.getByRole('dialog');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await labor.getByRole('heading', { name: 'Drehstrommotor in Stern', exact: true }).waitFor();
    await plan.locator('.ta-ader.aktiv').first().waitFor();
    assert.equal(await labor.locator('details[data-werkstattmenue][open]').count(), 0);
    assert.equal(await labor.getByRole('combobox', { name: 'Aufgabe', exact: true }).isVisible(), false);
    assert.equal(await taste('Lautstärken').isVisible(), false);
    assert.equal(await taste('Zweite Ansicht').isVisible(), false);
    assert.ok(await taste('Bauteil hinzufügen').isVisible());
    assert.ok(await labor.getByRole('radio', { name: 'Zeichnen', exact: true }).isVisible());
    assert.ok(await labor.getByRole('radio', { name: 'Messen', exact: true }).isVisible());
    const kompakt = labor.locator('.ta-bild');
    const y = await kompakt.evaluate(el => el.getBoundingClientRect().top);
    // Absichtlich grösser als früher (Paket B): am Rechner braucht die Tätigkeitszeile eine
    // zweite Zeile (320 → 380); am Telefon bricht die Kopfzeile wegen des Stromstatus um
    // (am Telefon 438 px gemessen; unter 410 nur mit einer einzeiligen, seitlich rollenden Kopfzeile
    // oder ohne Inhalte, beides nicht gewollt. Abstände allein bringen 438 → 422.)
    assert.ok(y < (handy ? 440 : 380), 'Schaltung beginnt zu weit unten: ' + y);
    assert.ok((await kompakt.boundingBox())!.width >= (handy ? 298 : 1030));
    assert.ok(await labor.locator('.ta-inspektor').evaluate(el =>
      el.getBoundingClientRect().top > el.closest('.ta-arbeit')!.querySelector('.ta-bild')!.getBoundingClientRect().bottom));

    await simulation.click();
    await taste('Lautstärken').waitFor();
    assert.equal(await labor.locator('details[data-werkstattmenue][open]').count(), 1);
    assert.equal(await kompakt.evaluate(el => el.getBoundingClientRect().top), y);
    await projekt.click();
    await labor.getByRole('combobox', { name: 'Aufgabe', exact: true }).waitFor();
    assert.equal(await taste('Lautstärken').isVisible(), false);
    await seite.keyboard.press('Escape');
    assert.equal(await labor.locator('details[data-werkstattmenue][open]').count(), 0);

    await werkzeuge.click();
    await taste('Zweite Ansicht').waitFor();
    await taste('Plan einpassen').click();
    assert.equal(await kompakt.getAttribute('data-eingepasst'), 'true');
    assert.equal(await labor.locator('details[data-werkstattmenue][open]').count(), 0);
    assert.ok(await plan.locator('.ta-ader.aktiv').count());
    await labor.evaluate(el => el.closest('#scroll')?.scrollTo(0, 0));
    if (ordner) await seite.screenshot({ path: join(ordner, handy ? 'Redion-Aufgeraeumt-Handy.png' : 'Redion-Aufgeraeumt-Desktop.png'),
      animations: 'disabled' });

    const arbeitsbereich = labor.locator('.ta-haupt');
    const planBreite = (await arbeitsbereich.boundingBox())!.width;
    await taste('Anschlüsse').click();
    assert.equal(await taste('Anschlüsse').getAttribute('aria-expanded'), 'true');
    const inspektor = labor.getByRole('complementary', { name: 'Anschlüsse und Messwerte' });
    if (handy) assert.equal(await inspektor.evaluate(el => getComputedStyle(el).position), 'fixed');
    else assert.ok((await arbeitsbereich.boundingBox())!.width < planBreite);
    await inspektor.getByRole('button', { name: 'M1', exact: true }).click();
    await inspektor.getByText('Motorenklemmenbrett · Stern', { exact: true }).waitFor();
    await inspektor.getByRole('button', { name: 'Zum Plan', exact: true }).click();
    assert.equal(await taste('Anschlüsse').getAttribute('aria-expanded'), 'false');
    assert.equal((await arbeitsbereich.boundingBox())!.width, planBreite);
    await labor.locator('.ta-planmeldung').getByText('Stromweg · M1').waitFor();
    assert.deepEqual(fehler, []);
    console.log((handy ? 'Handy' : 'Desktop') + ': Plan ab ' + Math.round(y) + ' px, Menüs und Anschlüsse geprüft.');
    await kontext.close();
  }
} finally {
  await browser.close();
}
