import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { chromium } from 'playwright';

// Messprotokoll (Plan-Punkt 33) und verborgene Fehlerstelle (Plan-Punkt 34) im Elektro-Labor.
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const url = 'https://elektro-messprotokoll.test/';
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

// Für den Lernfall baut der Lauf die Übung mit dem Modell der Seite (nicht mit einer Kopie von Hand).
const require = createRequire(import.meta.url);
const Stromfluss = require('../quell/bereiche/elektro/simulation.js');
const modellCode = await readFile(new URL('../quell/bereiche/elektro/temperaturalarm-modell.js', import.meta.url), 'utf8');
const modell = vm.runInNewContext(modellCode + '\nTemperaturalarmModell;', { Stromfluss, structuredClone, Math, Object, Map, Set });
const uebungMitKontakt = (() => {
  const muster = modell.beispiel('motorMinuterie', 'motorMinuterie');
  const kopie = modell.diagnoseKopie('kontakt-uebung', muster);
  const fall = kopie.entwurf.auftrag.fehlersuche;
  // Der Hauptkontakt Q1k1:1 liegt an der Ader a14. Er schliesst nie, und die Datei verrät es nicht.
  kopie.entwurf.auftrag.fehlersuche = { ader: 'a14', schritte: fall.schritte, text: 'Der Motor läuft nicht. Finde die Fehlerstelle.',
    art: 'kontakt', kontakt: 'Q1k1:1' };
  return JSON.stringify({ format: 'redion-elektro-uebung', version: 1, projekt: kopie }, null, 2);
})();

try {
  for (const mobil of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: mobil ? 390 : 1366, height: mobil ? 844 : 900 },
      isMobile: mobil, hasTouch: mobil, serviceWorkers: 'block'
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
    const tippe = async (ziel: ReturnType<typeof labor.locator>) => {
      if (mobil) await ziel.tap();
      else await ziel.click();
    };
    const dialog = page.getByRole('dialog');
    const status = (text: string | RegExp) => labor.locator('.ta-meldung').getByText(text).waitFor();
    const verlauf = labor.getByRole('region', { name: 'Messprotokoll', exact: true });
    const zeilen = verlauf.getByRole('row');

    // 1. Ein Messwert wird übernommen: Klemmen, Art, Wert und Schaltzustand stehen in der Tabelle.
    await click('Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('motor');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await click('Spannung messen');
    await click('Schwarze Messspitze setzen');
    await labor.locator('.ta-bild .ta-pin[data-id="G1:N"]').press('Enter');
    await click('Rote Messspitze setzen');
    await labor.locator('.ta-bild .ta-pin[data-id="G1:L"]').press('Enter');
    await labor.locator('.ta-planmeldung').getByText(/^\d+(?:[.,]\d+)?\s*V$/).waitFor();
    await click('Messwert übernehmen');
    await status(/Messwert übernommen/);
    const zeile = zeilen.filter({ hasText: 'G1:L' });
    await zeile.waitFor();
    const text = (await zeile.innerText()).replace(/\s+/g, ' ');
    assert.match(text, /G1:L ↔ G1:N/, 'Messstelle mit beiden Klemmen');
    assert.match(text, /Spannung/, 'Messart');
    assert.match(text, /\d+(?:[.,]\d+)?\s*V/, 'Wert mit Einheit');
    assert.match(text, /alles in Ruhe|angezogen/, 'Schaltzustand');
    assert.equal(await zeilen.count(), 2, 'Kopfzeile und eine Messung');
    await labor.getByRole('columnheader', { name: 'Schaltzustand' }).waitFor();

    // 2. Eine Zeile wird entfernt.
    await tippe(verlauf.getByRole('button', { name: 'Messung 1 entfernen' }));
    await status(/Messwert entfernt/);
    assert.equal(await zeilen.filter({ hasText: 'G1:L' }).count(), 0);

    // 3. Protokoll leeren fragt vorher, und nach Bestätigung ist es leer.
    await click('Messwert übernehmen');
    await status(/Messwert übernommen/);
    await tippe(verlauf.getByRole('button', { name: 'Protokoll leeren' }));
    await dialog.getByRole('button', { name: 'Protokoll leeren' }).waitFor();
    await tippe(dialog.getByRole('button', { name: 'Protokoll leeren' }));
    await status(/Protokoll geleert/);
    await verlauf.getByText('Übernimm einen Messwert').waitFor();

    // 4. Lernkopie mit defektem Kontakt: die Fehlerstelle steht nirgends im Text.
    await labor.locator('input[data-feld="import"]').setInputFiles({
      name: 'kontakt-uebung.redion-elektro', mimeType: 'application/json', buffer: Buffer.from(uebungMitKontakt)
    });
    await status(/Übung|importiert|geöffnet/).catch(() => undefined);
    await labor.getByText('Der Motor läuft nicht. Finde die Fehlerstelle.', { exact: true }).waitFor();
    const sichtbar = (await labor.innerText()).replace(/\s+/g, ' ');
    for (const verraten of ['a14', 'Ader 14', 'Q1k1:1', 'Schliesst nie', 'schliesst nie', 'defekt']) {
      assert.equal(sichtbar.includes(verraten), false, 'Die Fehlerstelle darf nicht sichtbar sein: ' + verraten);
    }

    assert.deepEqual(fehler, [], 'keine Seitenfehler');
    console.log((mobil ? 'Handy 390' : 'Desktop 1366') + ': Messwert übernommen, Zeile entfernt, Protokoll geleert, Kontakt-Lernkopie ohne sichtbare Fehlerstelle.');
    await context.close();
  }
} finally {
  await browser.close();
}
