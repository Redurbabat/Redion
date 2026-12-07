import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

// Mechanische Bewegung in der Geräteansicht: Taster, Schütz mit Anker und Kontaktfenster,
// Motor mit Lüfterrad und Drehrichtung. Geprüft wird bei 1366 px und 390 px, normal und mit
// prefers-reduced-motion.
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const bilder = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const mobil of [false, true]) {
    for (const reduziert of [false, true]) {
      const url = `https://elektro-mechanik-${mobil ? 'handy' : 'desktop'}-${reduziert ? 'reduziert' : 'normal'}.test/`;
      const context = await browser.newContext({
        viewport: mobil ? { width: 390, height: 950 } : { width: 1366, height: 900 },
        isMobile: mobil, hasTouch: mobil, serviceWorkers: 'block',
        reducedMotion: reduziert ? 'reduce' : 'no-preference'
      });
      await context.route('**/*', route => {
        const request = route.request();
        return request.isNavigationRequest() && request.url() === url
          ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const fehler: string[] = [];
      page.on('pageerror', e => fehler.push(e.message));
      const kennung = `${mobil ? 'Handy' : 'Desktop'}${reduziert ? '-Reduziert' : ''}`;

      await page.goto(url + '#elektro-werkstatt');
      await page.getByRole('button', { name: /Loslegen/ }).click();
      await context.setOffline(true);
      const labor = page.locator('.ta-labor');
      const klick = (name: string) => werkstattKlick(labor, name, mobil);
      const dialog = page.getByRole('dialog');
      const plan = labor.locator('.ta-plan');
      const bild = async (name: string) => {
        if (!bilder) return;
        const offlineHinweis = page.locator('#offline-streifen button[data-a="zu"]');
        if (await offlineHinweis.isVisible()) await offlineHinweis.click();
        await page.screenshot({ path: join(bilder, `Redion-Mechanik-${name}-${kennung}.png`), animations: 'disabled' });
      };

      // Beispiel: Motor mit Minuterie (Taster S1/S2, Minuterie K1, Schütz Q1, Motor M1).
      await klick('Beispiel öffnen');
      await dialog.getByLabel('Schaltung').selectOption('motorMinuterie');
      await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
      await labor.getByRole('heading', { name: 'Motor mit Minuterie und Betriebsanzeige' }).waitFor();
      await klick('Geräteansicht');
      if (mobil) await klick('Plan einpassen');

      const taster = plan.locator('.ta-frontbedienung[data-id="S1"]');
      const stoessel = taster.locator('.ta-front-stoessel');
      const schuetz = plan.locator('.ta-gehaeuse[aria-label^="Q1 ·"]');
      const anker = schuetz.locator('.ta-anker');
      const motor = plan.locator('.ta-gehaeuse[aria-label^="M1 ·"]');
      const laeufer = motor.locator('[data-drehrichtung="rechts"]');

      // Ausgangslage: Taster losgelassen, Schütz abgefallen, Motor still.
      await taster.scrollIntoViewIfNeeded();
      await bild('Vorher');
      assert.equal(await taster.getAttribute('data-stellung'), 'losgelassen');
      assert.equal(await schuetz.locator('.ta-schuetzfenster').getAttribute('data-angezogen'), 'false');
      assert.equal(await laeufer.count(), 1);
      assert.equal(await laeufer.evaluate(el => el.getAnimations().length), 0);
      assert.equal(await motor.locator('text', { hasText: 'Still' }).count(), 1);
      const ankerRuhe = await anker.evaluate(el => getComputedStyle(el).transform);
      const stoesselRuhe = await stoessel.getAttribute('transform');

      // Ein Tipp auf den Taster: er ist gedrückt, der Stössel sinkt, und er federt nach kurzer Zeit zurück.
      if (mobil) await taster.tap();
      else await taster.click();
      await page.waitForFunction(() => document.querySelector('.ta-frontbedienung[data-id="S1"]')?.getAttribute('data-stellung') === 'gedrückt');
      assert.notEqual(await stoessel.getAttribute('transform'), stoesselRuhe);
      assert.match(await taster.locator('title').textContent() ?? '', /S1 · gedrückt/);
      await page.waitForFunction(() => document.querySelector('.ta-frontbedienung[data-id="S1"]')?.getAttribute('data-stellung') === 'losgelassen', undefined, { timeout: 5000 });

      // Der Taster schaltet die Minuterie: Schütz zieht an, der Anker rückt zur Spule.
      await schuetz.locator('.ta-schuetzfenster[data-angezogen="true"]').waitFor();
      await page.waitForTimeout(300);
      assert.notEqual(await anker.evaluate(el => getComputedStyle(el).transform), ankerRuhe);
      assert.match(await schuetz.locator('title').textContent() ?? '', /Q1 · Schützspule · angezogen/);
      const uebergang = await anker.evaluate(el => getComputedStyle(el).transitionProperty);
      if (reduziert) assert.equal(uebergang, 'none');
      else assert.equal(await anker.evaluate(el => getComputedStyle(el).transitionDuration), '0.12s');

      // Motor läuft: Lüfterrad dreht, Drehrichtung steht als Text da.
      await motor.locator('text', { hasText: 'Läuft' }).waitFor();
      assert.match(await motor.locator('title').textContent() ?? '', /M1 · .* · läuft · Rechtslauf/);
      assert.equal(await plan.getByText('Rechtslauf', { exact: true }).first().isVisible(), true);
      // Die Minuterie zeichnet das SVG neu. Die Prüfung sucht das aktuelle Rad bei jedem Versuch.
      await page.waitForFunction(bewegungReduziert => {
        const rad = document.querySelector('.ta-gehaeuse[aria-label^="M1 ·"] .ta-laeufer.ta-laeuft');
        if (!rad) return false;
        const animationen = rad.getAnimations();
        if (bewegungReduziert) return getComputedStyle(rad).animationName === 'none' && animationen.length === 0;
        return animationen.some(animation => animation.playState === 'running' && Number(animation.currentTime) > 0);
      }, reduziert);

      if (bilder) await page.evaluate(() => document.querySelector('.ta-plan')?.scrollIntoView({ block: 'center' }));
      await bild('Nachher');
      assert.deepEqual(fehler, []);
      await context.close();
    }
  }
} finally {
  await browser.close();
}
