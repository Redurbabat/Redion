/* Suite 635 — Schaltplan: Anschlussfang mit einstellbarem Radius
 * -------------------------------------------------------------------------
 * Regression fuer den zoomabhaengigen Leitungsfang. Laeuft ohne Browser:
 * Die echte TS-Schaltplan-Engine wird im Speicher transpiliert und mit
 * einem kleinen Fachzeichenregister ausgefuehrt, keine zweite Fanglogik.
 *
 *   node pruefungen/lauf/test635.mts
 * ------------------------------------------------------------------------- */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const ROOT = path.resolve(import.meta.dirname, '../..');
const enginePath = path.join(ROOT, 'src/bereiche/bloecke/arten/schaltplan.ts');
const editorPath = path.join(ROOT, 'src/bereiche/bloecke/arten/planflaeche.ts');
const source = fs.readFileSync(enginePath, 'utf8');
const editor = fs.readFileSync(editorPath, 'utf8');

/* Nur der Zeichnungs-Kern wird geladen: keine DOM- oder Browser-Testkopie.
 * Alle Terminalpositionen kommen aus dem echten anschluesseVon/anschlussOrt. */
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None }
}).outputText;
const globals: any = {
  window: {},
  Register: {
    fachzeichen: {
      RASTER: 10,
      holen: (name: string) => name === 'test-klemme'
        ? { anschluesse: [{ nr: '1' }, { nr: '2' }] } : null,
      anschlussLage: (_name: string, nr: string) =>
        nr === '1' ? { x: 0, y: 0 } : nr === '2' ? { x: 0, y: 60 } : null
    }
  }
};
vm.runInNewContext(js, globals, { filename: 'schaltplan.transpiliert.js', timeout: 4000 });
const schaltplan = globals.window.Schaltplan;
assert.equal(typeof schaltplan?.fangeAnschluss, 'function', 'Die echte Engine exportiert fangeAnschluss');

const teil = (id: string, x: number, y: number, zeichen = 'test-klemme') => ({
  id, zeichen, x, y, drehung: 0, gespiegelt: false, bmk: id,
  nummern: {}, gruppe: '', ebene: 'plan'
});
const plan = (...teile: any[]) => ({
  art: 'stromlauf-aufgeloest', breite: 800, hoehe: 600, teile,
  leitungen: [], texte: [], ebenen: []
});
const einzel = plan(teil('T1', 100, 100));
const fange = (p: { x: number; y: number }, radius?: number, pl = einzel) =>
  schaltplan.fangeAnschluss(pl, p, radius);

test('Alter Aufruf ohne Radius behaelt den bisherigen Standard 14', () => {
  assert.equal(fange({ x: 113, y: 100 })?.teil, 'T1');
  assert.equal(fange({ x: 115, y: 100 }), null);
});

test('Kleinerer Fangradius vermeidet ungewolltes Verbinden', () => {
  assert.equal(fange({ x: 103, y: 100 }, 3)?.nr, '1');
  assert.equal(fange({ x: 104, y: 100 }, 3), null);
  assert.equal(fange({ x: 100, y: 100 }, 0)?.teil, 'T1');
  assert.equal(fange({ x: 101, y: 100 }, 0), null);
  assert.equal(fange({ x: 101, y: 100 }, -4), null);
});

test('Groesserer Touch-Radius faengt auch weiter entfernte Klemmen', () => {
  assert.equal(fange({ x: 123, y: 100 }, 24)?.nr, '1');
  assert.equal(fange({ x: 125, y: 100 }, 24), null);
});

test('Der geometrisch naechste Anschluss gewinnt, nicht der erste', () => {
  const zwei = plan(teil('T1', 100, 100), teil('T2', 140, 100));
  const hit = fange({ x: 132, y: 100 }, 40, zwei);
  assert.equal(hit?.teil, 'T2');
  assert.equal(hit?.nr, '1');
  assert.equal(hit?.x, 140);
  assert.equal(hit?.y, 100);
});

test('Nicht registrierte Fachzeichen werden sicher ignoriert', () => {
  const leer = plan(teil('X', 100, 100, 'unbekannt'));
  assert.equal(fange({ x: 100, y: 100 }, 24, leer), null);
});

