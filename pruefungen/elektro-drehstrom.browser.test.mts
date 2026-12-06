import { werkstattKlick, werkstattProjektwahl } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-drehstrom.test/';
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
    page.setDefaultTimeout(14000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(url + '#elektro-werkstatt');
    const labor = page.locator('.ta-labor');
    await labor.waitFor();
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const projektClick = async (name: string) => {
      const summary = labor.locator('.ta-projektmenue summary');
      if (mobil) await summary.tap();
      else await summary.click();
      await click(name);
    };
    const dialog = page.getByRole('dialog');
    const graph = page.locator('.ta-bild svg');
    const inspektor = labor.locator('.ta-inspektor');
    const status = (text: string | RegExp) => labor.locator('.ta-meldung').getByText(text).waitFor();
    const beispiel = async (id: string) => {
      await click('Beispiel öffnen');
      await dialog.getByLabel('Schaltung').selectOption(id);
      await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
      await dialog.waitFor({ state: 'hidden' });
    };
    const svgKlick = async (x: number, y: number) => {
      const p = await graph.evaluate((svg, [x, y]) => {
        svg.scrollIntoView({ block: 'center', inline: 'start' });
        const p = new DOMPoint(x, y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
        return { x: p.x, y: p.y, sichtbar: !!document.elementFromPoint(p.x, p.y)?.closest('.ta-plan') };
      }, [x, y]);
      assert.equal(p.sichtbar, true, 'Zeichenpunkt liegt ausserhalb des sichtbaren Plans.');
      if (mobil) await page.touchscreen.tap(p.x, p.y);
      else await page.mouse.click(p.x, p.y);
    };
    const pin = async (id: string) => {
      const schalter = inspektor.locator('button[data-aktion="pin"][data-id="' + id + '"]');
      if (!(await schalter.count())) await click(id.split(':')[0]!);
      if (mobil) await schalter.tap();
      else await schalter.click();
    };
    const messen = async (a: string, b: string) => { await pin(a); await pin(b); };

    await beispiel('stern');
    await click('M1');
    await inspektor.getByRole('heading', { name: 'Motorenklemmenbrett · Stern' }).waitFor();
    await inspektor.getByText('Drehfeld: Rechtslauf', { exact: true }).waitFor();
    const pe = inspektor.locator('[data-pe-status]');
    assert.equal(await pe.getAttribute('data-pe-status'), 'versorgung');
    assert.equal(await inspektor.getByRole('button', { name: 'PE-Durchgang prüfen', exact: true }).count(), 0);
    await click('Versorgung ausschalten');
    await inspektor.locator('[data-pe-status="verbunden"]').waitFor();
    await click('PE-Durchgang prüfen');
    await labor.locator('.ta-planmeldung .ta-wert').getByText('Durchgang', { exact: true }).waitFor();
    await click('Versorgung einschalten');
    await inspektor.locator('[data-pe-status="versorgung"]').waitFor();
    await click('Wicklung V messen');
    assert.match((await labor.locator('.ta-planmeldung .ta-wert').textContent())!, /230(?:[.,]\d+)?\s*V/);
    await click('Wicklung W messen');
    assert.match((await labor.locator('.ta-planmeldung .ta-wert').textContent())!, /230(?:[.,]\d+)?\s*V/);
    await click('Wicklung U messen');
    assert.match((await labor.locator('.ta-planmeldung .ta-wert').textContent())!, /230(?:[.,]\d+)?\s*V/);
    assert.equal(await graph.locator('.ta-ader[data-id="a1"].aktiv,.ta-ader[data-id="a2"].aktiv,.ta-ader[data-id="a3"].aktiv').count(), 3);
    await click('Geräteansicht');
    await graph.locator('.ta-motor-front').waitFor();
    const stern = await labor.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true }).inputValue();

    await click('Lernkopie erstellen');
    await click('Lösung prüfen');
    await status(/Brücken in Stern/);
    await messen('M1:W2', 'M1:U2');
    await messen('M1:U2', 'M1:V2');
    await click('Lösung prüfen');
    await status(/Soll-Zustand ist erfüllt/);

    await werkstattProjektwahl(labor, labor.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true }), stern);
    await click('Fehlersuche bearbeiten');
    await dialog.getByLabel('Aufgabenstellung').fill('Finde die Unterbrechung im Motorabgang.');
    await dialog.getByRole('button', { name: 'Fehlersuche speichern' }).click();
    await status(/Fehlersuche gespeichert/);
    await click('Fehlersuche als Lernkopie öffnen');
    await labor.getByText('Finde die Unterbrechung im Motorabgang.', { exact: true }).waitFor();
    await click('Stromlaufschema');
    assert.equal(await graph.locator('.ta-ader[data-id="a2"].lose').count(), 0);
    assert.equal(await graph.locator('.ta-ader[data-id="a2"].aktiv').count(), 0);
    await messen('G1:L1', 'G1:L2');
    await click('Messung protokollieren');
    await status('Messung protokolliert.');
    await click('Versorgung ausschalten');
    await click('Durchgang prüfen');
    await messen('G1:L2', 'M1:V1');
    await click('Messung protokollieren');
    await status('Messung protokolliert.');
    await click('Diagnose abgeben');
    await dialog.getByLabel('Welche Ader ist unterbrochen?').selectOption('a2');
    await dialog.getByRole('button', { name: 'Diagnose prüfen' }).click();
    await status(/Diagnose stimmt/);
    await labor.locator('.ta-autor').getByText('Diagnose richtig · Ader 2').waitFor();

    await beispiel('dreieck');
    await click('M1');
    await inspektor.getByRole('heading', { name: 'Motorenklemmenbrett · Dreieck' }).waitFor();
    await click('Wicklung U messen');
    assert.match((await labor.locator('.ta-planmeldung .ta-wert').textContent())!, /39[78](?:[.,]\d+)?\s*V/);

    const [pdf] = await Promise.all([page.waitForEvent('download'), projektClick('Plan als PDF speichern')]);
    await click('Grundriss');
    await click('PDF-Grundriss laden');
    await dialog.getByLabel('PDF-Datei').setInputFiles({ name: 'Grundriss.pdf', mimeType: 'application/pdf', buffer: await readFile((await pdf.path())!) });
    await dialog.getByLabel('Seite', { exact: true }).fill('2');
    await dialog.getByRole('button', { name: 'Grundriss übernehmen' }).click();
    await status(/PDF-Seite 2 als Hintergrund übernommen/);
    await click('Massstab kalibrieren');
    await svgKlick(100, 230);
    await svgKlick(300, 230);
    await dialog.getByLabel('Tatsächliche Länge in Metern').fill('8');
    await dialog.getByRole('button', { name: 'Massstab speichern' }).click();
    await click('Strecke messen');
    await svgKlick(100, 280);
    await svgKlick(200, 280);
    await graph.getByText('4 m', { exact: true }).waitFor();
    await click('Installationsplan');
    await click('Kabelweg zeichnen');
    await click('G1');
    await click('M1');
    await inspektor.getByText('G1 → M1 · 8.32 m').waitFor();
    await click('Kabeltyp von G1 bis M1');
    await dialog.getByLabel('Kabelbezeichnung').fill('W-Motor');
    await dialog.getByLabel('Kabeltyp').fill('4 × 1.5 mm²');
    await dialog.getByRole('button', { name: 'Kabeltyp speichern' }).click();
    const kabel = graph.getByRole('button', { name: 'W-Motor · G1 bis M1', exact: true });
    assert.deepEqual(await kabel.locator('.ta-kabel-beschriftung').allTextContents(), ['W-Motor', 'W-Motor']);
    await kabel.press('Enter');
    const kabelstatus = labor.locator('.ta-planstatus');
    await kabelstatus.getByText('W-Motor', { exact: true }).waitFor();
    assert.ok(await kabelstatus.locator('.ta-kabelzuordnung li').count() >= 3);
    await click('Materialliste öffnen');
    await dialog.getByText('Gesamtlänge der Kabelwege · 8.32 m').waitFor();
    await dialog.getByText('4 × 1.5 mm² · 8.32 m', { exact: true }).waitFor();
    const [csv] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'CSV speichern' }).click()]);
    assert.match(await readFile((await csv.path())!, 'utf8'), /"Kabelweg";"G1 → M1";"8\.32";"m";"4 × 1\.5 mm²"/);

    await projektClick('Eigenes Gerät anlegen');
    await dialog.getByLabel('Gerätename').fill('Prüflast');
    await dialog.getByLabel(/^Schaltverhalten/).selectOption('widerstand');
    await dialog.getByLabel('Widerstand in Ohm').fill('48');
    await dialog.getByLabel('Erster Anschluss').fill('E');
    await dialog.getByLabel('Zweiter Anschluss').fill('A');
    await dialog.getByLabel('Symbolkürzel im Schema').fill('RL');
    await dialog.getByLabel('Gerätebild').setInputFiles({
      name: 'geraet.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64')
    });
    await dialog.getByRole('button', { name: 'Gerät in Bibliothek speichern' }).click();
    await status(/Eigenes Gerät gespeichert/);
    await click('Bauteil hinzufügen');
    await dialog.getByLabel('Bauteil', { exact: true }).selectOption({ label: 'Prüflast' });
    await dialog.getByRole('button', { name: 'Einsetzen' }).click();
    await graph.getByText('RL', { exact: true }).waitFor();
    await inspektor.getByRole('button', { name: 'R1:E', exact: true }).waitFor();
    await click('Geräteansicht');
    await graph.locator('.ta-gehaeuse[data-id="R1"] image').waitFor();

    if (!mobil) {
      const [projektDatei] = await Promise.all([page.waitForEvent('download'), projektClick('Projekt exportieren')]);
      const projektInhalt = await readFile((await projektDatei.path())!);
      const gross = Buffer.concat([projektInhalt, Buffer.alloc(2 * 1024 * 1024, 32)]);
      await labor.locator('input[data-feld="import"]').setInputFiles({
        name: projektDatei.suggestedFilename(), mimeType: 'application/json', buffer: gross
      });
      await status('Projekt als neue Kopie importiert.');
      await click('R1');
      await inspektor.getByRole('button', { name: 'R1:E', exact: true }).waitFor();
    }

    await beispiel('verteilung');
    await click('S1 · Überlast zuschalten');
    await labor.locator('.ta-schutz-aus').getByText(/F2 · Sicherung/).waitFor();
    assert.equal(await labor.locator('.ta-schutz-aus').count(), 1);
    await click('S1 · Überlast zuschalten');
    await click('F2 ersetzen');
    await click('S2 · Fehlerstrom zuschalten');
    await labor.locator('.ta-schutz-aus').getByText(/F1 · FI\/RCD/).waitFor();
    assert.equal(await labor.locator('.ta-schutz-aus').count(), 1);

    await beispiel('motorschutz');
    await click('Stromzange');
    const anzahl = await graph.locator('.ta-ader').count();
    const statusZange = labor.locator('.ta-planstatus');
    for (const phase of [1, 2, 3]) {
      await graph.locator(`.ta-ader[data-id="a${phase}"]`).press('Enter');
      await statusZange.getByText(`Stromzange · Ader ${phase} · L${phase}`, { exact: true }).waitFor();
      assert.match(await statusZange.locator('.ta-wert').innerText(), /3[.,]83\s*A/);
      assert.equal(await graph.locator('.ta-stromzange-symbol').count(), 1);
    }
    assert.equal(await graph.locator('.ta-ader').count(), anzahl);
    const bilder = process.env.REDION_SCREENSHOTS;
    if (bilder && !mobil) {
      await graph.screenshot({ path: join(bilder, 'Redion-Stromzange-Drehstrom.png'), animations: 'disabled' });
    }

    await click('Verdrahten');
    await graph.locator('.ta-symbol[data-id="Q1"]').press('Enter');
    const anschluesse = labor.getByRole('button', { name: 'Anschlüsse', exact: true });
    if (await anschluesse.getAttribute('aria-expanded') === 'false') await anschluesse.click();
    await click('Bauteil bearbeiten');
    await dialog.getByLabel('Auslöseschwelle in Ampere').fill('2');
    await dialog.getByRole('button', { name: 'Bauteil speichern' }).click();
    await labor.locator('.ta-schutz-aus').getByText(/Q1 · Motorschutzschalter/).waitFor();
    await labor.locator('.ta-stromknopf').getByText('Schutz ausgelöst', { exact: true }).waitFor();
    assert.equal(await graph.locator('.ta-ader.aktiv').count(), 0);
    await click('Zum Plan');
    await click('Geräteansicht');
    await graph.locator('.ta-motorschutz-front.ausgeloest').getByText('0', { exact: true }).waitFor();
    if (bilder && !mobil) {
      await graph.screenshot({ path: join(bilder, 'Redion-Motorschutz-Geräteansicht.png'), animations: 'disabled' });
    }
    await click('Stromlaufschema');
    await graph.locator('.ta-symbol[data-id="Q1"]').press('Enter');
    await click('Anschlüsse');
    await click('Bauteil bearbeiten');
    await dialog.getByLabel('Auslöseschwelle in Ampere').fill('4');
    await dialog.getByRole('button', { name: 'Bauteil speichern' }).click();
    await click('Zum Plan');
    await click('Q1 zurücksetzen');
    assert.ok(await graph.locator('.ta-ader.aktiv').count() >= 6);
    assert.deepEqual(fehler, []);
    await context.close();
    console.log((mobil ? 'Touch' : 'Maus') + ': Drehstrom, Schutzauslösung, Messaufgabe, Gerätebibliothek und kalibrierter PDF-Plan offline geprüft.');
  }
} finally {
  await browser.close();
}
