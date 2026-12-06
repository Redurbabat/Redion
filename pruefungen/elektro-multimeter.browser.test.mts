import { werkstattKlick, werkstattProjektwahl } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Etappe 4, Punkte 31 und 32: zwei sichtbare Messspitzen am Multimeter, R/S auf der Tastatur,
// und die virtuelle Stromzange mit Vergleichstabelle. Bei 1366 und 390 px, echte Klicks und Tasten.
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-multimeter.test/';
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const mobil of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: mobil ? 390 : 1366, height: mobil ? 950 : 940 },
      isMobile: mobil, hasTouch: mobil, serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const request = route.request();
      return request.isNavigationRequest() && request.url() === url
        ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(14000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(url + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);
    const labor = page.locator('.ta-labor');
    const klick = (name: string) => werkstattKlick(labor, name, mobil);
    const plan = labor.locator('.ta-plan');
    const planmeldung = labor.locator('.ta-planstatus').getByRole('status');
    const anzeige = labor.locator('.ta-messanzeige');
    const aufgabe = labor.getByRole('combobox', { name: 'Aufgabe', exact: true, includeHidden: true });
    const pin = (id: string) => plan.locator('.ta-pin[data-id="' + id + '"]');
    const ader = (id: string) => plan.locator('.ta-ader[data-id="' + id + '"]');

    // Beispiel mit Versorgung: Stern-Schaltung als Projekt öffnen.
    await labor.waitFor();
    await werkstattProjektwahl(labor, aufgabe, 'zeit');
    await klick('Beispiel öffnen');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await klick('Spannung messen');
    await planmeldung.getByText('Erste Klemme wählen').waitFor();

    // Punkt 31: rote und schwarze Spitze setzen, beide sichtbar im Plan.
    await klick('Rote Messspitze setzen');
    await pin('M1:U1').press('Enter');
    await klick('Schwarze Messspitze setzen');
    await pin('M1:U2').press('Enter');
    const rote = plan.locator('.ta-messspitze-rot');
    const schwarze = plan.locator('.ta-messspitze-schwarz');
    await rote.waitFor();
    await schwarze.waitFor();
    assert.equal(await rote.count(), 1);
    assert.equal(await schwarze.count(), 1);
    assert.match(await rote.locator('title').textContent() ?? '', /^Rote Messspitze an /);
    assert.match(await schwarze.locator('title').textContent() ?? '', /^Schwarze Messspitze an /);
    assert.match(await rote.locator('text').textContent() ?? '', /\+/);
    assert.match(await schwarze.locator('text').textContent() ?? '', /COM/);

    // Anzeige: Zahl mit Einheit V, live, und die Stellen der Spitzen.
    await anzeige.waitFor();
    assert.equal(await anzeige.getAttribute('aria-live'), 'polite');
    assert.match(await anzeige.innerText(), /230(?:[.,]\d+)?\s*V/);
    assert.match(await anzeige.innerText(), /rot: .*·\s*schwarz: /);

    // Punkt 31: Tasten R und S wählen die Spitze, ohne Eingabefeld.
    await labor.getByRole('button', { name: 'Schwarze Messspitze setzen', exact: true }).focus();
    await page.keyboard.press('r');
    assert.equal(await labor.getByRole('button', { name: 'Rote Messspitze setzen', exact: true }).getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('s');
    assert.equal(await labor.getByRole('button', { name: 'Schwarze Messspitze setzen', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(await labor.getByRole('button', { name: 'Rote Messspitze setzen', exact: true }).getAttribute('aria-pressed'), 'false');
    await klick('Messpunkte zurücksetzen');

    // Punkt 32: Stromzange. Eine stromführende Ader (a1) zeigt Zahl und A, dazu Tabelleneintrag.
    await klick('Rote Messspitze setzen');
    await pin('M1:U1').press('Enter');
    await klick('Schwarze Messspitze setzen');
    await pin('M1:U2').press('Enter');
    await klick('Stromzange');
    assert.equal(await labor.getByRole('button', { name: 'Stromzange', exact: true }).getAttribute('aria-pressed'), 'true');
    await ader('a1').press('Enter');
    await plan.locator('.ta-stromzange').waitFor();
    assert.match(await anzeige.innerText(), /L1:\s*\d+(?:[.,]\d+)?\s*A/);
    assert.equal(await anzeige.locator('table.ta-zangen tbody tr').count(), 1);
    await anzeige.locator('.ta-anzeige-wert').getByText(/\(live\)/).waitFor();
    await anzeige.locator('caption').getByText('Vergleich · Werte zum Messzeitpunkt').waitFor();
    await anzeige.getByRole('columnheader', { name: 'Schaltzustand' }).waitFor();
    assert.equal(await labor.locator('.ta-messgeraet').getByRole('button', { name: 'Rote Messspitze setzen' }).count(), 0);
    assert.equal(await labor.locator('.ta-messgeraet').getByRole('button', { name: 'Messwert übernehmen' }).count(), 0);

    // Drei Leiter nebeneinander, sofern die Schaltung sie führt (max. 5 Einträge).
    const leiter = await plan.locator('.ta-ader').evaluateAll(els => els
      .map(el => ({ id: el.getAttribute('data-id') ?? '', titel: el.querySelector('title')?.textContent ?? '' }))
      .filter(x => /· L[123]\b/.test(x.titel)).map(x => x.id));
    const ids = [...new Set(leiter)].slice(0, 3);
    for (const id of ids) await ader(id).press('Enter');
    const erwartet = new Set(['a1', ...ids]).size;
    assert.equal(await anzeige.locator('table.ta-zangen tbody tr').count(), erwartet);
    assert.ok(erwartet >= 2, 'Die Stern-Schaltung führt mehrere Leiter: ' + erwartet);

    // Ohne Versorgung: Hinweis statt Zahl.
    await klick('Versorgung ausschalten');
    await anzeige.getByText('Schalte die Versorgung ein, um Strom zu messen.').waitFor();
    assert.equal(await anzeige.locator('table.ta-zangen tbody tr').count(), erwartet, 'Momentaufnahmen bleiben bei ausgeschalteter Versorgung erhalten.');
    await klick('Versorgung einschalten');
    await anzeige.locator('.ta-anzeige-wert').getByText(/\d+(?:[.,]\d+)?\s*A/).waitFor();

    assert.deepEqual(fehler, []);
    console.log((mobil ? 'Handy 390 px' : 'Desktop 1366 px') + ': Messspitzen, R/S, Anzeige und Stromzange (' + erwartet + ' Leiter) geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