test('Ausgeblendete Bauteile duerfen keine Leitungsanschluesse fangen', () => {
  const verstecktes = { ...teil('X1', 100, 100), ebene: 'loesung' };
  const schichten: any = plan(verstecktes);
  schichten.ebenen = [
    { id: 'plan', name: 'Plan', farbe: '#000', sichtbar: true },
    { id: 'loesung', name: 'Loesung', farbe: '#0a0', sichtbar: false }
  ];
  assert.equal(fange({ x: 100, y: 100 }, 24, schichten), null);
  schichten.ebenen[1].sichtbar = true;
  assert.equal(fange({ x: 100, y: 100 }, 24, schichten)?.teil, 'X1');
});

test('Sichtbare Anschlussklemme gewinnt gegen naehere unsichtbare Klemme', () => {
  const schichten: any = plan(
    teil('S1', 100, 100),
    { ...teil('X1', 108, 100), ebene: 'loesung' }
  );
  schichten.ebenen = [{ id: 'loesung', name: 'Loesung', farbe: '#0a0', sichtbar: false }];
  assert.equal(fange({ x: 108, y: 100 }, 12, schichten)?.teil, 'S1');
});

test('Ausgeliefertes Schaltplan-JavaScript faengt die gleichen sichtbaren Klemmen', () => {
  /* Anders als der transpilierten TS-Test prueft dieser Lauf die tatsaechlich
     von index.html geladene Datei. Ein vergessenes npm run bauen:ts darf
     den Anschlussfang nicht unbemerkt in der alten Fassung lassen. */
  const jsPfad = path.join(ROOT, 'quell/bereiche/bloecke/arten/schaltplan.js');
  const liveGlobals: any = { window: {}, Register: globals.Register };
  vm.runInNewContext(fs.readFileSync(jsPfad, 'utf8'), liveGlobals, {
    filename: 'schaltplan.ausgeliefert.js', timeout: 4000
  });
  const live = liveGlobals.window.Schaltplan;
  assert.equal(typeof live?.fangeAnschluss, 'function');

  const mehrere: any = plan(
    teil('sichtbar', 100, 100),
    { ...teil('unsichtbar', 108, 100), ebene: 'loesung' }
  );
  mehrere.ebenen = [{ id: 'loesung', sichtbar: false }];
  for (const [punkt, radius] of [
    [{ x: 108, y: 100 }, 12],
    [{ x: 100, y: 100 }, 0],
    [{ x: 113, y: 100 }, 14],
    [{ x: 125, y: 100 }, 24],
    [{ x: 100, y: 100 }, -5]
  ] as const) {
    const erwartet = schaltplan.fangeAnschluss(mehrere, punkt, radius);
    const gefunden = live.fangeAnschluss(mehrere, punkt, radius);
    assert.equal(gefunden?.teil ?? null, erwartet?.teil ?? null,
      'Generiertes JS muss dieselben Bauteil-IDs wie TypeScript fangen');
    assert.equal(gefunden?.nr ?? null, erwartet?.nr ?? null,
      'Generiertes JS muss dieselben Klemmennummern wie TypeScript fangen');
  }
  const nurVersteckt: any = plan({ ...teil('X1', 100, 100), ebene: 'loesung' });
  nurVersteckt.ebenen = [{ id: 'loesung', sichtbar: false }];
  assert.equal(live.fangeAnschluss(nurVersteckt, { x: 100, y: 100 }, 24), null);
});

test('Planflaeche benutzt denselben Radius bei Start, Vorschau, Ende und Messspitze', () => {
  const verwendungen = editor.match(/anschlussFangRadius\(svg, e\.pointerType\)/g) || [];
  // Die Spannungsmessung faengt eine Klemme wie das Leitungszeichnen.
  assert.equal(verwendungen.length, 4);
  assert.match(editor, /if \(spannungsmodus\) \{\s*const fang = Schaltplan\.fangeAnschluss\(z\.plan, roh, anschlussFangRadius\(svg, e\.pointerType\)\);/);
  assert.match(editor, /fangeAnschluss\(z\.plan, roh, anschlussFangRadius\(svg, e\.pointerType\)\)/);
  assert.match(editor, /getScreenCTM\(\)/);
  assert.match(editor, /if \(!svg\) \{ male\(\); return; \}/);
});
