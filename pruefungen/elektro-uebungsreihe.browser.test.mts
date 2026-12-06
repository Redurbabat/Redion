import { werkstattKlick, werkstattMenue } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Übungsreihe (Plan-Punkt 38) und Lehrmittel-Abgleich (Plan-Punkt 36) mit echten Klicks und Tasten.
const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-uebungsreihe.test/';
const executablePath = process.env.REDION_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const lernziele = [
  'Ausschaltung – eine Lampe mit einem Ausschalter schalten',
  'Wechselschaltung – eine Lampe von zwei Stellen schalten',
  'Schütz mit Selbsthaltung – Halten über Hilfskontakt 13–14',
  'Motor-Minuterie – Schütz, Zeitrelais und Betriebsanzeige',
  'Motor mit Leitungsschutz und Motorschutz – Auslösen beobachten'
];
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
    const signal = (text: string) => labor.locator('.ta-signale').getByText(text, { exact: true }).waitFor();
    const beispielDialog = page.getByRole('dialog', { name: 'Beispiel öffnen' });
    const oeffneBeispiel = async (id: string) => {
      await click('Beispiel öffnen');
      await beispielDialog.getByLabel('Schaltung').selectOption(id);
      await beispielDialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
      await beispielDialog.waitFor({ state: 'hidden' });
    };
    // Ein Bauteil in der Schaltung bedienen: Schalter und Taster tragen data-aktion="bedienen" und ihre Kennung.
    const bedienen = async (kennung: string) => {
      await click('Stromlaufschema');
      await werkstattMenue(labor, 'ta-simmenue');
      const knopf = labor.locator(`button[data-aktion="bedienen"][data-id="${kennung}"]`).first();
      await knopf.waitFor();
      if (mobil) await knopf.tap();
      else await knopf.click();
    };

    // 1. Die Übungsreihe steht in ihrer Folge, nummeriert, mit je einem Lernziel.
    await click('Beispiel öffnen');
    assert.deepEqual(await beispielDialog.locator('.ta-uebungsreihe li').allTextContents(), lernziele);
    const gruppe = beispielDialog.getByLabel('Schaltung').locator('optgroup').first();
    assert.equal(await gruppe.getAttribute('label'), 'Übungsreihe');
    assert.deepEqual(await gruppe.locator('option').evaluateAll(opts => opts.map(o => (o as HTMLOptionElement).value)),
      ['ausschaltung', 'wechsel', 'selbsthaltung', 'motorMinuterie', 'motorSchutz']);
    await beispielDialog.getByRole('button', { name: 'Abbrechen' }).click();
    await beispielDialog.waitFor({ state: 'hidden' });

    // 2. Wechselschaltung: zwei Schalter, eine Lampe. Gleiche Stellung leuchtet, verschiedene nicht.
    await oeffneBeispiel('wechsel');
    await signal('P1 · Lampe leuchtet');
    await bedienen('S1');
    await signal('P1 · Lampe aus');
    await bedienen('S2');
    await signal('P1 · Lampe leuchtet');
    await bedienen('S1');
    await signal('P1 · Lampe aus');

    // 3. Schütz mit Selbsthaltung: EIN loslassen hält, AUS lässt abfallen.
    await oeffneBeispiel('selbsthaltung');
    await signal('Q1 · Schütz abgefallen');
    await bedienen('S2');
    await signal('Q1 · Schütz angezogen');
    await signal('P1 · Lampe leuchtet');
    await bedienen('S1');
    await signal('Q1 · Schütz abgefallen');
    await signal('P1 · Lampe aus');

    // 4. Lehrmittel-Abgleich: Häkchen erhöht die Zählung, Notiz und Häkchen bleiben nach Neuladen.
    await click('Lehrmittel-Abgleich');
    const abgleich = page.getByRole('dialog', { name: 'Lehrmittel-Abgleich' });
    const zaehl = abgleich.locator('[data-zaehl]');
    const zaehlung = async () => (await zaehl.textContent())!.trim();
    const gesamt = Number((await zaehlung()).match(/von (\d+) abgeglichen/)![1]);
    assert.ok(gesamt >= 20, 'Katalog im Abgleich zu klein: ' + gesamt);
    assert.equal(await zaehlung(), `0 von ${gesamt} abgeglichen`);
    for (const gruppenName of ['Spannungsquellen', 'Schalter und Taster', 'Relais und Kontakte']) {
      await abgleich.getByRole('heading', { name: gruppenName, exact: true }).waitFor();
    }
    const haken = abgleich.locator('[data-haken="lampe"]');
    await haken.check({ force: true });
    assert.equal(await zaehlung(), `1 von ${gesamt} abgeglichen`);
    await abgleich.locator('[data-notiz="lampe"]').fill('Lampe steht in meinem Lehrmittel auf Seite 1');
    await abgleich.getByRole('button', { name: 'Fertig' }).click();
    await abgleich.waitFor({ state: 'hidden' });

    await page.reload();
    await labor.waitFor();
    await click('Lehrmittel-Abgleich');
    const nachher = page.getByRole('dialog', { name: 'Lehrmittel-Abgleich' });
    assert.equal(await nachher.locator('[data-zaehl]').textContent(), `1 von ${gesamt} abgeglichen`);
    assert.equal(await nachher.locator('[data-haken="lampe"]').isChecked(), true);
    assert.equal(await nachher.locator('[data-notiz="lampe"]').inputValue(), 'Lampe steht in meinem Lehrmittel auf Seite 1');
    await nachher.getByRole('button', { name: 'Fertig' }).click();
    await nachher.waitFor({ state: 'hidden' });

    assert.deepEqual(fehler, []);
    await context.close();
    console.log(breite + ' px: Übungsreihe in Folge, Wechselschaltung, Selbsthaltung und Lehrmittel-Abgleich (' + gesamt + ' Bauteile) geprüft.');
  }
} finally {
  await browser.close();
}
