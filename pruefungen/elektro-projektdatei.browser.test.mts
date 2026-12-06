import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, type Download } from 'playwright';

// Etappe 8, Punkt 44 und 45: Die Projektdatei trägt Zeichnung, Verdrahtung und Werte gemeinsam; die drei
// Listen (Stückliste, Klemmenliste, Aderliste) kommen als je eine CSV-Datei mit Kopfzeile.
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-projektdatei.test/';
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

/** Liest eine heruntergeladene Datei als Text (BOM bleibt erhalten). */
const text = async (download: Download) => readFile(await download.path() ?? '', 'utf8');

try {
  for (const breite of [1366, 390]) {
    const mobil = breite < 600;
    const context = await browser.newContext({
      viewport: { width: breite, height: mobil ? 844 : 960 }, isMobile: mobil, hasTouch: mobil,
      reducedMotion: 'reduce', serviceWorkers: 'block', acceptDownloads: true
    });
    await context.route('**/*', route => {
      const req = route.request();
      return req.isNavigationRequest() && req.url() === ursprung ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    const laedt: Download[] = [];
    page.on('download', d => laedt.push(d));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);

    const labor = page.locator('.ta-labor');
    const plan = labor.locator('.ta-bild .ta-plan');
    const dialog = page.getByRole('dialog');
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const symbole = () => plan.locator('.ta-symbol[data-id]').count();
    /** Exportiert über den Knopf und liest die heruntergeladene Datei; der Download wird VOR dem Klick erwartet. */
    const exportieren = async () => {
      const [d] = await Promise.all([page.waitForEvent('download'), click('Projekt exportieren')]);
      return JSON.parse(await text(d));
    };
    const warteBis = async (bedingung: () => Promise<boolean>) => {
      for (let i = 0; i < 300 && !(await bedingung()); i++) await page.waitForTimeout(50);
    };

    // Ein Beispielprojekt mit Teilen und Adern.
    await click('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await plan.locator('.ta-symbol[data-id]').first().waitFor();
    const teileVorher = await symbole();
    assert.ok(teileVorher > 0, 'das Beispiel zeigt Teile im Plan');

    // 1. Export: die Datei wird heruntergeladen und enthält Projekt, Adern und Werte.
    const exportiert = await exportieren();
    assert.equal(exportiert.format, 'redion-elektro-uebung');
    assert.equal(exportiert.version, 1);
    assert.equal(exportiert.projekt.entwurf.teile.length, teileVorher, 'alle Teile stehen in der Datei');
    assert.ok(exportiert.projekt.adern.length > 0, 'die Adern stehen in der Datei');

    // 2. Eine Aderfarbe und ein Messwert gehören zur Übung: sie werden in die Datei gesetzt, bevor sie importiert wird.
    const ader = exportiert.projekt.adern.find((a: { nach: string | null }) => a.nach);
    ader.farbe = 'Blau';
    exportiert.projekt.messungen = [{ art: 'messen', von: ader.von, nach: ader.nach, wert: 230, zustand: 'Taster offen', zeit: '10:42' }];
    const geaendert = JSON.stringify(exportiert, null, 2);

    // 3. Ein leeres Projekt ersetzt das alte (die Oberfläche kennt kein Löschen eines ganzen Projekts).
    await click('Leeres Projekt');
    await warteBis(async () => (await symbole()) === 0);
    assert.equal(await symbole(), 0, 'das leere Projekt hat keine Teile');

    // 4. Import: die Datei kommt als Kopie zurück, Plan und Werte stimmen.
    await page.locator('[data-feld="import"]').first().setInputFiles({
      name: 'uebung.redion-elektro.json', mimeType: 'application/json', buffer: Buffer.from(geaendert, 'utf8')
    });
    await warteBis(async () => (await symbole()) === teileVorher);
    assert.equal(await symbole(), teileVorher, 'nach dem Import stehen gleich viele Teile im Plan');
    const zurueck = await exportieren();
    assert.equal(zurueck.projekt.adern.length, exportiert.projekt.adern.length, 'gleich viele Adern');
    assert.equal(zurueck.projekt.adern.find((a: { id: string }) => a.id === ader.id).farbe, 'Blau', 'die Aderfarbe ist geblieben');
    assert.equal(zurueck.projekt.messungen?.[0]?.wert, 230, 'der Messwert ist geblieben');
    assert.deepEqual({ ...zurueck.projekt, id: '' }, { ...exportiert.projekt, id: '' }, 'Export → Import → Export ist gleich');

    // 5. Drei Listen als CSV-Dateien, je eine Datei mit Kopfzeile.
    laedt.length = 0;
    await click('Listen exportieren …');
    await dialog.getByRole('heading', { name: 'Listen exportieren' }).waitFor();
    await dialog.getByRole('button', { name: 'CSV speichern' }).click();
    while (laedt.length < 3) await page.waitForTimeout(50);
    const namen = laedt.map(d => d.suggestedFilename()).sort();
    assert.equal(namen.length, 3, 'drei Dateien');
    assert.ok(namen.some(n => n.endsWith('-Stueckliste.csv')), namen.join(', '));
    assert.ok(namen.some(n => n.endsWith('-Klemmenliste.csv')), namen.join(', '));
    assert.ok(namen.some(n => n.endsWith('-Aderliste.csv')), namen.join(', '));
    for (const d of laedt) {
      const csv = await text(d);
      assert.equal(csv.charCodeAt(0), 0xfeff, d.suggestedFilename() + ': BOM');
      const kopf = csv.replace(/^﻿/, '').split('\r\n')[0]!.replaceAll('"', '');
      if (d.suggestedFilename().endsWith('Stueckliste.csv')) assert.equal(kopf, 'Menge;Bezeichnung;Kennzeichen;Katalog');
      if (d.suggestedFilename().endsWith('Klemmenliste.csv')) assert.equal(kopf, 'Leiste;Klemme;Nummer;Ader(n) von;Ader(n) nach;Brücke');
      if (d.suggestedFilename().endsWith('Aderliste.csv')) assert.equal(kopf, 'Ader;Von;Nach;Farbe;Kennzeichen;Kabel;Querschnitt');
      assert.ok(!csv.includes('undefined') && !csv.includes('[object'), d.suggestedFilename() + ': keine Rohwerte');
    }
    await dialog.waitFor({ state: 'hidden' });

    assert.deepEqual(fehler, []);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log('elektro-projektdatei: Projekt exportiert, importiert und drei CSV-Listen in 1366 px und 390 px bestanden');
