import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-aderkennzeichen.test/';
const bilder = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const handy of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: handy ? 390 : 1520, height: handy ? 950 : 1280 }, deviceScaleFactor: handy ? 2 : 1,
      isMobile: handy, hasTouch: handy, acceptDownloads: true, serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const req = route.request();
      return req.isNavigationRequest() && req.url() === ursprung ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    const werkstatt = page.locator('.ta-labor');
    const klick = (name: string) => werkstattKlick(werkstatt, name, handy);
    const dialog = page.getByRole('dialog');
    const plan = werkstatt.locator('.ta-bild .ta-plan');
    const inspektor = werkstatt.locator('.ta-inspektor');
    const menue = werkstatt.locator('.ta-projektmenue summary');
    const waehle = async (art: string) => {
      await klick('Aderkennzeichen ändern');
      await dialog.getByLabel('Aderkennzeichen').selectOption(art);
      await dialog.getByRole('button', { name: 'Aderkennzeichen speichern' }).click();
      await dialog.waitFor({ state: 'hidden' });
    };
    await klick('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await context.setOffline(true);
    const etikett = (zeichen: string) => plan.locator('.ta-aderetiketten [data-leiter="' + zeichen + '"]');
    for (const zeichen of ['L1', 'L2', 'L3', 'PE']) await etikett(zeichen).waitFor();
    const aktiv = await plan.locator('.ta-ader.aktiv').count();
    await klick('Aderkennzeichen');
    assert.equal(await plan.locator('.ta-aderetiketten [data-leiter]').count(), 0);
    assert.equal(await plan.locator('.ta-ader.aktiv').count(), aktiv);
    await klick('Aderkennzeichen');
    await etikett('L2').waitFor();
    if (bilder && !handy) {
      const offline = page.locator('#offline-streifen button[data-a="zu"]');
      if (await offline.isVisible()) await offline.click();
      await page.evaluate(() => document.getElementById('scroll')?.scrollTo(0, 0));
      await page.screenshot({ path: join(bilder, 'Redion-Aderkennzeichen-Stromlaufschema.png'), animations: 'disabled' });
    }

    await klick('Verdrahtung');
    const filter = werkstatt.getByRole('group', { name: 'Adern nach Kennzeichen filtern' });
    const zeilen = werkstatt.getByRole('table').locator('tbody tr');
    await filter.getByRole('button', { name: 'L2', exact: true }).click();
    assert.equal(await zeilen.count(), 1);
    if (handy) {
      const ansicht = werkstatt.locator('.ta-tabelle');
      assert.ok(await ansicht.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      if (bilder) {
        const offline = page.locator('#offline-streifen button[data-a="zu"]');
        if (await offline.isVisible()) await offline.click();
        await filter.evaluate(el => el.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: join(bilder, 'Redion-Aderliste-Handy.png'), animations: 'disabled' });
      }
    }
    await klick('Ader 2');
    assert.match(await inspektor.locator('.ta-aderart').innerText(), /L2\s+Automatisch/);
    await klick('Ader 2 umfärben');
    await dialog.getByRole('radio', { name: 'Schwarz' }).check();
    const kachel = dialog.getByRole('radio', { name: 'Schwarz' }).locator('..');
    assert.equal(await kachel.locator('b').isVisible(), true);
    assert.ok((await kachel.boundingBox())!.height >= 44);
    if (bilder) await dialog.screenshot({ path: join(bilder, 'Aderfarben-' + (handy ? 'Handy' : 'Desktop') + '.png') });
    await dialog.getByRole('button', { name: 'Farbe übernehmen' }).click();
    assert.match(await zeilen.innerText(), /Schwarz/);
    await waehle('Steuer');
    assert.match(await inspektor.locator('.ta-aderart').innerText(), /Steuer\s+Manuell/);
    assert.equal(await inspektor.locator('.ta-leitermarke').innerText(), 'Steuer');
    assert.equal(await zeilen.count(), 6);
    await klick('Rückgängig');
    await klick('Ader 2');
    assert.equal(await inspektor.locator('.ta-leitermarke').innerText(), 'L2');
    await klick('Wiederholen');
    await filter.getByRole('button', { name: 'Steuer', exact: true }).click();
    assert.equal(await zeilen.count(), 1);
    await filter.getByRole('button', { name: 'Alle Adern' }).click();
    const auswahlWerkzeuge = werkstatt.getByRole('group', { name: 'Adern gemeinsam bearbeiten' });
    await auswahlWerkzeuge.getByRole('button', { name: 'Adern auswählen' }).click();
    for (const id of [4, 5]) {
      await werkstatt.getByRole('checkbox', { name: 'Ader ' + id + ' auswählen', exact: true }).click();
    }
    await auswahlWerkzeuge.getByText('2 ausgewählt', { exact: true }).waitFor();
    await auswahlWerkzeuge.getByRole('button', { name: 'Farbe ändern', exact: true }).click();
    await dialog.getByRole('radio', { name: 'Violett' }).check();
    await dialog.getByRole('button', { name: 'Farbe übernehmen' }).click();
    const aderZeile = (id: number) => werkstatt.getByRole('table').locator(`tr[data-ader="a${id}"]`);
    for (const id of [4, 5]) assert.match(await aderZeile(id).innerText(), /Violett/);
    await auswahlWerkzeuge.getByRole('button', { name: 'Kennzeichen ändern', exact: true }).click();
    await dialog.getByLabel('Aderkennzeichen').selectOption('Steuer');
    await dialog.getByRole('button', { name: 'Aderkennzeichen speichern' }).click();
    for (const id of [4, 5]) await aderZeile(id).getByText('Steuer', { exact: true }).waitFor();
    await klick('Rückgängig');
    await klick('Rückgängig');
    assert.equal(await zeilen.filter({ hasText: 'Violett' }).count(), 0);
    assert.equal(await zeilen.getByText('Steuer', { exact: true }).count(), 1);
    await auswahlWerkzeuge.getByRole('button', { name: 'Adern auswählen' }).click();
    await klick('Ader 3');
    await waehle('leer');
    assert.equal(await inspektor.locator('.ta-leitermarke').count(), 0);
    await klick('Stromlaufschema');
    assert.equal(await plan.locator('.ta-ader.aktiv').count(), aktiv);
    await etikett('Steuer').waitFor();
    assert.equal(await etikett('L3').count(), 0);

    await menue.click();
    const [projektDatei] = await Promise.all([page.waitForEvent('download'), klick('Projekt exportieren')]);
    const bytes = await readFile((await projektDatei.path())!);
    const datei = JSON.parse(bytes.toString());
    assert.equal(datei.projekt.adern.find((a: { id: string }) => a.id === 'a2').kennzeichen, 'Steuer');
    assert.equal(datei.projekt.adern.find((a: { id: string }) => a.id === 'a3').kennzeichen, null);
    assert.equal(datei.projekt.adern.find((a: { id: string }) => a.id === 'a2').farbe, 'Schwarz');
    await werkstatt.locator('input[data-feld=import]').setInputFiles({
      name: 'Drehstrom.redion-elektro', mimeType: 'application/json', buffer: bytes
    });
    await werkstatt.getByRole('status').getByText('Projekt als neue Kopie importiert.').waitFor();
    await etikett('Steuer').waitFor();
    assert.equal(await etikett('L3').count(), 0);
    const isolation = (id: string) => plan.locator('.ta-ader[data-id="' + id + '"] .ta-isolation');
    await isolation('a2').waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const aktiveAder = plan.locator('.ta-ader.aktiv[data-id="a2"]');
    assert.match(await aktiveAder.getAttribute('aria-label') ?? '', /Schwarz · Strom fliesst/);
    const muster = await aktiveAder.locator('.ta-fluss').last().evaluate(el => {
      const stil = getComputedStyle(el);
      return { animation: stil.animationName, striche: stil.strokeDasharray };
    });
    assert.equal(muster.animation, 'none');
    assert.notEqual(muster.striche, 'none');
    await klick('Aderfarbe für neue Adern: Automatisch');
    await dialog.getByRole('radio', { name: 'Violett' }).check();
    await dialog.getByRole('button', { name: 'Farbe übernehmen' }).click();
    assert.match(await werkstatt.getByRole('button', { name: 'Aderfarbe für neue Adern: Violett' }).innerText(), /Violett/);
    for (const pin of ['M1:W2', 'M1:V2']) await plan.locator('.ta-pin[data-id="' + pin + '"]').press('Enter');
    await isolation('a7').waitFor({ state: 'attached' });
    assert.equal(await isolation('a7').locator('path').last().getAttribute('stroke'), '#b684d9');
    await klick('Verdrahtung');
    assert.match(await zeilen.last().innerText(), /Violett/);
    await klick('Stromlaufschema');
    if (!handy) {
      if (bilder) await plan.screenshot({ path: join(bilder, 'Farbige-Adern-im-Plan.png') });
      await menue.click();
      const [pdf] = await Promise.all([page.waitForEvent('download'), klick('Plan als PDF speichern')]);
      assert.equal((await readFile((await pdf.path())!)).subarray(0, 5).toString(), '%PDF-');
    }
    await klick('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('verteilung');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await etikett('N').first().waitFor();
    assert.deepEqual(fehler, []);
    console.log((handy ? 'Handy' : 'Desktop') + ': Ableitung, Filter, manuelle Kennzeichnung, Verlauf, Export und Import geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
