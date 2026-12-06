import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-ausbau.test/';
const bilder = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const mobil of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: mobil ? 390 : 1440, height: 940 },
      isMobile: mobil, hasTouch: mobil, acceptDownloads: true, serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const request = route.request();
      return request.isNavigationRequest() && request.url() === url
        ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(13000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    const labor = page.locator('.ta-labor');
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const projektClick = async (name: string) => {
      const summary = labor.locator('.ta-projektmenue summary');
      if (mobil) await summary.tap();
      else await summary.click();
      await click(name);
    };
    const dialog = page.getByRole('dialog');
    const graph = page.locator('.ta-bild svg');
    const svgKlick = async (x: number, y: number) => {
      const p = await graph.evaluate((svg, [x, y]) => {
        svg.scrollIntoView({ block: 'center', inline: 'start' });
        const p = new DOMPoint(x, y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
        return { x: p.x, y: p.y, inPlan: !!document.elementFromPoint(p.x, p.y)?.closest('.ta-plan') };
      }, [x, y]);
      assert.equal(p.inPlan, true, 'Zeichenpunkt liegt ausserhalb des sichtbaren Plans: ' + JSON.stringify(p));
      if (mobil) await page.touchscreen.tap(p.x, p.y);
      else await page.mouse.click(p.x, p.y);
    };
    const status = (text: string | RegExp) => labor.locator('.ta-meldung').getByText(text).waitFor();

    await page.goto(url + '#elektro-werkstatt');
    await labor.waitFor();
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);
    await click('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('motor');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await labor.getByRole('heading', { name: 'Wechselstrommotor mit Schütz' }).waitFor();

    const s1 = graph.locator('.ta-symbol[data-id="S1"]');
    const vorher = await s1.getAttribute('transform');
    const pfad = graph.locator('.ta-ader[data-id="a2"] .ta-aderlinie');
    const altesD = await pfad.getAttribute('d');
    const ziehen = async (objekt: import('playwright').Locator) => {
      const ab = await objekt.evaluate(el => {
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const box = el.getBoundingClientRect();
        const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
        return { x, y, sichtbar: document.elementsFromPoint(x, y).includes(el) };
      });
      assert.equal(ab.sichtbar, true, 'Der Start des Ziehens liegt ausserhalb des sichtbaren Plans.');
      const start = { x: ab.x, y: ab.y };
      if (mobil) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: ab.x + 34, y: ab.y + 30 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: ab.x + 58, y: ab.y + 55 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.detach();
      } else {
        await page.mouse.move(ab.x, ab.y);
        await page.mouse.down();
        await page.mouse.move(ab.x + 58, ab.y + 55, { steps: 6 });
        await page.mouse.up();
      }
    };
    await ziehen(s1.locator('rect'));
    assert.notEqual(await s1.getAttribute('transform'), vorher);
    assert.notEqual(await pfad.getAttribute('d'), altesD);
    await click('Rückgängig');
    assert.equal(await s1.getAttribute('transform'), vorher);
    await click('Wiederholen');
    assert.notEqual(await s1.getAttribute('transform'), vorher);

    await click('Aktuelle Verdrahtung prüfen');
    await status(/3 von 3 Prüffällen erfüllt/);
    assert.equal(await labor.locator('.ta-pruefbericht li').count(), 3);
    await click('Prüffall hinzufügen');
    await dialog.getByLabel('Name des Prüffalls').fill('Schütz fällt ab');
    await dialog.getByLabel('Zu prüfender Melder').selectOption('M1');
    await dialog.getByLabel('Erwarteter Zustand').selectOption('0');
    await dialog.getByRole('button', { name: 'Vorlaufschritt hinzufügen' }).click();
    await dialog.locator('[data-nr="0"] input[type="checkbox"]').check();
    await dialog.getByRole('button', { name: 'Aufgabe speichern' }).click();
    await click('Aktuelle Verdrahtung prüfen');
    await status(/4 von 4 Prüffällen erfüllt/);
    await labor.locator('.ta-pruefbericht li').getByText('Schütz fällt ab', { exact: true }).waitFor();

    await click('Durchgang prüfen');
    await labor.getByText('Schalte zuerst die Versorgung aus.').waitFor();
    await click('Versorgung ausschalten');
    const inspektor = labor.locator('.ta-inspektor');
    await inspektor.getByRole('button', { name: 'G1', exact: true }).click();
    await inspektor.locator('button[data-id="G1:N"]').click();
    await inspektor.getByRole('button', { name: 'M1', exact: true }).click();
    await inspektor.locator('button[data-id="M1:U2"]').click();
    await labor.locator('.ta-planmeldung').getByText('Durchgang', { exact: true }).waitFor();
    await click('Versorgung einschalten');
    await click('Verdrahten');
    await inspektor.getByRole('button', { name: 'M1', exact: true }).click();
    await inspektor.getByRole('button', { name: 'Am offenen Kontakt messen' }).click();
    assert.match((await labor.locator('.ta-planmeldung .ta-wert').textContent())!, /24\s*V/);

    await click('Geräteansicht');
    if (mobil) await click('Plan einpassen');
    const schalter = graph.locator('.ta-frontbedienung[data-id="S1"]');
    const wippe = schalter.locator('.ta-front-wippe');
    assert.equal(await schalter.getAttribute('aria-pressed'), 'false');
    if (mobil) await wippe.tap();
    else await wippe.click();
    assert.equal(await schalter.getAttribute('aria-pressed'), 'true');
    await labor.locator('.ta-signale').getByText('M1 · Wechselstrommotor in Betrieb').waitFor();
    assert.ok(await graph.locator('.ta-ader.aktiv').count() > 0);
    if (bilder) {
      const offline = page.locator('#offline-streifen button[data-a="zu"]');
      if (await offline.isVisible()) await offline.click();
      await page.evaluate(() => document.getElementById('scroll')?.scrollTo(0, 0));
      await page.screenshot({ path: join(bilder, `Redion-Geraete-Bedienen-${mobil ? 'Handy' : 'Desktop'}.png`), animations: 'disabled' });
    }
    await schalter.press('Enter');
    await labor.locator('.ta-signale').getByText('M1 · Wechselstrommotor aus').waitFor();
    assert.equal(await schalter.getAttribute('aria-pressed'), 'false');
    assert.ok(await schalter.evaluate(el => document.activeElement === el));
    await schalter.press('Space');
    await labor.locator('.ta-signale').getByText('M1 · Wechselstrommotor in Betrieb').waitFor();
    await click('Anschlussseite');
    assert.equal(await schalter.count(), 0);
    await click('Gerätefront');
    assert.equal(await schalter.getAttribute('aria-pressed'), 'true');
    await click('Verdrahtung');
    await click('Ader 7');
    await click('Amperemeter in Ader einsetzen');
    await status('Amperemeter in Reihe eingesetzt.');
    assert.match((await inspektor.locator('.ta-wert').textContent())!, /mA/);
    await click('Rückgängig');
    await click('Stromlaufschema');

    await graph.locator('.ta-ader[data-id="a2"]').focus();
    await page.keyboard.press('Enter');
    await click('Knickpunkt setzen');
    await graph.scrollIntoViewIfNeeded();
    await svgKlick(190, 230);
    await graph.locator('.ta-knick').first().waitFor();

    await click('Grundriss');
    const ort = graph.locator('.ta-ort[data-id="S1"]');
    const alterOrt = await ort.getAttribute('transform');
    await ziehen(ort.locator('circle'));
    assert.notEqual(await ort.getAttribute('transform'), alterOrt);
    for (const [werkzeug, y] of [['Wand', 210], ['Tür', 210], ['Masslinie', 300]] as const) {
      await click(werkzeug);
      await graph.scrollIntoViewIfNeeded();
      await svgKlick(105, y);
      await svgKlick(280, y);
      if (werkzeug === 'Masslinie') {
        await dialog.getByLabel('Mass mit Einheit').fill('3,20 m');
        await dialog.getByRole('button', { name: 'Mass übernehmen' }).click();
      }
    }
    await graph.getByText('3,20 m').waitFor();
    assert.ok(await graph.locator('.ta-tueroeffnung').count());
    await click('Geräteansicht');
    for (const [werkzeug, y] of [['Hutschiene', 170], ['Kabelkanal', 270]] as const) {
      await click(werkzeug);
      await graph.scrollIntoViewIfNeeded();
      await svgKlick(105, y);
      await svgKlick(280, y);
    }
    assert.equal(await graph.locator('.ta-tragschiene').count(), 1);
    assert.equal(await graph.locator('.ta-kabelkanal').count(), 1);
    await click('Bauteil hinzufügen');
    await dialog.getByLabel('Bauteil', { exact: true }).selectOption('reihenklemme');
    await dialog.getByRole('button', { name: 'Einsetzen' }).click();
    await click('Geräteansicht');
    await graph.locator('.ta-reihenklemme[data-id="X1"]').waitFor();
    assert.equal(await graph.locator('.ta-pin[data-id^="X1:"]').count(), 2);
    const klemme = graph.locator('.ta-reihenklemme[data-id="X1"]');
    const alteKlemmenposition = await klemme.getAttribute('transform');
    await ziehen(klemme.locator('rect'));
    assert.notEqual(await klemme.getAttribute('transform'), alteKlemmenposition);

    const [pdf] = await Promise.all([page.waitForEvent('download'), projektClick('Plan als PDF speichern')]);
    assert.match(pdf.suggestedFilename(), /\.pdf$/);
    const bytes = await readFile((await pdf.path())!);
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    await click('Grundriss');
    await click('PDF-Grundriss laden');
    await dialog.getByLabel('PDF-Datei', { exact: true }).setInputFiles({ name: 'Lokal.pdf', mimeType: 'application/pdf', buffer: bytes });
    await dialog.getByLabel('Seite', { exact: true }).fill('2');
    await dialog.getByRole('button', { name: 'Grundriss übernehmen' }).click();
    await status(/PDF-Seite 2 als Hintergrund übernommen/);
    assert.match((await graph.locator('.ta-planhintergrund').getAttribute('href'))!, /^data:image\//);

    if (!mobil && process.env.REDION_PRUEF_PDF) await pdf.saveAs(process.env.REDION_PRUEF_PDF);
    if (!mobil && process.env.REDION_PRUEF_LEHRMITTEL) {
      await click('PDF-Grundriss laden');
      await dialog.getByLabel('PDF-Datei', { exact: true }).setInputFiles(process.env.REDION_PRUEF_LEHRMITTEL);
      await dialog.getByRole('button', { name: 'Grundriss übernehmen' }).click();
      await status(/PDF-Seite 1 als Hintergrund übernommen/);
    }
    assert.deepEqual(fehler, []);
    await context.close();
    console.log((mobil ? 'Touch' : 'Maus') + ': Aderwege, Messungen, Schrank, Lernprüfung und PDF offline geprüft.');
  }
} finally {
  await browser.close();
}
