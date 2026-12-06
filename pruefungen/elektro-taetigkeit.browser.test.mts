import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-taetigkeit.test/';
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
    const stromstatus = labor.locator('.ta-stromstatus');
    const schalter = labor.locator('[data-aktion="versorgung"]');
    const dialog = page.getByRole('dialog');
    const zustand = async (wert: string, text: string) => {
      await page.locator(`.ta-stromknopf[data-stromzustand="${wert}"]`).waitFor();
      assert.ok(await stromstatus.isVisible(), 'Stromstatus nicht sichtbar');
      assert.equal((await stromstatus.textContent())?.trim(), text);
    };

    // Ein Beispiel als Projekt ist bearbeitbar und hat Schalter und Schutz (Überlast F2).
    await click('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('verteilung');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await taste('Bauteil hinzufügen').waitFor();

    // (a) Tätigkeit im Stromlaufschema
    assert.equal(await tatigkeit('Zeichnen').getAttribute('aria-checked'), 'true');
    assert.ok(await taste('Bauteil hinzufügen').isVisible());
    assert.equal(await messgeraet.isVisible(), false);

    await tippe(tatigkeit('Messen'));
    assert.equal(await tatigkeit('Messen').getAttribute('aria-checked'), 'true');
    assert.ok(await taste('Rote Messspitze setzen').isVisible());
    assert.ok(await messgeraet.isVisible());
    assert.ok(await taste('Durchgang prüfen').isVisible());
    assert.equal(await taste('Bauteil hinzufügen').isVisible(), false);

    await tippe(tatigkeit('Zeichnen'));
    assert.ok(await taste('Bauteil hinzufügen').isVisible());
    assert.equal(await messgeraet.isVisible(), false);

    // (a2) Tastatur in der Radiogruppe: nur der gewählte Eintrag ist in der Tab-Reihe, Pfeile wählen,
    // Home und End springen; der Fokus bleibt nach dem Neuzeichnen auf dem gewählten Knopf.
    if (!mobil) {
      const fokus = () => page.evaluate(() => document.activeElement?.getAttribute('data-id') ?? null);
      const tab = (name: string) => tatigkeit(name).getAttribute('tabindex');
      assert.equal(await tab('Zeichnen'), '0');
      assert.equal(await tab('Bedienen'), '-1');
      assert.equal(await tab('Messen'), '-1');
      await tatigkeit('Zeichnen').focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await tatigkeit('Bedienen').getAttribute('aria-checked'), 'true');
      assert.equal(await fokus(), 'bedienen');
      assert.equal(await tab('Bedienen'), '0');
      assert.equal(await tab('Zeichnen'), '-1');
      assert.equal(await taste('Bauteil hinzufügen').isVisible(), false);
      await page.keyboard.press('ArrowDown');
      assert.equal(await tatigkeit('Messen').getAttribute('aria-checked'), 'true');
      assert.equal(await fokus(), 'messen');
      await page.keyboard.press('ArrowRight');
      assert.equal(await tatigkeit('Zeichnen').getAttribute('aria-checked'), 'true');
      assert.equal(await fokus(), 'verdrahten');
      await page.keyboard.press('ArrowLeft');
      assert.equal(await tatigkeit('Messen').getAttribute('aria-checked'), 'true');
      assert.equal(await fokus(), 'messen');
      await page.keyboard.press('Home');
      assert.equal(await tatigkeit('Zeichnen').getAttribute('aria-checked'), 'true');
      assert.equal(await fokus(), 'verdrahten');
      assert.ok(await taste('Bauteil hinzufügen').isVisible());
      await page.keyboard.press('End');
      assert.equal(await tatigkeit('Messen').getAttribute('aria-checked'), 'true');
      assert.equal(await fokus(), 'messen');
      await page.keyboard.press('ArrowUp');
      assert.equal(await tatigkeit('Bedienen').getAttribute('aria-checked'), 'true');
      assert.equal(await fokus(), 'bedienen');
      await page.keyboard.press('Home');
      assert.equal(await fokus(), 'verdrahten');
    }

    await tippe(tatigkeit('Bedienen'));
    assert.equal(await taste('Bauteil hinzufügen').isVisible(), false);
    assert.equal(await messgeraet.isVisible(), false);
    assert.equal(await labor.locator('.ta-taetigkeit-hinweis').isVisible(), !mobil);
    await tippe(tatigkeit('Zeichnen'));
    assert.ok(await taste('Bauteil hinzufügen').isVisible());

    // (b) Stromschalter und Anzeige
    await zustand('an', 'Strom an');
    assert.equal(await stromstatus.getAttribute('role'), 'status');
    await tippe(schalter);
    await zustand('aus', 'Strom aus');
    await tippe(schalter);
    await zustand('an', 'Strom an');

    await click('Simulation pausieren');
    await zustand('pause', 'Pausiert');
    await click('Simulation fortsetzen');
    await zustand('an', 'Strom an');

    // (c) Schutz ausgelöst: Überlast an S1, F2 löst aus
    await click('S1 · Überlast zuschalten');
    await labor.locator('.ta-schutz-aus').getByText(/F2 · Sicherung/).waitFor();
    await zustand('schutz', 'Schutz ausgelöst');
    await click('Simulation pausieren');
    await zustand('schutz', 'Schutz ausgelöst');
    await click('Simulation fortsetzen');
    await click('S1 · Überlast zuschalten');
    await click('F2 ersetzen');
    await zustand('an', 'Strom an');

    assert.deepEqual(fehler, []);
    await context.close();
    console.log((mobil ? 'Touch' : 'Maus') + ': Tätigkeit (Zeichnen/Bedienen/Messen) und Stromstatus (Aus/Ein/Pausiert/Schutz) geprüft.');
  }
} finally {
  await browser.close();
}
