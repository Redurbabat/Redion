// Update-Prüfung der Elektro-Werkstatt (Plan-Punkt 47), in zwei Phasen auf demselben Testprofil:
//   --phase=alt   Die VORHERIGE Version lädt die Altdateien aus pruefungen/fixtures/elektro-alt/
//                 über die Import-Oberfläche, prüft jede auf Plan und Simulation und schreibt
//                 die neuen Projekt-Kennungen in --merk=<Datei>.
//   --phase=neu   Die NEUE Version (über die alte installiert) öffnet dieselben Projekte, prüft
//                 Plan, Simulation und die Anzahl der Teile und Adern gegen die Altdatei.
// Aufruf: node pruefungen/elektro-windows-update.electron.mts --phase=alt --packaged=<exe> --profil=<hex> --merk=<json>
import assert from 'node:assert/strict';
import { readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { werkstattKlick, werkstattProjektwahl } from './elektro-bedienung.mts';
import { argument, dialoge, einrichten, lesen, oeffneWerkstatt, wartenAufDatei } from './elektro-windows-bedienung.mts';

declare const Store: { flush(): Promise<void> };

const phase = argument('phase');
if (phase !== 'alt' && phase !== 'neu') throw new Error('--phase=alt oder --phase=neu angeben.');
const merkDatei = argument('merk');
if (!merkDatei) throw new Error('--merk=<Datei> angeben.');
const ordner = path.resolve(import.meta.dirname, 'fixtures/elektro-alt');
const namen = (await readdir(ordner)).filter(n => n.endsWith('.redion-elektro.json')).sort();
if (namen.length !== 5) throw new Error('Altbestand unvollständig: ' + namen.length + ' von 5 Dateien.');

const umgebung = await einrichten();
const datei = path.join(umgebung.temp, 'Update-Export.redion-elektro.json');
const planDatei = path.join(umgebung.temp, 'Update-Plan.pdf');
const fixtureTexte = new Map<string, string>();
const erwartet = (name: string) => JSON.parse(fixtureTexte.get(name)!).projekt as { adern: unknown[]; entwurf?: { teile?: unknown[] } };
for (const name of namen) fixtureTexte.set(name, await lesen(path.join(ordner, name)));

let app: Awaited<ReturnType<typeof umgebung.starten>> | undefined;
try {
  app = await umgebung.starten();
  await dialoge(app, datei, planDatei);
  const page = await app.firstWindow();
  const fehler: string[] = [];
  page.on('pageerror', e => fehler.push(e.message));
  await oeffneWerkstatt(page);
  const labor = page.locator('.ta-labor');
  const liste = labor.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true });
  const versorgung = labor.locator('[data-aktion="versorgung"]');
  const pruefeAnzeige = async (name: string) => {
    await labor.locator('.ta-bild .ta-plan').waitFor();
    assert.equal(await labor.locator('.ta-bild .ta-plan').isVisible(), true, 'Plan fehlt: ' + name);
    if (await versorgung.getAttribute('aria-label') === 'Versorgung einschalten') await versorgung.click();
    await page.locator('.ta-labor[data-zustand="ein"]').waitFor();
  };

  if (phase === 'alt') {
    const merk: Record<string, string> = {};
    for (const name of namen) {
      await labor.locator('input[data-feld=import]').setInputFiles({
        name: 'Altbestand.redion-elektro.json', mimeType: 'application/json', buffer: Buffer.from(fixtureTexte.get(name)!)
      });
      await labor.getByRole('status').getByText('Projekt als neue Kopie importiert.').waitFor();
      merk[name] = await liste.inputValue();
      await pruefeAnzeige(name);
    }
    await writeFile(merkDatei, JSON.stringify(merk, null, 2));
    console.log('Vorherige Version: ' + namen.length + ' Altdateien geladen, Plan und Simulation da.');
  } else {
    const merk = JSON.parse(await lesen(merkDatei)) as Record<string, string>;
    for (const name of namen) {
      const id = merk[name];
      assert.ok(id, 'keine Kennung für ' + name + ' in der Merkdatei');
      await werkstattProjektwahl(labor, liste, id);
      assert.equal(await liste.inputValue(), id, 'Projekt nach dem Update nicht mehr da: ' + name);
      await pruefeAnzeige(name);
      // Teile und Adern bleiben gleich: exportieren und mit der Altdatei vergleichen.
      await labor.locator('.ta-projektmenue summary').click();
      await werkstattKlick(labor, 'Projekt exportieren');
      await wartenAufDatei(datei);
      const nachher = JSON.parse(await lesen(datei)).projekt as { adern: unknown[]; entwurf?: { teile?: unknown[] } };
      const vorher = erwartet(name);
      assert.equal(nachher.adern.length, vorher.adern.length, 'Adern verändert: ' + name);
      assert.equal(nachher.entwurf?.teile?.length ?? 0, vorher.entwurf?.teile?.length ?? 0, 'Teile verändert: ' + name);
      await rm(datei, { force: true });
    }
    await page.evaluate(() => Store.flush());
    assert.deepEqual(fehler, [], 'Seitenfehler nach dem Update');
    console.log('Nach dem Update: ' + namen.length + ' Altprojekte öffnen, zeigen Plan und Simulation, Teile und Adern gleich.');
  }
} finally {
  await app?.close();
  await umgebung.aufraeumen();
}
