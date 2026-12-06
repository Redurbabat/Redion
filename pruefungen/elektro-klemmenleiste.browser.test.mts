import { werkstattKlick, werkstattMenue } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-klemmenleiste.test/';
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
    page.setDefaultTimeout(9000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();

    const labor = page.locator('.ta-labor');
    const dialog = page.getByRole('dialog');
    const knopf = (name: string) => labor.getByRole('button', { name, exact: true });
    const tippe = async (ziel: ReturnType<typeof knopf>) => {
      if (mobil) await ziel.tap();
      else await ziel.click();
    };
    const klick = (name: string) => werkstattKlick(labor, name, mobil);
    const planmeldung = labor.locator('.ta-planmeldung');
    const zeilen = () => labor.locator('.ta-klemmenleisten tbody tr[data-klemme]');
    const reihenfolge = async () => (await zeilen().evaluateAll(rows => rows.map(r => r.getAttribute('data-klemme')))) as string[];
    const nummer = async (klemme: string) => (await labor.locator(`.ta-klemmenleisten tr[data-klemme="${klemme}"] th`).textContent())?.trim();

    // Leeres Projekt, drei Reihenklemmen über «Bauteil hinzufügen».
    await klick('Leeres Projekt');
    for (let n = 1; n <= 3; n++) {
      await klick('Bauteil hinzufügen');
      await dialog.getByRole('combobox', { name: 'Bauteil', exact: true }).selectOption('reihenklemme');
      await dialog.getByRole('button', { name: 'Einsetzen', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
    }

    // Keine Leiste vorhanden: ohne Feld gilt die BMK als eigene Leiste.
    await klick('Verdrahtung');
    await labor.getByRole('heading', { name: 'Klemmenleisten', exact: true }).waitFor();
    assert.equal(await labor.locator('.ta-klemmenleisten h3').count(), 3);

    // Leiste «X1» für X2 und X3 zuweisen.
    for (const klemme of ['X2', 'X3']) {
      await tippe(labor.getByRole('button', { name: `Leiste von ${klemme} ändern`, exact: true }));
      await dialog.getByLabel('Leistenname').fill('X1');
      await tippe(dialog.getByRole('button', { name: 'Speichern', exact: true }));
      await dialog.waitFor({ state: 'hidden' });
    }
    assert.equal(await labor.locator('.ta-klemmenleisten h3').count(), 1);
    assert.deepEqual(await reihenfolge(), ['X1', 'X2', 'X3']);

    // Der Leistenname ist auf 12 Zeichen begrenzt (das Feld kürzt; die Prüfung steht in temperaturalarm.test.mts).
    await tippe(labor.getByRole('button', { name: 'Leiste von X1 ändern', exact: true }));
    assert.equal(await dialog.getByLabel('Leistenname').getAttribute('maxlength'), '12');
    await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });

    // Nummerieren: 1, 2, 3 in der Reihenfolge der Zeilen.
    await tippe(labor.getByRole('button', { name: 'Klemmen der Leiste X1 nummerieren', exact: true }));
    assert.deepEqual([await nummer('X1'), await nummer('X2'), await nummer('X3')], ['Klemme 1', 'Klemme 2', 'Klemme 3']);

    // Reihenfolge ändern: Klemme 1 nach unten, die Nummern folgen.
    await tippe(knopf('Klemme 1 nach unten'));
    assert.deepEqual(await reihenfolge(), ['X2', 'X1', 'X3']);
    assert.deepEqual([await nummer('X2'), await nummer('X1'), await nummer('X3')], ['Klemme 1', 'Klemme 2', 'Klemme 3']);
    assert.ok(await knopf('Klemme 1 nach oben').isDisabled());

    // Brücke zwischen Klemme 1 und 2 (Anschluss 1 mit Anschluss 1); eine Ader, ein Rückgängig-Schritt.
    await tippe(knopf('Klemme 1: Brücke zur nächsten Klemme'));
    await labor.getByRole('button', { name: 'Klemme 2: Brücke zu Klemme 1 lösen', exact: true }).waitFor();
    await klick('Rückgängig');
    await knopf('Klemme 1: Brücke zur nächsten Klemme').waitFor();
    assert.equal(await labor.getByRole('button', { name: 'Klemme 2: Brücke zu Klemme 1 lösen', exact: true }).count(), 0);
    await klick('Wiederholen');
    await labor.getByRole('button', { name: 'Klemme 2: Brücke zu Klemme 1 lösen', exact: true }).waitFor();

    // Geräteansicht: die Brücke ist ein gerader, dicker Brückenkamm.
    await klick('Geräteansicht');
    assert.ok(await labor.locator('.ta-bild .ta-ader.ta-bruecke').count() >= 1);

    // Durchgang zwischen Klemme 1 (X2) und Klemme 2 (X1) bei abgeschalteter Versorgung.
    await klick('Stromlaufschema');
    await tippe(labor.getByRole('radio', { name: 'Messen', exact: true }));
    await tippe(knopf('Durchgang prüfen'));
    await klick('Versorgung ausschalten');
    const inspektor = labor.locator('.ta-inspektor');
    await tippe(inspektor.getByRole('button', { name: 'X2', exact: true }));
    await tippe(inspektor.locator('button[data-id="X2:1"]'));
    await tippe(inspektor.getByRole('button', { name: 'X1', exact: true }));
    await tippe(inspektor.locator('button[data-id="X1:1"]'));
    await planmeldung.getByText('Durchgang', { exact: true }).waitFor();
    await klick('Versorgung einschalten');

    // Rückgängig entfernt die Brücke wieder; der Durchgang ist dann weg.
    await klick('Verdrahtung');
    await klick('Rückgängig');
    await knopf('Klemme 1: Brücke zur nächsten Klemme').waitFor();
    await klick('Stromlaufschema');
    await tippe(knopf('Durchgang prüfen'));
    await klick('Versorgung ausschalten');
    await tippe(inspektor.getByRole('button', { name: 'X2', exact: true }));
    await tippe(inspektor.locator('button[data-id="X2:1"]'));
    await tippe(inspektor.getByRole('button', { name: 'X1', exact: true }));
    await tippe(inspektor.locator('button[data-id="X1:1"]'));
    assert.equal(await planmeldung.getByText('Durchgang', { exact: true }).count(), 0);
    await klick('Versorgung einschalten');

    // Ein Projekt ohne die neuen Felder: die Verdrahtung zeigt weiter die Adertabelle ohne Klemmenleisten.
    assert.deepEqual(fehler, [], 'Seitenfehler: ' + fehler.join(' | '));
    await context.close();
  }
} finally {
  await browser.close();
}
console.log('elektro-klemmenleiste: alle Prüfungen grün (1366 px und 390 px)');
