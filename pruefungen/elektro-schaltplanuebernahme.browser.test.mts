import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { werkstattKlick, werkstattProjektwahl } from './elektro-bedienung.mts';

declare const Store: {
  addPage(parent: null, data: { text: string }): { id: string };
  addBlock(id: string, art: string, data: { text: string }): unknown;
  flush(): Promise<void>;
};
declare const App: { zeichneBaum(): void; oeffne(id: string): void };
declare const Stromfluss: { spannungZwischen(n: ReadonlyMap<string, number>, e: unknown, rot: string, schwarz: string): number };

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-schaltplanuebernahme.test/';
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const mobil of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: mobil ? 390 : 1440, height: mobil ? 950 : 1100 },
      isMobile: mobil, hasTouch: mobil, deviceScaleFactor: mobil ? 2 : 1, acceptDownloads: true,
      serviceWorkers: 'block'
    });
    await context.route('**/*', route => route.request().isNavigationRequest() && route.request().url() === url
      ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(url + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();

    await page.evaluate(async () => {
      const seite = Store.addPage(null, { text: 'Wechselschaltung' });
      Store.addBlock(seite.id, 'schaltplan', { text: '' });
      await Store.flush();
      App.zeichneBaum();
      App.oeffne(seite.id);
    });
    const editor = page.locator('.sp-wrap');
    await editor.getByRole('group', { name: 'Leerer Schaltplan' }).getByRole('button', { name: 'Beispielschaltung' }).click();
    await page.getByRole('button', { name: 'Wechselschaltung — Treppenhaus' }).click();

    // Messen direkt im CAD: dieselbe Zeichenfläche, kein Werkstattwechsel.
    const vorherPlan = await editor.locator('svg.sp-flaeche').count();
    assert.equal(vorherPlan, 1);
    const studioBild = async (name: string) => {
      if (!process.env.REDION_SCREENSHOTS) return;
      // Die Grossansicht fotografieren: Elementbilder im Seitenroller enthalten
      // sonst leere oder von der festen App-Navigation verdeckte Bereiche.
      const alreadyFull = await editor.evaluate(el => el.classList.contains('sp-voll'));
      if (!alreadyFull) await editor.getByRole('button', { name: 'Vollbild', exact: true }).click();
      try {
        await page.locator('#toast.show').waitFor({ state: 'hidden' });
        await page.evaluate(() => new Promise<void>(resolve =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        await page.screenshot({ path: join(process.env.REDION_SCREENSHOTS, 'Studio-' + name + (mobil ? '-Handy.png' : '-Desktop.png')), animations: 'disabled' });
      } finally {
        if (!alreadyFull) await editor.getByRole('button', { name: 'Vollbild beenden', exact: true }).click();
      }
    };
    await studioBild('Schaltplan');
    const ansichten = editor.getByRole('navigation', { name: 'Elektro Studio Ansichten' });
    await ansichten.getByRole('button', { name: 'Geräteliste', exact: true }).click();
    const pruefbereich = editor.locator('.sp-pruef-fach');
    await pruefbereich.getByText('Geräteliste · Stückliste', { exact: true }).waitFor();
    assert.ok(await pruefbereich.locator('.sp-pruef-bestand').count() > 0);
    await studioBild('Geraeteliste');
    await ansichten.getByRole('button', { name: 'Verdrahtung', exact: true }).click();
    await pruefbereich.getByText('Verdrahtung · Netzliste', { exact: true }).waitFor();
    const netz = pruefbereich.locator('[data-p-netz]').filter({ hasText: /[1-9][0-9]* Leitungszüge/ }).first();
    await netz.click();
    assert.ok(await editor.locator('.sp-leitung.sp-netz-fokus').count() > 0);
    assert.equal(await editor.locator('svg.sp-flaeche').count(), 1);
    await studioBild('Verdrahtung');
    await ansichten.getByRole('button', { name: 'Schaltplan', exact: true }).click();
    assert.equal(await editor.locator('.sp-leitung.sp-netz-fokus').count(), 0);
    await pruefbereich.waitFor({ state: 'hidden' });
    await ansichten.getByRole('button', { name: 'Geräte', exact: true }).click();
    const geraete = editor.getByRole('region', { name: 'Gerätebedienung' });
    await geraete.waitFor();
    assert.equal(await geraete.locator('.sp-geraetekarte').count(), 4);
    assert.ok(await geraete.locator('.sp-geraet-klemme').count() >= 8);
    if (mobil) {
      const nameLines = await geraete.locator('.sp-geraetekarte > header small').first().evaluate(label => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length;
      });
      assert.equal(nameLines, 1, 'Wechselspannungsquelle bleibt bei 390 px ohne abgetrennte Wortendung lesbar.');
    }
    const schalter = geraete.getByRole('button', { name: 'Q1 schalten', exact: true });
    assert.ok(await schalter.isDisabled());
    await editor.locator('.sp-start').click();
    const schalterKarte = schalter.locator('xpath=ancestor::article');
    const stellungVorher = await schalterKarte.locator('[data-geraet-zustand]').textContent();
    const lampenVorher = await geraete.locator('.sp-geraet-aktiv').count();
    await schalter.click();
    assert.notEqual(await schalterKarte.locator('[data-geraet-zustand]').textContent(), stellungVorher);
    // Die SVG-Simulation muss denselben neuen Schaltzustand zeigen.
    const svgSchalter = await schalterKarte.getAttribute('data-studio-geraet');
    assert.ok(svgSchalter);
    const svgTitel = await editor.locator('svg.sp-flaeche g[data-id="' + svgSchalter + '"] > title').allTextContents();
    assert.ok(svgTitel.some(t => t.includes('Q1') && t.includes('tippen zum Schalten')));
    await studioBild('Geraetebedienung');
    await schalter.click();
    assert.equal(await schalterKarte.locator('[data-geraet-zustand]').textContent(), stellungVorher);
    assert.equal(await geraete.locator('.sp-geraet-aktiv').count(), lampenVorher);
    await ansichten.getByRole('button', { name: 'Schaltplan', exact: true }).click();
    await geraete.waitFor({ state: 'hidden' });
    assert.equal(await editor.locator('svg.sp-flaeche').count(), 1);
    await editor.getByRole('button', { name: 'Virtuelle Spannungsmessung umschalten', exact: true }).click();
    const spannung = editor.getByRole('region', { name: 'Virtuelle Spannungsmessung', exact: true });
    await spannung.waitFor();
    await spannung.getByLabel('Rote Messspitze').selectOption({ label: 'G1:L' });
    await spannung.getByLabel('Schwarze Messspitze').selectOption({ label: 'G1:N' });
    await spannung.locator('output').getByText('230 V ~ (Effektivwert)', { exact: true }).waitFor();
    assert.equal(await editor.locator('svg.sp-flaeche .sp-messpunkt-rot').count(), 1);
    assert.equal(await editor.locator('svg.sp-flaeche .sp-messpunkt-schwarz').count(), 1);
    // Sichtbarer Ausschnitt statt eines Element-Screenshots mit leeren Bereichen.
    const panelOben = await spannung.boundingBox();
    const planOben = await editor.locator('svg.sp-flaeche').boundingBox();
    assert.ok(panelOben && planOben && panelOben.y < planOben.y, 'Das Messgerät muss vor der Zeichenfläche liegen.');
    const reset = spannung.getByRole('button', { name: 'Messspitzen zurücksetzen' });
    await reset.scrollIntoViewIfNeeded();
    await reset.click({ trial: true });
    await studioBild('Spannungsmessung');
    const festhalten = spannung.getByRole('button', { name: 'Messwert festhalten', exact: true });
    await festhalten.click();
    assert.equal(await spannung.locator('[data-mess-anzahl]').textContent(), '(1)');
    await reset.click();
    await spannung.locator('output').getByText('Zwei Klemmen wählen', { exact: true }).waitFor();
    assert.equal(await festhalten.isDisabled(), true);
    await spannung.locator('.sp-messprotokoll summary').click();
    const protokoll = spannung.locator('.sp-messprotokoll');
    await protokoll.getByText('G1:L – G1:N', { exact: false }).waitFor();
    await protokoll.getByText('230 V AC', { exact: true }).waitFor();
    const [messCsv] = await Promise.all([page.waitForEvent('download'), protokoll.getByRole('button', { name: 'CSV exportieren' }).click()]);
    assert.equal(messCsv.suggestedFilename(), 'Redion-Messprotokoll.csv');
    const csvPfad = await messCsv.path();
    assert.ok(csvPfad);
    const protokollText = await readFile(csvPfad, 'utf8');
    assert.match(protokollText, /"G1:L";"G1:N";230(?:\.0+)?;AC;/);
    await studioBild('Messprotokoll');
    await protokoll.getByRole('button', { name: 'Messwert 1 entfernen' }).click();
    assert.equal(await spannung.locator('[data-mess-anzahl]').textContent(), '(0)');
    assert.equal(await protokoll.getByRole('button', { name: 'CSV exportieren' }).isDisabled(), true);
    await protokoll.locator('summary').click();
    assert.equal(await page.locator('.ta-labor').count(), 0);
    await editor.locator('.sp-start').click();
    await spannung.waitFor({ state: 'hidden' });
    assert.equal(await editor.locator('svg.sp-flaeche').count(), vorherPlan);
    // Zeigerdifferenz statt Differenz der Beträge; Gleichstrom mit Vorzeichen.
    const messwerte = await page.evaluate(() => {
      const n = new Map([['L1', 0], ['L2', 1], ['N', 2]]);
      const ac = { ok: true, konvergiert: true, wechsel: true, spannung: [230, 230, 0], spannungWinkel: [0, -120, 0] };
      const dc = { ...ac, wechsel: false, spannung: [24, 12, 0] };
      return [
        Stromfluss.spannungZwischen(n, ac, 'L1', 'L2'),
        Stromfluss.spannungZwischen(n, ac, 'L1', 'N'),
        Stromfluss.spannungZwischen(n, dc, 'L2', 'L1'),
        Stromfluss.spannungZwischen(n, { ...ac, konvergiert: false }, 'L1', 'L2'),
        Stromfluss.spannungZwischen(n, ac, 'unbekannt', 'N'),
        Stromfluss.spannungZwischen(n, ac, 'L1', 'L1'),
      ];
    });
    assert.ok(Math.abs(messwerte[0]! - 230 * Math.sqrt(3)) < 1e-9);
    assert.deepEqual(messwerte.slice(1), [230, -12, null, null, null]);
    if (mobil) {
      await editor.getByRole('button', { name: 'Bereiche' }).click();
      await page.locator('[data-bereich="elektro-werkstatt"]').click();
    } else await editor.getByRole('button', { name: 'Elektro-Werkstatt', exact: true }).click();

    const labor = page.locator('.ta-labor');
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const plan = labor.locator('.ta-bild');
    const status = labor.locator('.ta-signale');
    const messung = labor.locator('.ta-planmeldung');
    const bild = async (name: string) => {
      if (!process.env.REDION_SCREENSHOTS) return;
      await page.evaluate(() => document.getElementById('scroll')?.scrollTo(0, 0));
      await page.screenshot({ path: join(process.env.REDION_SCREENSHOTS, 'Redion-' + name + (mobil ? '-Handy.png' : '-Desktop.png')), animations: 'disabled' });
    };
    await labor.getByRole('heading', { name: 'Schaltplan aus Fachzeichnen', exact: true }).waitFor();
    assert.equal(await plan.locator('.ta-symbol').count(), 4);
    const schrift = plan.locator('.ta-symbol[data-id="Q1"] .ta-geraet-id');
    assert.ok(await schrift.evaluate(el => {
      const matrix = (el as SVGTextElement).getScreenCTM();
      return !!matrix && matrix.a > 0 && Math.abs(matrix.b) < .001;
    }));
    await plan.locator('.ta-symbol[data-id="G1"]').getByText('230 V~', { exact: true }).waitFor();
    if (!mobil) {
      const sidebar = page.locator('#kante');
      const breite = (await plan.boundingBox())!.width;
      await sidebar.waitFor();
      await click('Planfokus');
      await sidebar.waitFor({ state: 'hidden' });
      assert.ok((await plan.boundingBox())!.width > breite);
      await labor.getByRole('button', { name: 'Planfokus' }).press('Escape');
      await sidebar.waitFor();
      assert.equal((await plan.boundingBox())!.width, breite);
      await click('Planfokus');
    } else {
      const schema = plan.locator('svg.ta-plan');
      await schema.locator('.ta-pin[data-id="G1:L"] text').waitFor();
      await page.waitForFunction(() => document.querySelector('.ta-bild .ta-plan')?.getAttribute('data-kompakt') === 'true');
      const klemme = schema.locator('.ta-pin[data-id="G1:L"]');
      assert.equal(await klemme.locator('text').evaluate(el => getComputedStyle(el).opacity), '0');
      await klemme.focus();
      assert.equal(await klemme.locator('text').evaluate(el => getComputedStyle(el).opacity), '1');
      await click('Zoom vergrössern');
      await page.waitForFunction(() => document.querySelector('.ta-bild .ta-plan')?.getAttribute('data-kompakt') === 'false');
    }
    await click('Plan einpassen');
    const [download] = await Promise.all([page.waitForEvent('download'), click('Projekt exportieren')]);
    const projekt = JSON.parse(await readFile((await download.path())!, 'utf8')).projekt;
    const ader = projekt.adern.find((a: { von: string; nach?: string }) =>
      [a.von, a.nach].includes('Q1:1') && [a.von, a.nach].includes('Q2:2'));
    assert.ok(ader, JSON.stringify(projekt.adern));
    const nr = ader.id.slice(1);
    await click('Adernummern');
    await plan.locator(`.ta-aderetiketten [data-ader="${ader.id}"]`).getByText(nr, { exact: true }).waitFor();
    const vorher = await status.innerText();
    await click('Geräteansicht');
    await plan.locator('.ta-frontbedienung[data-id="Q1"]').press('Enter');
    assert.notEqual(await status.innerText(), vorher);
    await click('Stromlaufschema');
    await plan.locator(`.ta-ader[data-id="${ader.id}"]`).press('Enter');
    await page.locator('#toast.show').waitFor({ state: 'hidden' });
    const planRand = (await plan.boundingBox())!;
    const messRand = (await labor.locator('.ta-planstatus').boundingBox())!;
    assert.ok(mobil ? messRand.y + messRand.height <= planRand.y : messRand.x >= planRand.x + planRand.width);
    assert.equal(await plan.locator('.ta-plan-messung text').count(), 0);
    assert.equal(await messung.locator('strong').count(), 1);
    await bild('Elektro-Design');
    await click('Geräteansicht');
    assert.deepEqual(await plan.locator('.ta-pin.ta-aderende').evaluateAll(els =>
      els.map(el => el.getAttribute('data-id')).sort()), ['Q1:1', 'Q2:2']);
    await click('Verdrahtung');
    await plan.locator(`tr[data-ader="${ader.id}"].markiert`).waitFor();
    await click('Installationsplan');
    await click('Kabelweg zeichnen');
    await plan.locator('.ta-ort[data-id="Q1"]').press('Enter');
    await plan.locator('.ta-ort[data-id="Q2"]').press('Enter');
    await click('Stromlaufschema');
    await plan.locator(`.ta-ader[data-id="${ader.id}"]`).press('Enter');
    await click('Installationsplan');
    assert.equal(await plan.locator('.ta-kabel.markiert').count(), 1);

    const [etiketten] = await Promise.all([page.waitForEvent('download'), click('Aderetiketten als CSV speichern')]);
    const csv = await readFile((await etiketten.path())!, 'utf8');
    assert.ok(csv.includes(`"${nr}";"";"Q1:1";"Q2:2"`) || csv.includes(`"${nr}";"";"Q2:2";"Q1:1"`));

    await click('Stromlaufschema');
    await click('Spannung messen');
    await click('Schwarze Messspitze setzen');
    await plan.locator('.ta-pin[data-id="G1:N"]').press('Enter');
    await click('Rote Messspitze setzen');
    await plan.locator('.ta-pin[data-id="G1:L"]').press('Enter');
    await messung.getByText('230 V', { exact: true }).waitFor();
    await click('Messwert übernehmen');
    const verlauf = labor.getByRole('region', { name: 'Messprotokoll', exact: true });
    const gespeicherteMessung = verlauf.getByRole('button', { name: /G1:L ↔ G1:N/ });
    await gespeicherteMessung.waitFor();
    await click('Messpunkte zurücksetzen');
    await gespeicherteMessung.click();
    await messung.getByText('230 V', { exact: true }).waitFor();
    await click('Messprotokoll');
    await bild('Virtuelles-Multimeter');

    await werkstattProjektwahl(labor, labor.locator('[data-feld="aufgabe"]'), 'alarm');
    await click('65 °C');
    await click('Schaltfolge');
    const folge = labor.getByRole('region', { name: 'Schaltfolge', exact: true });
    await folge.getByText(/K1 · Spule angezogen.*K1:13.*geschlossen.*P1 leuchtet/).waitFor();
    if (!mobil && process.env.REDION_SCREENSHOTS) {
      await folge.screenshot({ path: join(process.env.REDION_SCREENSHOTS, 'Redion-Schaltfolge.png'), animations: 'disabled' });
    }
    await labor.locator('.ta-inspektor').getByRole('button', { name: 'K1', exact: true }).click();
    await click('Spule zeigen');
    await plan.locator('[data-teil="K1s"].ta-teilfokus').waitFor();

    await click('Beispiel öffnen');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await click('Fehlersuche als Lernkopie öffnen');
    for (const pin of ['G1:L1', 'G1:L2']) await plan.locator(`.ta-pin[data-id="${pin}"]`).press('Enter');
    await click('Messwert übernehmen');
    await verlauf.getByRole('button', { name: /G1:L1 ↔ G1:L2/ }).waitFor();
    assert.deepEqual(fehler, []);
    await context.close();
    console.log((mobil ? 'Handy' : 'Desktop') + ': Übernahme, Schalten, Aderverfolgung, Etiketten, Kontaktspiegel und Fehlersuche geprüft.');
  }
} finally {
  await browser.close();
}
