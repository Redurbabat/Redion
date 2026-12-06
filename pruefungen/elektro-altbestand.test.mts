// Altbestand der Elektro-Werkstatt (Plan-Punkt 47): Projektdateien, die mit dem Modell
// vom Stand der Basis (feat/elektro-werkstatt-design, 90e89918) gespeichert wurden, laden
// mit dem AKTUELLEN gebauten Modell. Erzeugt mit pruefungen/fixtures/elektro-alt/erzeugen.mts.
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
