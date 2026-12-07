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
    const planstatus = labor.locator('.ta-planstatus');
    const planmeldung = planstatus.getByRole('status');
    const aufgabe = labor.getByRole('combobox', { name: 'Aufgabe', exact: true, includeHidden: true });
    const bild = async (name: string) => {
      if (!screenshots) return;
      const offlineHinweis = page.locator('#offline-streifen button[data-a="zu"]');
      if (await offlineHinweis.isVisible()) await offlineHinweis.click();
      await page.evaluate(() => document.getElementById('scroll')?.scrollTo(0, 0));
      await page.screenshot({
        path: join(screenshots, `Redion-${name}-${mobil ? 'Handy' : 'Desktop'}.png`),
        animations: 'disabled'
      });
    };

    await werkstattProjektwahl(labor, aufgabe, 'zeit');
    await klick('Simulation pausieren');
    await labor.locator('.ta-stromknopf').getByText('Pausiert', { exact: true }).waitFor();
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
    await labor.locator('.ta-stromknopf').getByText('Strom aus', { exact: true }).waitFor();
    assert.equal(await plan.locator('.ta-ader.potential, .ta-ader.aktiv').count(), 0);

    await klick('Beispiel öffnen');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await planstatus.isVisible(), false);
    await klick('Plan einpassen');
    assert.equal(await labor.locator('.ta-bild').getAttribute('data-eingepasst'), 'true');
    const rahmen = await plan.getAttribute('viewBox');
    assert.notEqual(rahmen, '0 0 820 490');
    const faktor = await plan.evaluate(el => {
      const svg = el as SVGSVGElement;
      return svg.getScreenCTM()!.a / (svg.parentElement!.clientWidth / 820);
    });
    if (mobil) assert.ok(faktor >= 1.8, 'Die eingepasste Schaltung bleibt zu klein: ' + faktor);
    await inspektor.getByRole('button', { name: 'M1', exact: true }).click();
    await planmeldung.getByText('Stromweg · M1').waitFor();
    assert.equal(await plan.locator('.ta-ader.aktiv:not(.abgeblendet)').count(), 5);
    assert.ok(await plan.locator('.ta-ader.abgeblendet').count() > 0);
    await klick('Auswahl aufheben');
    assert.equal(await planstatus.isVisible(), false);
    assert.equal(await plan.locator('.ta-ader.abgeblendet').count(), 0);
    await klick('Stromweg für M1');
    await planmeldung.getByText('Stromweg · M1').waitFor();
    assert.equal(await plan.locator('.ta-ader.aktiv:not(.abgeblendet)').count(), 5);
    await klick('Versorgung ausschalten');
    await planmeldung.getByText('Versorgung ist ausgeschaltet.', { exact: true }).waitFor();
    assert.equal(await plan.locator('.ta-ader.aktiv').count(), 0);
    await klick('Versorgung einschalten');
    await klick('Auswahl aufheben');
    const leiter = plan.locator('.ta-ader[data-id="a1"]');
    await leiter.press('Enter');
    await plan.locator('.ta-ader.markiert .ta-aderauswahl').waitFor();
    await planmeldung.getByText('Ader 1 · L1', { exact: true }).waitFor();
    await planmeldung.getByText('Strom fliesst', { exact: true }).waitFor();
    assert.equal(await plan.locator('.ta-plan-messung text').count(), 0);
    await planmeldung.getByText(/3[.,]83\s*A/).waitFor();
    if (!mobil) await bild('Schaltung-Eingepasst');
    await klick('Versorgung ausschalten');
    await planmeldung.getByText(/Kein Stromfluss/).waitFor();
    await planmeldung.getByText(/^0\s*A$/).waitFor();
    await klick('Versorgung einschalten');
    await klick('Spannung messen');
    assert.equal(await labor.getByRole('button', { name: 'Bauteil hinzufügen', exact: true }).count(), 0);
    assert.equal(await labor.locator('.ta-werkzeuggruppe').getByRole('button', { name: 'Durchgang prüfen', exact: true }).isVisible(), true);
    await planmeldung.getByText('Erste Klemme wählen').waitFor();
    const klemme = (id: string) => plan.locator('.ta-pin[data-id="' + id + '"]');
    const planKante = () => plan.evaluate(el => el.getBoundingClientRect().top
      - el.closest('.ta-haupt')!.getBoundingClientRect().top);
    const position = await planKante();
    if (mobil) await klemme('M1:U1').tap();
    else await klemme('M1:U1').press('Enter');
    await planmeldung.getByText(/Zweite Klemme wählen/).waitFor();
    assert.equal(await planKante(), position);
    if (mobil) await klemme('M1:U2').tap();
    else await klemme('M1:U2').press('Enter');
    await plan.locator('.ta-plan-messung .ta-messleitung-rot').waitFor();
    assert.equal(await plan.locator('.ta-plan-messung text').count(), 0);
    await planmeldung.getByText(/230(?:[.,]\d+)?\s*V/).waitFor();
    assert.equal(await planKante(), position);
    await klick('Geräteansicht');
    await planmeldung.getByText(/230(?:[.,]\d+)?\s*V/).waitFor();
    await klick('Stromlaufschema');
    assert.equal(await plan.getAttribute('viewBox'), rahmen);
    await bild('Schaltung-Messen');
    await klick('Messpunkte zurücksetzen');
    await planmeldung.getByText('Erste Klemme wählen').waitFor();
    assert.equal(await plan.locator('.ta-plan-messung').count(), 0);
    await klick('Durchgang prüfen');
    await planmeldung.getByText('Strom ausschalten', { exact: true }).waitFor();
    await klick('Versorgung ausschalten');
    await klemme('G1:L1').press('Enter');
    await klemme('M1:U1').press('Enter');
    await planmeldung.getByText('Durchgang', { exact: true }).waitFor();
    await klick('Versorgung einschalten');
    await klick('Ganze Zeichenfläche');
    assert.equal(await plan.getAttribute('viewBox'), '0 0 820 490');
    await klick('Fehlersuche bearbeiten');
    await dialog.getByLabel('Aufgabenstellung').fill('Finde die offene Phase.');
    await dialog.getByRole('button', { name: 'Fehlersuche speichern' }).click();
    await klick('Fehlersuche als Lernkopie öffnen');
    assert.equal(await plan.locator('.ta-ader.fehler').count(), 0);
    await klick('Hinweis im Plan zeigen');
    await plan.locator('.ta-ader.fehler[data-id="a2"]').waitFor();
    await klick('Hinweis ausblenden');
    assert.equal(await plan.locator('.ta-ader.fehler').count(), 0);

    await klick('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('motorMinuterie');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await klick('Stromweg für M1');
    await planmeldung.getByRole('button', { name: /Offener Kontakt.*Q1/ }).click();
    assert.equal(await plan.locator('.ta-symbol[data-teil="Q1k1"]').evaluate(el => el === document.activeElement), true);
    await klick('Einzelschritt +1 s');
    await klick('Bedienen');
    await plan.locator('.ta-symbol[data-teil="S1"]').press('Enter');
    await klick('Schaltfolge');
    const zeitpunkt = labor.getByRole('slider', { name: 'Zeitmarker' });
    const motorzeit = labor.locator('.ta-zeitstand [data-spur="M1"]');
    await motorzeit.getByText('M1: läuft', { exact: true }).waitFor();
    await zeitpunkt.press('Home');
    await motorzeit.getByText('M1: steht', { exact: true }).waitFor();
    assert.ok(await plan.locator('.ta-ader.aktiv').count(), 'Zeitpunkt darf den laufenden Stromkreis nicht verändern');
    await zeitpunkt.press('Shift+ArrowRight');
    await motorzeit.getByText('M1: läuft', { exact: true }).waitFor();
    await klick('Zur Live-Zeit');
    await labor.locator('.ta-zeitstand strong').getByText(/^Live/).waitFor();
    await bild('Motor-Minuterie-Schaltfolge');
    assert.deepEqual(fehler, []);
    console.log((mobil ? 'Handy' : 'Desktop') + ': Aderstrom, Spannung, Pfad, Simulationszeit und optionaler Hinweis offline geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
