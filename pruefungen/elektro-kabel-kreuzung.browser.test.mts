import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-kabel-kreuzung.test/';
const bilder = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const handy of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: handy ? 390 : 1366, height: handy ? 844 : 960 }, deviceScaleFactor: 1,
      isMobile: handy, hasTouch: handy, serviceWorkers: 'block'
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
    await context.setOffline(true);
    const labor = page.locator('.ta-labor');
    const klick = (name: string) => werkstattKlick(labor, name, handy);
    const dialog = page.getByRole('dialog');
    const inspektor = labor.locator('.ta-inspektor');
    const plan = () => labor.locator('.ta-bild .ta-plan');
    const kabelWert = async (name: string) => (await inspektor.getByRole('combobox', { name: 'Kabel', exact: true })
      .locator('option', { hasText: name + ' ·' }).getAttribute('value'))!;
    const modus = handy ? '390 px' : '1366 px';

    await klick('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('verteilung');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await plan().locator('.ta-pin[data-id="J1"] .ta-verbindungspunkt').waitFor();

    // (a) Verbindungspunkte: an jedem Abzweig, nie an einer reinen Kreuzung.
    const punkte = await plan().evaluate(svg => {
      const mitte = (g: Element) => {
        const d = g.querySelector('.ta-kreuzungsabstand')!.getAttribute('d')!;
        const [, x, y, richtung] = d.match(/^M([-\d.]+) ([-\d.]+)([vh])10$/)!;
        return richtung === 'v' ? [Number(x), Number(y) + 5] : [Number(x) + 5, Number(y)];
      };
      const kreuzungen = [...svg.querySelectorAll('.ta-kreuzung')].map(mitte);
      const verbunden = [...svg.querySelectorAll('.ta-verbindungspunkt')].map(p => {
        const [, x, y] = p.parentElement!.getAttribute('transform')!.match(/translate\(([-\d.]+) ([-\d.]+)\)/)!;
        return { id: p.parentElement!.dataset.id, x: Number(x), y: Number(y) };
      });
      return {
        kreuzungen: kreuzungen.length,
        aufKreuzung: verbunden.filter(v => kreuzungen.some(([x, y]) => Math.abs(x! - v.x) < 0.5 && Math.abs(y! - v.y) < 0.5)).length,
        abzweige: verbunden.filter(v => v.id?.startsWith('J')).map(v => v.id)
      };
    });
    assert.ok(punkte.kreuzungen >= 1, modus + ': Die Beispielschaltung hat keine Kreuzung zum Prüfen.');
    assert.equal(punkte.aufKreuzung, 0, modus + ': Eine reine Kreuzung hat einen Verbindungspunkt.');
    assert.ok(punkte.abzweige.includes('J1'), modus + ': Der Abzweig J1 hat keinen Verbindungspunkt.');

    // (a) Druck: Abstand weiss, Adern ohne Farbe schwarz, Punkte schwarz; eine farbige Ader behält ihre Farbe.
    await klick('Verdrahtung');
    await klick('Ader 2');
    await klick('Ader 2 umfärben');
    await dialog.getByRole('radio', { name: 'Rot' }).check();
    await dialog.getByRole('button', { name: 'Farbe übernehmen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await klick('Stromlaufschema');
    await page.emulateMedia({ media: 'print', colorScheme: 'light' });
    const druck = await plan().evaluate(svg => {
      const stil = (el: Element | null) => getComputedStyle(el!);
      const ohneFarbe = svg.querySelector('.ta-ader:not(:has(.ta-isolation)) .ta-aderlinie');
      const kreuzungOhneFarbe = svg.querySelector('.ta-kreuzung:not(:has(.ta-isolation)) .ta-aderlinie');
      const farbig = svg.querySelector('.ta-ader[data-id="a2"] .ta-isolation path[stroke="#e65b57"]');
      return {
        abstand: stil(svg.querySelector('.ta-kreuzungsabstand')).stroke,
        ader: stil(ohneFarbe).stroke,
        kreuzungsAder: kreuzungOhneFarbe ? stil(kreuzungOhneFarbe).stroke : 'rgb(0, 0, 0)',
        punkt: stil(svg.querySelector('.ta-verbindungspunkt')).fill,
        farbeSichtbar: !!farbig && stil(farbig).display !== 'none' ? stil(farbig).stroke : 'fehlt',
        farbeSeele: stil(svg.querySelector('.ta-ader[data-id="a2"] .ta-aderlinie')).stroke
      };
    });
    assert.equal(druck.abstand, 'rgb(255, 255, 255)', modus + ': Der Abstand ist im Druck nicht weiss.');
    assert.equal(druck.ader, 'rgb(0, 0, 0)', modus + ': Adern ohne Farbe sind im Druck nicht schwarz.');
    assert.equal(druck.kreuzungsAder, 'rgb(0, 0, 0)', modus + ': Kreuzende Adern ohne Farbe sind im Druck nicht schwarz.');
    assert.equal(druck.punkt, 'rgb(0, 0, 0)', modus + ': Verbindungspunkte sind im Druck nicht schwarz.');
    assert.equal(druck.farbeSichtbar, 'rgb(230, 91, 87)', modus + ': Die Aderfarbe bleibt im Druck nicht erhalten.');
    assert.equal(druck.farbeSeele, 'none', modus + ': Die schwarze Seele liegt im Druck über der farbigen Ader.');
    if (bilder) await plan().screenshot({ path: join(bilder, 'Redion-Kreuzung-Druck-' + (handy ? '390' : '1366') + '.png'), animations: 'disabled' });
    await page.emulateMedia({ media: 'screen' });

    // (b) Kabel benennen, Adern zuordnen, Etikett an beiden Enden.
    await klick('Installationsplan');
    await klick('Kabelweg zeichnen');
    await klick('G1');
    await klick('P1');
    const letzter = labor.locator('.ta-kabelliste li').last();
    await letzter.waitFor();
    const vorgabe = (await letzter.locator('b').innerText()).trim();
    assert.match(vorgabe, /^W\d+$/, 'Vorgabe-Name ist nicht W + Nummer: ' + vorgabe);
    // Ein Klick auf die Strecke zeigt das Kabel und seine Adern.
    await labor.locator('.ta-grundriss .ta-kabeltreffer').last().dispatchEvent('click');
    await labor.locator('.ta-kabelliste li.markiert').waitFor();
    await klick('Kabel benennen: ' + vorgabe);
    await dialog.getByLabel('Bezeichnung').fill('W7');
    await dialog.getByRole('button', { name: 'Name speichern' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await labor.locator('.ta-kabelliste li').last().locator('b', { hasText: 'W7' }).waitFor();

    await klick('Verdrahtung');
    for (const ader of ['Ader 2', 'Ader 3']) {
      await klick(ader);
      await inspektor.getByRole('combobox', { name: 'Kabel', exact: true }).selectOption(await kabelWert('W7'));
      await labor.locator(`tr[data-ader="a${ader.slice(-1)}"]`).getByText('W7', { exact: true }).waitFor();
    }
    assert.equal(await labor.locator('tr[data-ader="a1"]').getByText('W7').count(), 0);

    await klick('Stromlaufschema');
    for (const ader of ['a2', 'a3']) {
      assert.equal(await plan().locator(`.ta-kabeletikett[data-ader="${ader}"]`).count(), 2, modus + ': Etikett W7 fehlt an Ader ' + ader);
    }
    assert.equal(await plan().locator('.ta-kabeletikett[data-kabel-etikett="W7"]').count(), 4);

    // Rückgängig nimmt die letzte Zuordnung zurück, Wiederholen stellt sie her.
    await klick('Verdrahtung');
    await klick('Ader 3');
    await inspektor.getByRole('combobox', { name: 'Kabel', exact: true }).selectOption('');
    await klick('Stromlaufschema');
    assert.equal(await plan().locator('.ta-kabeletikett[data-ader="a3"]').count(), 0);
    await klick('Rückgängig');
    assert.equal(await plan().locator('.ta-kabeletikett[data-ader="a3"]').count(), 2);

    if (bilder && !handy) {
      const offline = page.locator('#offline-streifen button[data-a="zu"]');
      if (await offline.isVisible()) await offline.click();
      await page.evaluate(() => document.getElementById('scroll')?.scrollTo(0, 0));
      await page.screenshot({ path: join(bilder, 'Redion-Kabel-Stromlauf.png'), animations: 'disabled' });
    }
    assert.deepEqual(fehler, [], modus + ': Seitenfehler');
    console.log(modus + ': Verbindungspunkt am Abzweig, keiner an der Kreuzung, Druck schwarz/weiss, Kabel W7 an beiden Enden und in der Tabelle geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
