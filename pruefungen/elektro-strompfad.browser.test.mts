import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

// Prüft Stromfluss-Darstellung (Aderfarbe bleibt, Strommarken, Spannungssaum,
// Unterbrechungszeichen, Legende) und den hervorgehobenen Strompfad eines Verbrauchers.
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-strompfad.test/';
const screenshots = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});
const FLUSS_FARBE = 'rgb(54, 212, 165)';

try {
  for (const mobil of [false, true]) {
    for (const dunkel of [false, true]) {
      const name = (mobil ? 'Handy' : 'Desktop') + (dunkel ? '-dunkel' : '-hell');
      const context = await browser.newContext({
        viewport: mobil ? { width: 390, height: 950 } : { width: 1366, height: 900 },
        deviceScaleFactor: 1, isMobile: mobil, hasTouch: mobil, serviceWorkers: 'block'
      });
      await context.route('**/*', route => {
        const request = route.request();
        return request.isNavigationRequest() && request.url() === url
          ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
      });
      const page = await context.newPage();
      await page.clock.install();
      page.setDefaultTimeout(12000);
      const fehler: string[] = [];
      page.on('pageerror', e => fehler.push(e.message));
      await page.goto(url + '#elektro-werkstatt');
      await page.getByRole('button', { name: /Loslegen/ }).click();
      await context.setOffline(true);
      // Die App startet dunkel; im hellen Lauf wird mit Strg+Umschalt+L gewechselt und das Schema geprüft.
      if (!dunkel) await page.keyboard.press('Control+Shift+L');
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), dunkel ? 'dark' : 'light',
        'Das Schema stimmt nicht ' + name);
      const labor = page.locator('.ta-labor');
      const klick = (label: string) => werkstattKlick(labor, label, mobil);
      const plan = labor.locator('.ta-plan');
      const planstatus = labor.locator('.ta-planstatus');
      const planmeldung = planstatus.getByRole('status');
      const dialog = page.getByRole('dialog');
      const bild = async (teil: string) => {
        if (!screenshots) return;
        await page.screenshot({ path: join(screenshots, `Strompfad-${teil}-${name}.png`), animations: 'disabled' });
      };
      const tippen = async (ziel: import('playwright').Locator) => {
        if (mobil) await ziel.tap();
        else await ziel.click();
      };

      await klick('Beispiel öffnen');
      await dialog.getByLabel('Schaltung').selectOption('motorMinuterie');
      await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
      await dialog.waitFor({ state: 'hidden' });
      await labor.getByRole('heading', { name: 'Motor mit Minuterie und Betriebsanzeige' }).waitFor();

      // Ausgangslage: Spannung liegt an, Strom fliesst noch nicht.
      assert.ok(await plan.locator('.ta-ader.potential .ta-potentialsaum').count() > 0,
        'Spannung ohne Strom hat keinen punktierten Saum ' + name);
      const saum = await plan.locator('.ta-potentialsaum').first().evaluate(el => getComputedStyle(el).animationName);
      assert.equal(saum, 'none', 'Der Spannungssaum bewegt sich ' + name);

      // (c) Legende mit den drei Zuständen
      const legende = labor.locator('.ta-stromlegende');
      for (const text of ['Strom fliesst', 'Spannung ohne Strom', 'Offener Stromkreis'])
        assert.ok(await legende.getByText(text, { exact: true }).count() === 1, 'Legende ohne „' + text + '" ' + name);

      // Aderfarbe setzen: Leitung a1 (L1) bekommt je Kontext eine andere Farbe, damit hell und dunkel
      // Weiss, Blau, Grün-Gelb und Schwarz geprüft werden.
      const farbe = dunkel ? (mobil ? 'Schwarz' : 'Grün-Gelb') : (mobil ? 'Blau' : 'Weiss');
      await plan.locator('.ta-ader[data-id="a1"] .ta-adertreffer').first().click({ force: true });
      await labor.getByRole('button', { name: /Ader 1 umfärben/ }).click();
      await dialog.locator('label', { hasText: farbe }).first().click();
      await dialog.getByRole('button', { name: 'Farbe übernehmen' }).click();
      await dialog.waitFor({ state: 'hidden' });
      await page.keyboard.press('Escape');
      assert.ok(await plan.locator('.ta-ader[data-id="a1"] .ta-isolation').count() > 0,
        'Die Ader a1 wurde nicht gefärbt ' + name);

      // Stromfluss: Taster S1 im Modus Bedienen drücken. Der Motor läuft danach über K1 und Q1.
      await tippen(labor.getByRole('radio', { name: 'Bedienen', exact: true }));
      await tippen(plan.locator('[data-aktion="bedienen"][data-id="S1"]'));
      await page.clock.runFor(100);
      assert.ok(await plan.locator('.ta-ader.aktiv').count() > 0, 'Kein Strom nach S1 ' + name);

      // (a) Strom: Flussmarken liegen über einer farbigen Ader, deren Aderfarbe sichtbar bleibt.
      const farbig = plan.locator('.ta-ader.aktiv:has(.ta-isolation)').first();
      assert.ok(await farbig.count() > 0, 'Keine farbige Ader mit Strom ' + name);
      assert.ok(await farbig.locator('.ta-fluss').count() > 0, 'Die Ader mit Strom hat keinen .ta-fluss ' + name);
      const grundfarbe = await farbig.locator('.ta-isolation path').nth(1).evaluate(el => getComputedStyle(el).stroke);
      assert.notEqual(grundfarbe, FLUSS_FARBE, 'Die Aderfarbe wurde von der Flussfarbe übermalt ' + name);
      assert.notEqual(grundfarbe, 'none', 'Die Aderfarbe fehlt ' + name);
      const breite = await farbig.locator('.ta-fluss').first().evaluate(el => Number(getComputedStyle(el).strokeWidth.replace('px', '')));
      assert.ok(breite < 5, 'Die Strommarke ist nicht dünner als die Ader: ' + breite + ' ' + name);
      await bild('Strom-' + name);

      // (b) Nur Spannung: anderer Zustand als Strom, nämlich ohne Strommarken.
      assert.equal(await plan.locator('.ta-ader.potential.aktiv').count(), 0, 'Spannung und Strom in einer Ader ' + name);

      // (e) Taster bedienen: Zustand wechselt, kein Strompfad
      await tippen(labor.getByRole('radio', { name: 'Bedienen', exact: true }));
      await page.clock.runFor(2000);
      const taster = plan.locator('[data-aktion="bedienen"][data-id="S2"]');
      // Ein Taster wirkt beim Halten: Zeiger drücken, Zustand prüfen, loslassen.
      const mitte = await taster.boundingBox();
      await page.mouse.move(mitte!.x + mitte!.width / 2, mitte!.y + mitte!.height / 2);
      await page.mouse.down();
      assert.equal(await taster.getAttribute('aria-pressed'), 'true', 'Der Taster S2 schaltet beim Drücken nicht ' + name);
      await page.mouse.up();
      assert.equal(await planmeldung.getByText('Strompfad', { exact: false }).count(), 0,
        'Ein Taster zeigt einen Strompfad ' + name);
      await page.clock.runFor(1000);

      // (d) Verbraucher M1 anklicken: Strompfad hervorheben
      await tippen(plan.locator('.ta-symbol[data-id="M1"]').first());
      await planmeldung.getByText('Strompfad von M1').waitFor();
      assert.ok(await plan.locator('.ta-ader.abgeblendet').count() > 0, 'Keine Ader abgeblendet ' + name);
      assert.ok(await plan.locator('.ta-symbol.abgeblendet').count() > 0, 'Kein Bauteil abgeblendet ' + name);
      assert.ok(await plan.locator('.ta-ader.aktiv:not(.abgeblendet)').count() > 0,
        'Die Adern auf dem Strompfad sind abgeblendet ' + name);
      assert.equal(await plan.locator('.ta-symbol[data-id="M1"].abgeblendet').count(), 0,
        'Der Motor selbst ist abgeblendet ' + name);
      await bild('Pfad-M1-' + name);

      // Escape hebt die Hervorhebung auf
      await plan.locator('.ta-symbol[data-id="M1"]').first().focus();
      await page.keyboard.press('Escape');
      assert.equal(await planstatus.isVisible(), false, 'Escape hebt den Strompfad nicht auf ' + name);
      assert.equal(await plan.locator('.ta-ader.abgeblendet, .ta-symbol.abgeblendet').count(), 0,
        'Nach Escape bleibt etwas abgeblendet ' + name);

      // Auswahl per Knopf „Auswahl aufheben" aufheben (zweiter Weg)
      await tippen(plan.locator('.ta-symbol[data-id="M1"]').first());
      await planmeldung.getByText('Strompfad von M1').waitFor();
      await tippen(labor.locator('[data-aktion="plan-auswahl-leeren"]'));
      assert.equal(await planstatus.isVisible(), false, 'Auswahl aufheben ohne Wirkung ' + name);

      assert.deepEqual(fehler, [], 'Seitenfehler ' + name);
      console.log(name + ': Strommarken, Spannungssaum, Legende und Strompfad von M1 geprüft.');
      await context.close();
    }
  }
} finally {
  await browser.close();
}
