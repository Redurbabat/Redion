import { werkstattKlick, werkstattProjektwahl } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-stromweg.test/';
const screenshots = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const mobil of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: mobil ? 390 : 1440, height: mobil ? 950 : 1150 },
      deviceScaleFactor: mobil ? 2 : 1, isMobile: mobil, hasTouch: mobil, serviceWorkers: 'block'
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
    const labor = page.locator('.ta-labor');
    const klick = (name: string) => werkstattKlick(labor, name, mobil);
    const plan = labor.locator('.ta-plan');
    const inspektor = labor.locator('.ta-inspektor');
    const aufgabe = labor.getByRole('combobox', { name: 'Aufgabe', exact: true, includeHidden: true });

    await werkstattProjektwahl(labor, aufgabe, 'zeit');
    await klick('Simulation pausieren');
    await klick('65 °C');
    const uhr = labor.locator('#ta-zeitstand');
    assert.match(await uhr.innerText(), /^0 \/ 180 s/);
    assert.ok(await plan.locator('.ta-ader.potential').count() > 0);
    assert.ok(await plan.locator('.ta-ader.aktiv').count() > 0);
    await page.clock.runFor(1800);
    assert.match(await uhr.innerText(), /^0 \/ 180 s/);
    await klick('Einzelschritt +1 s');
    assert.match(await uhr.innerText(), /^1 \/ 180 s/);
    assert.equal(await plan.getAttribute('data-pausiert'), 'true');
    await klick('Simulation fortsetzen');
    await page.clock.runFor(1600);
    assert.ok(Number((await uhr.innerText()).split(' ')[0]) >= 2);
    await klick('Versorgung ausschalten');
    assert.equal(await plan.locator('.ta-ader.potential, .ta-ader.aktiv').count(), 0);

    await klick('Beispiel öffnen');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await inspektor.getByRole('button', { name: 'M1', exact: true }).click();
    await labor.getByText('Stromweg · M1').waitFor();
    assert.equal(await plan.locator('.ta-ader.aktiv:not(.abgeblendet)').count(), 5);
    assert.ok(await plan.locator('.ta-ader.abgeblendet').count() > 0);
    const leiter = plan.locator('.ta-ader[data-id="a1"]');
    await leiter.press('Enter');
    await plan.locator('.ta-aderwert').getByText(/3[.,]83\s*A/).waitFor();
    await klick('M1');
    await klick('Wicklung U messen');
    await plan.locator('.ta-spannungswert').getByText(/230(?:[.,]\d+)?\s*V/).waitFor();
    if (screenshots) {
      const offlineHinweis = page.locator('#offline-streifen button[data-a="zu"]');
      if (await offlineHinweis.isVisible()) await offlineHinweis.click();
      if (mobil) {
        await klick('Plan einpassen');
        await labor.locator('.ta-ansichten').evaluate(el => {
          const scroll = document.getElementById('scroll')!;
          scroll.scrollTop = 0;
          scroll.scrollTop = el.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 7;
        });
      } else {
        await page.evaluate(() => document.getElementById('scroll')?.scrollTo(0, 0));
      }
      await page.screenshot({
        path: join(screenshots, mobil ? 'Redion-Stromfluss-Handy.png' : 'Redion-Stromfluss-Desktop.png'),
        animations: 'disabled'
      });
    }
    await klick('Fehlersuche bearbeiten');
    await dialog.getByLabel('Aufgabenstellung').fill('Finde die offene Phase.');
    await dialog.getByRole('button', { name: 'Fehlersuche speichern' }).click();
    await klick('Fehlersuche als Lernkopie öffnen');
    assert.equal(await plan.locator('.ta-ader.fehler').count(), 0);
    await klick('Hinweis im Plan zeigen');
    await plan.locator('.ta-ader.fehler[data-id="a2"]').waitFor();
    await klick('Hinweis ausblenden');
    assert.equal(await plan.locator('.ta-ader.fehler').count(), 0);
    assert.deepEqual(fehler, []);
    console.log((mobil ? 'Handy' : 'Desktop') + ': Aderstrom, Spannung, Pfad, Simulationszeit und optionaler Hinweis offline geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
