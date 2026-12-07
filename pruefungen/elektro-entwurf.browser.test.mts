import { werkstattKlick, werkstattMenue, werkstattProjektwahl } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const basis = 'https://elektro-entwurf.test/';
const executablePath = process.env.REDION_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath } : {});

try {
  for (const breite of [1366, 390]) {
    const mobil = breite < 600;
    const context = await browser.newContext({
      viewport: { width: breite, height: mobil ? 844 : 960 }, isMobile: mobil, hasTouch: mobil,
      reducedMotion: 'reduce', serviceWorkers: 'block', acceptDownloads: true
    });
    await context.route('**/*', route => {
      const request = route.request();
      return request.isNavigationRequest() && request.url() === basis
        ? route.fulfill({ contentType: 'text/html', body: html })
        : route.abort();
    });
    await context.addInitScript(() => {
      const audio = { starts: 0 };
      Object.assign(window, { elektroTonPruefung: audio });
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer && this.buffer.duration > 0.45) audio.starts++;
        return start.apply(this, args);
      };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(14000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    const labor = page.locator('.ta-labor');
    const taste = (name: string) => labor.getByRole('button', { name, exact: true });
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const projektClick = async (name: string) => {
      const summary = labor.locator('.ta-projektmenue summary');
      if (mobil) await summary.tap();
      else await summary.click();
      await click(name);
    };
    const dialog = () => page.getByRole('dialog');
    const auswahl = labor.getByRole('combobox', { name: 'Aufgabe', exact: true, includeHidden: true });
    const projekte = labor.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true });
    const graph = () => labor.locator('.ta-bild svg');
    const status = (text: string) => labor.locator('.ta-signale').getByText(text, { exact: true }).waitFor();
    const knopf = (aktion: string, id: string) =>
      labor.locator('.ta-inspektor button[data-aktion="' + aktion + '"][data-id="' + id + '"]');
    const teil = (id: string) => knopf('geraet', id);
    async function pin(id: string) {
      const [geraet] = id.split(':');
      if (geraet?.startsWith('J')) {
        await graph().locator('[data-aktion="pin"][data-id="' + id + '"]').focus();
        await page.keyboard.press('Enter');
        return;
      }
      const klemme = knopf('pin', id);
      if (!(await klemme.count())) await teil(geraet!).click();
      if (mobil) await klemme.tap();
      else await klemme.click();
    }
    async function verbinden(a: string, b: string) { await pin(a); await pin(b); }
    async function hinzufuegen(id: string) {
      await click('Bauteil hinzufügen');
      await dialog().getByRole('combobox', { name: 'Bauteil', exact: true }).selectOption(id);
      await dialog().getByRole('button', { name: 'Einsetzen', exact: true }).click();
      await dialog().waitFor({ state: 'hidden' });
    }
    async function arbeitsgang(aktiv: boolean) {
      await werkstattMenue(labor, 'ta-simmenue');
      const ruf = labor.locator('.ta-schalter button[data-id="S1"]');
      if (mobil) await ruf.tap();
      else await ruf.click();
      if (aktiv) {
        await status('P1 · Büroglocke ertönt');
        assert.ok(await graph().locator('.ta-ader.aktiv').count() >= 3);
      } else await status('P1 · Büroglocke still');
      await labor.locator('[data-aktion="bedienen"][data-id="S1"][aria-pressed="false"]').first().waitFor();
    }
    async function öffnen() {
      await page.goto(basis + '#elektro-werkstatt');
      await labor.waitFor();
    }

    await öffnen();
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);
    await click('Leeres Projekt');
    await projektClick('Projekt benennen');
    await dialog().getByLabel('Projektname').fill('Mein Büroruf');
    await dialog().getByRole('button', { name: 'Name speichern' }).click();
    await labor.getByRole('heading', { name: 'Mein Büroruf' }).waitFor();

    await hinzufuegen('quelle');
    await click('Bauteil bearbeiten');
    await dialog().getByLabel('Spannung in Volt', { exact: true }).fill('12');
    await dialog().getByRole('button', { name: 'Bauteil speichern' }).click();
    await hinzufuegen('taster');
    await click('90° drehen');
    assert.match((await graph().locator('[data-aktion="teil"][data-id="S1"]').getAttribute('transform'))!, /rotate\(90\)/);
    await click('Rückgängig');
    assert.match((await graph().locator('[data-aktion="teil"][data-id="S1"]').getAttribute('transform'))!, /rotate\(0\)/);
    await click('Wiederholen');
    await click('Position eingeben');
    await dialog().getByLabel('X', { exact: true }).fill('360');
    await dialog().getByLabel('Y', { exact: true }).fill('210');
    await dialog().getByRole('button', { name: 'Position speichern' }).click();
    assert.match((await graph().locator('[data-aktion="teil"][data-id="S1"]').getAttribute('transform'))!, /translate\(360 210\)/);

    await hinzufuegen('glocke');
    await click('Bauteil bearbeiten');
    await dialog().getByLabel('Beschriftung').fill('Büroglocke');
    await dialog().getByRole('button', { name: 'Bauteil speichern' }).click();
    await click('Bauteil entfernen');
    assert.equal(await graph().locator('[data-aktion="teil"][data-id="P1"]').count(), 0);
    await click('Rückgängig');
    assert.equal(await graph().locator('[data-aktion="teil"][data-id="P1"]').count(), 1);

    await click('Abzweigung setzen');
    const raster = graph().locator('.ta-raster');
    if (mobil) await raster.tap({ position: { x: 125, y: 181 } });
    else await raster.click({ position: { x: 125, y: 181 } });
    assert.equal(await graph().locator('[data-aktion="pin"][data-id="J1"]').count(), 1);
    await click('Rückgängig');
    assert.equal(await graph().locator('[data-aktion="pin"][data-id="J1"]').count(), 0);
    await verbinden('G1:L', 'S1:3');
    await verbinden('S1:4', 'P1:X1');
    await verbinden('P1:X2', 'G1:N');
    await click('Spannung messen');
    await verbinden('G1:L', 'G1:N');
    assert.equal(await labor.locator('.ta-wert').innerText(), '12 V');
    await click('Verdrahten');
    await click('Ton einschalten');
    await taste('Ton ausschalten').waitFor();
    await arbeitsgang(true);
    assert.ok(await page.evaluate(() => (window as any).elektroTonPruefung.starts) >= 1);
    await click('Ton ausschalten');

    await click('Geräteansicht');
    const druecker = graph().locator('.ta-frontbedienung[data-id="S1"]');
    await druecker.press('Enter');
    await status('P1 · Büroglocke ertönt');
    await status('P1 · Büroglocke still');
    assert.equal(await druecker.getAttribute('aria-pressed'), 'false');
    await teil('P1').click();
    await click('Position eingeben');
    await dialog().getByLabel('X', { exact: true }).fill('520');
    await dialog().getByLabel('Y', { exact: true }).fill('180');
    await dialog().getByRole('button', { name: 'Position speichern' }).click();
    assert.equal(await graph().locator('[data-aktion="geraet"][data-id="P1"]').getAttribute('transform'), 'translate(520 180)');
    await click('Grundriss');
    await click('Räume beschriften');
    await dialog().getByLabel('Raum 2', { exact: true }).fill('Büro');
    await dialog().getByRole('button', { name: 'Räume speichern' }).click();
    await graph().getByText('Büro', { exact: true }).waitFor();
    await click('Installationsplan');
    await click('Kabelweg zeichnen');
    await teil('G1').click();
    await teil('P1').click();
    assert.equal(await graph().locator('.ta-kabel').count(), 1);
    await click('Verdrahtung');
    assert.equal(await labor.locator('tbody tr').count(), 3);

    await click('Lernaufgabe bearbeiten');
    await dialog().getByLabel('Aufgabenstellung').fill('Ergänze die Leitung zur Büroglocke und prüfe den Ruf.');
    await dialog().getByRole('combobox', { name: 'Zu prüfender Melder', exact: true }).selectOption('P1');
    await dialog().getByLabel('S1 · Taster · gedrückt').check();
    await dialog().getByRole('button', { name: 'Aufgabe speichern' }).click();
    await click('Als Musterlösung übernehmen');
    await labor.getByRole('button', { name: 'Ader 2', exact: true }).click();
    await click('Ader abziehen');
    await click('Stromlaufschema');
    await arbeitsgang(false);
    await click('Als Startverdrahtung übernehmen');
    await click('Lernkopie erstellen');
    await click('Lösung prüfen');
    await labor.getByRole('status').getByText(/sollte P1 ertönen\. Ist: inaktiv/).waitFor();
    await click('P1:X1 ist offen');
    await pin('P1:X1');
    await click('Lösung prüfen');
    await labor.getByRole('status').getByText(/Soll-Zustand ist erfüllt/).waitFor();

    const lernId = await projekte.inputValue();
    await page.evaluate(async () => {
      Store.setMeta('rundgangGesehen', true);
      await Store.flush();
    });
    await page.reload();
    await werkstattProjektwahl(labor, projekte, lernId);
    await click('Lösung prüfen');
    await labor.getByRole('status').getByText(/Soll-Zustand ist erfüllt/).waitFor();

    await werkstattProjektwahl(labor, projekte, { label: 'Mein Büroruf' });
    await arbeitsgang(false);
    await click('Musterlösung laden');
    await arbeitsgang(true);
    const [datei] = await Promise.all([page.waitForEvent('download'), projektClick('Projekt exportieren')]);
    assert.ok(datei.suggestedFilename().endsWith('.redion-elektro.json'));
    const pfad = await datei.path();
    const exportiert = JSON.parse(await readFile(pfad, 'utf8'));
    assert.equal(exportiert.version, 1);
    assert.equal(exportiert.projekt.entwurf.auftrag.start[1].nach, null);
    assert.equal(exportiert.projekt.entwurf.auftrag.muster[1].nach, 'P1:X1');
    await labor.locator('input[data-feld="import"]').setInputFiles(pfad);
    await labor.getByRole('status').getByText('Projekt als neue Kopie importiert.').waitFor();
    assert.notEqual(await projekte.inputValue(), exportiert.projekt.id);
    await arbeitsgang(true);
    await click('Geräteansicht');
    assert.equal(await graph().locator('[data-aktion="geraet"][data-id="P1"]').getAttribute('transform'), 'translate(520 180)');
    await click('Installationsplan');
    assert.equal(await graph().locator('.ta-kabel').count(), 1);
    await click('Grundriss');
    await graph().getByText('Büro', { exact: true }).waitFor();
    await click('Verdrahtung');
    assert.equal(await labor.locator('tbody tr').count(), 3);
    await click('Stromlaufschema');
    assert.match((await graph().locator('[data-aktion="teil"][data-id="S1"]').getAttribute('transform'))!, /translate\(360 210\) rotate\(90\)/);

    await werkstattProjektwahl(labor, auswahl, 'alarm');
    await labor.getByRole('heading', { name: 'Temperaturalarm', exact: true }).waitFor();
    await projektClick('Als eigene Übung kopieren');
    await labor.getByRole('heading', { name: 'Temperaturalarm · Kopie', exact: true }).waitFor();
    await teil('P1').click();
    await click('Bauteil entfernen');
    assert.equal(await graph().locator('[data-aktion="teil"][data-id="P1"]').count(), 0);
    await werkstattProjektwahl(labor, auswahl, 'alarm');
    assert.equal(await graph().locator('[data-aktion="geraet"][data-id="P1"]').count(), 1);
    assert.deepEqual(fehler, []);
    await context.close();
    console.log(breite + ' px: Eigene Rufanlage offline gezeichnet, gemessen, vertont, als Lernaufgabe gelöst und exportiert/importiert.');
  }
} finally {
  await browser.close();
}
