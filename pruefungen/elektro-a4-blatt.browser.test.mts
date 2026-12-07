import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Übungsblatt und Musterlösung auf A4 quer: der Dialog «Übungsblatt drucken» wählt die Teile,
// eine Seite ohne Zusatzteile, zwei Seiten mit allen Teilen, und die Musterlösung hat eigenen Namen.
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-a4-blatt.test/';
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});


try {
  for (const [name, breite, hoehe] of [['Rechner', 1366, 900], ['Telefon', 390, 950]] as const) {
    const mobil = breite < 800;
    const context = await browser.newContext({
      viewport: { width: breite, height: hoehe }, deviceScaleFactor: mobil ? 2 : 1,
      isMobile: mobil, hasTouch: mobil, acceptDownloads: true, serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const req = route.request();
      return req.isNavigationRequest() && req.url() === ursprung ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    // Seiten zählt die Seite selbst mit der PDF-Bibliothek der App: die Dateien sind komprimiert, Text hilft nicht.
    const seitenZahl = (datei: Buffer) => page.evaluate(async (bytes: number[]) =>
      (await (window as any).PDFLib.PDFDocument.load(new Uint8Array(bytes))).getPageCount(), Array.from(datei));
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    const labor = page.locator('.ta-labor');
    const dialog = page.getByRole('dialog');

    // Eine Übung mit Musterlösung und Startverdrahtung, wie im Arbeitsplatz-Lauf.
    await werkstattKlick(labor, 'Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await werkstattKlick(labor, 'Übung erstellen');
    await dialog.getByRole('textbox', { name: 'Aufgabenstellung' }).fill('Setze den Motor ein und verdrahte ihn in Stern.');
    await dialog.getByRole('button', { name: 'Weiter' }).click();
    await dialog.getByRole('checkbox', { name: /M1.*Motorenklemmenbrett/, exact: false }).check();
    await dialog.getByRole('button', { name: 'Weiter' }).click();
    await dialog.getByRole('button', { name: 'Übung speichern' }).click();
    await dialog.waitFor({ state: 'hidden' });

    // 1. Dialog: alle Teile abwählen → genau eine Seite.
    await werkstattKlick(labor, 'Übungsblatt A4 quer');
    const wahl = page.getByRole('dialog', { name: 'Übungsblatt drucken' });
    await wahl.waitFor();
    for (const teil of ['Aufgabenstellung', 'Materialliste', 'Messprotokoll', 'Name / Datum / Klasse'])
      await wahl.getByRole('checkbox', { name: teil, exact: true }).uncheck();
    const [einSeite] = await Promise.all([page.waitForEvent('download'), wahl.getByRole('button', { name: 'PDF speichern' }).click()]);
    assert.ok(einSeite.suggestedFilename().endsWith('-uebungsblatt-A4.pdf'), einSeite.suggestedFilename());
    const einSeitePdf = await readFile((await einSeite.path())!);
    assert.equal(einSeitePdf.subarray(0, 5).toString(), '%PDF-');
    assert.equal(await seitenZahl(einSeitePdf), 1, name + ': ohne Zusatzteile muss das Blatt eine Seite haben');

    // 2. Die Wahl bleibt in der Sitzung: der Dialog zeigt die leeren Haken noch.
    await werkstattKlick(labor, 'Übungsblatt A4 quer');
    assert.equal(await wahl.getByRole('checkbox', { name: 'Materialliste', exact: true }).isChecked(), false);
    // Alle Teile wieder an → mehr als eine Seite, nichts abgeschnitten.
    for (const teil of ['Aufgabenstellung', 'Materialliste', 'Messprotokoll', 'Name / Datum / Klasse'])
      await wahl.getByRole('checkbox', { name: teil, exact: true }).check();
    const [alleTeile] = await Promise.all([page.waitForEvent('download'), wahl.getByRole('button', { name: 'PDF speichern' }).click()]);
    assert.ok(alleTeile.suggestedFilename().endsWith('-uebungsblatt-A4.pdf'), alleTeile.suggestedFilename());
    const alleTeilePdf = await readFile((await alleTeile.path())!);
    assert.equal(await seitenZahl(alleTeilePdf), 2, name + ': mit allen Teilen müssen zwei Seiten entstehen');

    // 3. Die Musterlösung hat einen eigenen Namen und dieselben Teile (Wahl gemerkt).
    const [loesung] = await Promise.all([page.waitForEvent('download'), werkstattKlick(labor, 'Musterblatt A4 quer')]);
    assert.ok(loesung.suggestedFilename().endsWith('-musterloesung-A4.pdf'), loesung.suggestedFilename());
    assert.notEqual(loesung.suggestedFilename(), alleTeile.suggestedFilename());
    const loesungPdf = await readFile((await loesung.path())!);
    assert.equal(await seitenZahl(loesungPdf), 2, name + ': die Musterlösung hat dieselben Teile wie das Blatt');

    assert.deepEqual(fehler, []);
    console.log(name + ': Übungsblatt in 1 Seite (ohne Teile) und 2 Seiten (mit allen Teilen), Musterlösung mit eigenem Namen.');
    await context.close();
  }
} finally {
  await browser.close();
}
