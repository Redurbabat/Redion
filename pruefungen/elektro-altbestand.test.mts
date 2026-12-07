// Altbestand der Elektro-Werkstatt (Plan-Punkt 47): Projektdateien, die mit dem Modell
// aus der Basis 90e89918 und aus Windows v1819 (ea3429e) mit dem aktuellen Modell laden.
// Die Datei elektro-v1819-motorschutz stammt aus dem eingebauten Drehstrombeispiel von v1819.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const Stromfluss = require('../quell/bereiche/elektro/simulation.js');
const code = fs.readFileSync(new URL('../quell/bereiche/elektro/temperaturalarm-modell.js', import.meta.url), 'utf8');
const m = vm.runInNewContext(code + '\nTemperaturalarmModell;', { Stromfluss, structuredClone, Math, Object, Map, Set });

const ordner = new URL('./fixtures/elektro-alt/', import.meta.url);
const altDateien = fs.readdirSync(ordner).filter(n => n.endsWith('.redion-elektro.json')).sort();

test('Der Altbestand liegt vollständig vor: fünf Projektdateien', () => {
  assert.equal(altDateien.length, 5, 'erwartet 5 Altdateien, gefunden: ' + altDateien.join(', '));
});

for (const name of altDateien) {
  test(`Altdatei ${name}: lädt, bleibt Projekt, Teile und Adern stimmen, Simulation läuft`, () => {
    const text = fs.readFileSync(new URL(name, ordner), 'utf8');
    const original = JSON.parse(text).projekt;
    const p = m.importieren(text, 'altbestand');
    assert.ok(p, 'Import abgelehnt: ' + name);
    assert.equal(m.istProjekt(p), true, 'istProjekt meldet Nein: ' + name);
    assert.equal(p.entwurf?.teile?.length ?? 0, original.entwurf?.teile?.length ?? 0, 'Teile-Anzahl verändert');
    assert.equal(p.adern.length, original.adern.length, 'Adern-Anzahl verändert');

    // Simulation einschalten (Versorgung ein) und prüfen, dass ein Ergebnis zurückkommt.
    const stand = m.fuerProjekt(p).takt(p, 20, {}, {}, {}, 0, true);
    assert.ok(stand && typeof stand === 'object' && 'ergebnis' in stand, 'Simulation liefert kein Ergebnis');

    // Export -> Import ist stabil: zweites Durchlaufen ändert nichts mehr.
    const erst = m.exportieren(p);
    const zweit = m.importieren(erst, 'altbestand');
    assert.ok(zweit, 'Export nicht wieder importierbar: ' + name);
    assert.equal(m.exportieren(zweit), erst, 'Export → Import ist nicht stabil');
    assert.equal(zweit.id, 'altbestand');
  });
}

test('Messungen und Lernkopie-Auftrag der Altdateien bleiben beim Laden erhalten', () => {
  const messungen = JSON.parse(fs.readFileSync(new URL('messungen-motor.redion-elektro.json', ordner), 'utf8')).projekt;
  const p = m.importieren(JSON.stringify({ format: 'redion-elektro-uebung', version: 1, projekt: messungen }), 'messungen');
  assert.ok(p);
  assert.equal(p.messungen?.length, 3);
  // Vergleich über JSON: Objekte aus dem vm-Kontext haben einen anderen Prototyp.
  assert.equal(JSON.stringify(p.messungen), JSON.stringify(messungen.messungen));

  const lern = m.importieren(fs.readFileSync(new URL('uebung-lernkopie.redion-elektro.json', ordner), 'utf8'), 'lern');
  assert.ok(lern?.entwurf?.lernkopie, 'Lernkopie-Kennzeichen verloren');
  assert.equal(m.pruefen(lern).bestanden, false, 'die ungelöste Lernkopie darf nicht als gelöst gelten');
});

test('Der Motorschutz aus v1819 behält seine sechs Klemmen und trennt alle drei Phasen', () => {
  const text = fs.readFileSync(new URL('./fixtures/elektro-v1819-motorschutz.redion-elektro.json', import.meta.url), 'utf8');
  const importiert = m.importierePaket(text, 'v1819-kopie', { geraete: [], projektIds: [], neueId: () => 'geraet-neu' });
  assert.ok(importiert);
  const p = importiert.projekt;
  const schutz = p.entwurf.teile.find((t: { id: string }) => t.id === 'Q1');
  assert.equal(schutz.klemmen.join(' '), '1 3 5 2 4 6');
  const modell = m.fuerProjekt(p);
  const vorher = modell.takt(p, 20, {}, {}, {});
  const motor = modell.teile.find((t: { id: string }) => t.id === 'M1');
  assert.equal(modell.motorBestromt(p, vorher.ergebnis, motor), true);
  schutz.werte.In = 2;
  const aus = modell.takt(p, 20, {}, {}, {});
  assert.equal(aus.schutz.Q1?.art, 'Überstrom');
  const kontakte = modell.kontakte(aus.ergebnis).filter((kontakt: { von: string }) => kontakt.von.startsWith('Q1:'));
  assert.equal(kontakte.length, 3);
  assert.ok(kontakte.every((kontakt: { zu: boolean }) => !kontakt.zu));
  assert.equal(modell.motorBestromt(p, aus.ergebnis, motor), false);
});
