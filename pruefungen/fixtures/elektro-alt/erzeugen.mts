// Erzeugt die Altbestand-Fixtures der Elektro-Werkstatt (Plan-Punkt 47).
//
// Die Projekte werden mit dem Modell vom Stand der Basis erzeugt, nicht mit dem
// heutigen: Basis ist der Branch feat/elektro-werkstatt-design (Commit 90e89918),
// also der Stand VOR den Etappen. So steht in den Dateien, was Nutzer vor dem Umbau
// tatsächlich gespeichert haben, und `elektro-altbestand.test.mts` prüft, ob das
// heutige Modell sie noch lädt.
//
// Aufruf (aus dem Repo-Wurzelordner): node pruefungen/fixtures/elektro-alt/erzeugen.mts
// Schreibt nur in dieses Verzeichnis, Tests laufen nicht darüber.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const BASIS = '90e89918e719f9f7af52487d61a7dea7310f4f4b'; // feat/elektro-werkstatt-design
const hier = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(hier, '..', '..', '..');

// Der Quelltext der Basis (quell/) wird ausserhalb des Repos entpackt, damit die
// Abhängigkeiten der Simulation (Register, Schaltplan) an ihrem Platz liegen.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'altmodell-'));
execFileSync('sh', ['-c', `git -C "${repo}" archive ${BASIS} quell | tar -x -C "${tmp}"`], { maxBuffer: 64 * 1024 * 1024 });
const simPfad = path.join(tmp, 'quell/bereiche/elektro/simulation.js');
const modellPfad = path.join(tmp, 'quell/bereiche/elektro/temperaturalarm-modell.js');

const require = createRequire(import.meta.url);
const Stromfluss = require(simPfad);
const code = fs.readFileSync(modellPfad, 'utf8');
type Modell = Record<string, any>;
const m: Modell = vm.runInNewContext(code + '\nTemperaturalarmModell;', { Stromfluss, structuredClone, Math, Object, Map, Set });

const ziel = hier;
const schreibe = (name: string, projekt: unknown): void => {
  if (!m.istProjekt(projekt)) throw new Error('Basis-Modell verwirft ' + name);
  const text = m.exportieren(projekt);
  if (!m.importieren(text, 'pruefung')) throw new Error('Basis-Export lässt sich nicht importieren: ' + name);
  fs.writeFileSync(path.join(ziel, name + '.redion-elektro.json'), text + '\n');
  console.log('geschrieben: ' + name + '.redion-elektro.json (' + text.length + ' Zeichen)');
};

// 1. Motor-Minuterie: Beispiel aus dem Modell der Basis.
schreibe('motor-minuterie', m.beispiel('motor-minuterie', 'motorMinuterie'));

// 2. Drehstrommotor in Stern.
schreibe('drehstrom-stern', m.beispiel('drehstrom-stern', 'stern'));

// 3. Übung mit Lernkopie: eine Glocke, die beim Taster ertönen muss. Die Lernkopie
//    entsteht aus der Übung mit Arbeitsauftrag (so wie die Basis es anlegt).
let uebung: Modell = m.leer('uebung-glocke');
for (const [i, art] of ['quelle', 'taster', 'glocke'].entries()) {
  uebung = m.einfuegen(uebung, art, null, [140 + 200 * i, 200]);
}
uebung.adern = [
  { id: 'a1', von: 'G1:L', nach: 'S1:3', ziel: 'S1:3' },
  { id: 'a2', von: 'S1:4', nach: 'P1:X1', ziel: 'P1:X1' },
  { id: 'a3', von: 'P1:X2', nach: 'G1:N', ziel: 'G1:N' }
];
uebung.entwurf.auftrag = {
  text: 'Schliesse die Glocke an. Beim Drücken des Tasters muss sie ertönen.',
  muster: structuredClone(uebung.adern),
  start: uebung.adern.map((a: { id: string }) => a.id === 'a2' ? { ...a, nach: null, abgezogen: true } : a),
  prueffall: { signal: 'P1', aktiv: true, temperatur: 20, sekunden: 0, stellungen: { S1: 1 } }
};
const lernkopie = m.lernkopie('lernkopie-glocke', uebung);
if (!lernkopie) throw new Error('Lernkopie entsteht nicht');
schreibe('uebung-lernkopie', lernkopie);

// 4. Projekt mit Messungen am Motor (Durchgang und Spannung, wie im Messgerät gespeichert).
const messungen = m.beispiel('messungen-motor', 'motor');
messungen.messungen = [
  { art: 'messen', von: 'G1:L', nach: 'G1:N', wert: 230 },
  { art: 'durchgang', von: 'G1:N', nach: 'M1:U2', wert: true },
  { art: 'durchgang', von: 'G1:L', nach: 'M1:U1', wert: false }
];
schreibe('messungen-motor', messungen);

// 5. Eigenes Gerät: ein selbst angelegter Taster mit eigenen Klemmenbeschriftungen.
let eigen: Modell = m.leer('eigenes-geraet');
eigen = m.einfuegen(eigen, 'quelle', null, [140, 200]);
const geraet = m.eigenesGeraetEinsetzen(eigen, {
  id: 'hausklingel', name: 'Hausklingel-Taster', basis: 'taster', symbol: 'HK', klemmen: ['Klingel A', 'Klingel B']
}, [360, 200]);
if (!geraet) throw new Error('Eigenes Gerät wird nicht eingesetzt');
schreibe('eigenes-geraet', geraet);

// Das Temp-Verzeichnis wird nicht mehr gebraucht.
fs.rmSync(tmp, { recursive: true, force: true });
