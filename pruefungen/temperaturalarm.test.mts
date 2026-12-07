import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const Stromfluss = require('../quell/bereiche/elektro/simulation.js');
const code = fs.readFileSync(new URL('../quell/bereiche/elektro/temperaturalarm-modell.js', import.meta.url), 'utf8');
const m = vm.runInNewContext(code + '\nTemperaturalarmModell;', { Stromfluss, structuredClone, Math, Object, Map, Set });

test('10.8 · Aufgabe 2: auslösen, quittieren, Selbsthaltung und Rückstellung', () => {
  const projekt = m.fabrik('test-10-8', 'fertig');
  const kalt = m.rechnen(projekt, 49, false, {});
  assert.equal(kalt.konvergiert, true, kalt.fehler);
  assert.equal(kalt.spulen.K1, false);
  assert.equal(kalt.werte.P1.fliesst, false);
  assert.equal(kalt.werte.P2.fliesst, false);
  assert.ok(Math.abs(m.spannung(projekt, kalt, 'B1:1', 'B1:2') - 24) < 0.01);

  const heiss = m.rechnen(projekt, 50, false, kalt.spulen);
  assert.equal(heiss.spulen.K1, true);
  assert.equal(heiss.werte.P1.fliesst, true);
  assert.equal(heiss.werte.P2.fliesst, true);
  const strom = m.aderstroeme(projekt, heiss);
  assert.ok(strom.get('a17') > 0);
  assert.ok(strom.get('a1') > strom.get('a17'));
  assert.equal(strom.get('a14'), 0);

  const druck = m.rechnen(projekt, 50, true, heiss.spulen);
  const quittiert = m.rechnen(projekt, 50, false, druck.spulen);
  assert.equal(quittiert.spulen.K2, true);
  assert.equal(quittiert.werte.P1.fliesst, true);
  assert.equal(quittiert.werte.P2.fliesst, false);
  assert.equal(m.aderstroeme(projekt, quittiert).get('a17'), 0);
  assert.ok(m.aderstroeme(projekt, quittiert).get('a13') > 0);

  const abgekuehlt = m.rechnen(projekt, 49, false, quittiert.spulen);
  assert.equal(abgekuehlt.spulen.K2, false);
  assert.equal(abgekuehlt.werte.P1.fliesst, false);
  assert.equal(m.rechnen(projekt, 50, false, abgekuehlt.spulen).werte.P2.fliesst, true);
});

test('Ader abziehen und anschliessen ändert nur die betroffenen Zweige', () => {
  const projekt = m.fabrik('test-ader', 'fertig');
  const a = projekt.adern.find((a: { id: string }) => a.id === 'a25');
  a.nach = null;
  const ab = m.rechnen(projekt, 65, false, {});
  assert.equal(ab.werte.P1.fliesst, true);
  assert.equal(ab.werte.P2.fliesst, false);
  assert.equal(m.aderstroeme(projekt, ab).get('a17'), 0);
  assert.equal(m.aderstroeme(projekt, ab).get('a25'), 0);
  a.nach = a.ziel;
  const an = m.rechnen(projekt, 65, false, {});
  assert.equal(an.werte.P2.fliesst, true);
});

test('Ideale Paralleldrähte haben keinen eindeutig bestimmbaren Einzelstrom', () => {
  const projekt = m.fabrik('test-parallel', 'fertig');
  const original = projekt.adern.find((a: { id: string }) => a.id === 'a17');
  projekt.adern.push({ ...original, id: 'a26' });
  const strom = m.aderstroeme(projekt, m.rechnen(projekt, 65, false, {}));
  assert.equal(strom.get('a17'), null);
  assert.equal(strom.get('a26'), null);
  assert.ok(strom.get('a25') > 0);
});

test('Die automatische rechtwinklige Aderführung umgeht ein Schaltzeichen', () => {
  const start = [50, 150];
  const ziel = [350, 150];
  const rechteck = { links: 140, rechts: 240, oben: 110, unten: 185 };
  const wegpunkte = m.leitungsKnicke(start, ziel, [rechteck]);
  assert.equal(JSON.stringify(wegpunkte), '[[50,185],[350,185]]');
  assert.equal(JSON.stringify(m.orthogonal(start, ziel, wegpunkte)), '[[50,150],[50,185],[350,185],[350,150]]');
});

test('Aderkennzeichen folgen Quellklemmen und behalten ihre manuelle Beschriftung beim Teilen', () => {
  const projekt = m.beispiel('kennzeichen-adern', 'stern');
  const modell = m.fuerProjekt(projekt);
  const ableitung = modell.leiterKennzeichen(projekt);
  assert.deepEqual([...ableitung], [['a1', 'L1'], ['a2', 'L2'], ['a3', 'L3'], ['a4', 'PE']]);
  const ohneStrom = modell.takt(projekt, 20, {}, {}, {}, 0, false).ergebnis;
  assert.equal(modell.aderstroeme(projekt, ohneStrom).get('a2'), 0);
  assert.equal(modell.leiterKennzeichen(projekt).get('a2'), 'L2');
  const vorher = modell.takt(projekt, 20, {}, {}, {}).ergebnis;
  projekt.adern[0].kennzeichen = 'Steuer';
  projekt.adern[1].kennzeichen = null;
  assert.equal(modell.aderstroeme(projekt, modell.takt(projekt, 20, {}, {}, {}).ergebnis).get('a1'),
    modell.aderstroeme(projekt, vorher).get('a1'));
  const geteilt = m.abzweigen(projekt, [345, 210], 'a1').projekt;
  assert.equal(geteilt.adern.at(-1).kennzeichen, 'Steuer');
  assert.equal(m.fuerProjekt(geteilt).leiterKennzeichen(geteilt).get(geteilt.adern.at(-1).id), 'L1');
  const wieder = m.importieren(m.exportieren(geteilt), 'kennzeichen-import');
  assert.equal(wieder.adern[1].kennzeichen, null);
  assert.equal(wieder.adern.at(-1).kennzeichen, 'Steuer');
  wieder.adern[0].kennzeichen = 'L9';
  assert.equal(m.istProjekt(wieder), false);
});

test('Ein widersprüchlich verdrahteter Anschluss erhält keine automatische Phase', () => {
  const projekt = m.beispiel('kennzeichen-konflikt', 'stern');
  projekt.adern.push({ id: 'a7', von: 'G1:L1', nach: 'G1:L2', ziel: 'G1:L2' });
  const ableitung = m.fuerProjekt(projekt).leiterKennzeichen(projekt);
  assert.equal(ableitung.has('a1'), false);
  assert.equal(ableitung.has('a2'), false);
  assert.equal(ableitung.get('a3'), 'L3');
});

test('Ein neues Betriebsmittelkennzeichen erhält Adern, Schaltzustand und Orte', () => {
  const alt = m.beispiel('kennzeichen', 'stern');
  const neu = m.kennzeichenAendern(alt, 'M1', 'M2');
  assert.ok(neu && m.istProjekt(neu));
  assert.equal(neu.adern, alt.adern);
  assert.equal(neu.orte.M2, alt.orte.M1);
  assert.equal(neu.entwurf.front.M2, alt.entwurf.front.M1);
  const modell = m.fuerProjekt(neu);
  const stand = modell.takt(neu, 20, {}, {}, {});
  assert.equal(modell.pinNamen('M1:U1'), 'M2:U1');
  assert.ok(modell.stromweg(neu, stand.ergebnis, 'M2', modell.aderstroeme(neu, stand.ergebnis)).has('a1'));
  assert.equal(m.kennzeichenAendern(neu, 'M2', 'G1'), null);
});

test('Die Verdrahtungsübung hat Geräte und lose Adern und kann gespeichert werden', () => {
  const projekt = m.fabrik('test-uebung', 'uebung');
  const kopie = JSON.parse(JSON.stringify(projekt));
  assert.equal(m.istProjekt(kopie), true);
  assert.ok(kopie.adern.every((a: { nach: string | null }) => a.nach === null));
  assert.equal(m.rechnen(kopie, 65, true, {}).werte.P2.fliesst, false);
  kopie.adern[0].nach = 'ungueltig';
  assert.equal(m.istProjekt(kopie), false);
});

test('10.8 · Aufgabe 1: Zeitrelais läuft nur bei bestromter Spule und schliesst nach 180 s', () => {
  const modell = m.modelle.zeit;
  const projekt = modell.fabrik('zeit-soll', 'fertig');
  const erster = modell.schritt(projekt, 65, {}, {}, 0, 179);
  assert.equal(erster.sekunden, 179);
  assert.equal(erster.ergebnis.werte.P1.fliesst, true);
  assert.equal(erster.ergebnis.werte.P2.fliesst, false);
  const alarm = modell.schritt(projekt, 65, {}, erster.ergebnis.spulen, erster.sekunden, 1);
  assert.equal(alarm.sekunden, 180);
  assert.equal(alarm.ergebnis.werte.P2.fliesst, true);
  const kalt = modell.schritt(projekt, 49, {}, alarm.ergebnis.spulen, alarm.sekunden, 1);
  assert.equal(kalt.sekunden, 0);
  assert.equal(kalt.ergebnis.werte.P1.fliesst, false);
  assert.equal(kalt.ergebnis.werte.P2.fliesst, false);
  assert.equal(modell.schritt(projekt, 65, {}, kalt.ergebnis.spulen, kalt.sekunden, 1).ergebnis.werte.P2.fliesst, false);
  const defekt = modell.fabrik('zeit-fehler', 'fehler');
  const ohneSpule = modell.schritt(defekt, 65, {}, {}, 0, 180);
  assert.equal(ohneSpule.sekunden, 0);
  assert.equal(ohneSpule.ergebnis.werte.P1.fliesst, true);
  assert.equal(ohneSpule.ergebnis.werte.P2.fliesst, false);
});

test('10.9 · Aufgabe 3: vier getrennte Bedienungen und ein offener Lampenrückleiter', () => {
  const modell = m.modelle.besuch;
  const projekt = modell.fabrik('besuch-soll', 'fertig');
  const aktiv = (p: unknown, stellungen: Record<string, number>) => {
    const { ergebnis } = modell.schritt(p, 20, stellungen, {}, 0);
    assert.equal(ergebnis.konvergiert, true, ergebnis.fehler);
    return Object.entries(ergebnis.werte).filter(([id, w]) => id.startsWith('P') && (w as { fliesst: boolean }).fliesst)
      .map(([id]) => id).sort();
  };
  assert.deepEqual(aktiv(projekt, {}), []);
  assert.deepEqual(aktiv(projekt, { S1: 1 }), ['P1']);
  assert.deepEqual(aktiv(projekt, { S2: 1 }), ['P2', 'P3']);
  assert.deepEqual(aktiv(projekt, { S3: 1 }), ['P4', 'P5']);
  assert.deepEqual(aktiv(projekt, { S4: 1 }), ['P6', 'P7']);
  assert.deepEqual(aktiv(projekt, { S3: 1, S4: 1 }), ['P4', 'P5', 'P6', 'P7']);
  const defekt = modell.fabrik('besuch-fehler', 'fehler');
  assert.deepEqual(aktiv(defekt, { S3: 1 }), ['P4']);
});

test('10.9 · Aufgabe 4: Büro an 12 V und Werkstatt über Q1 an 230 V', () => {
  const modell = m.modelle.ruf;
  const projekt = modell.fabrik('ruf-soll', 'fertig');
  const buero = modell.schritt(projekt, 20, { S1: 1 }, {}, 0).ergebnis;
  assert.equal(buero.konvergiert, true, buero.fehler);
  assert.ok(Math.abs(buero.werte.P2.Ubetrag - 12) < 0.01);
  assert.equal(buero.werte.P1.fliesst, false);
  assert.equal(buero.spulen.Q1, false);
  const werkstatt = modell.schritt(projekt, 20, { S1: 1, S2: 1 }, {}, 0).ergebnis;
  assert.equal(werkstatt.spulen.Q1, true);
  assert.ok(Math.abs(werkstatt.werte.P1.Ubetrag - 230) < 0.01);
  assert.equal(werkstatt.werte.P2.fliesst, false);
  const adern = modell.aderstroeme(projekt, werkstatt);
  assert.ok(adern.get('a5') > 0 && adern.get('a13') > 0);
  const losgelassen = modell.schritt(projekt, 20, { S2: 1 }, werkstatt.spulen, 0).ergebnis;
  assert.equal(losgelassen.werte.P1.fliesst, false);
  const defekt = modell.fabrik('ruf-fehler', 'fehler');
  const ohneSchuetz = modell.schritt(defekt, 20, { S1: 1, S2: 1 }, {}, 0).ergebnis;
  assert.equal(ohneSchuetz.spulen.Q1, false);
  assert.equal(ohneSchuetz.werte.P1.fliesst, false);
});

test('Vier Vorlagen teilen ein Speicherformat. Frühere Alarmprojekte bleiben gültig.', () => {
  for (const code of m.codes) {
    const modell = m.modelle[code];
    for (const art of ['fertig', 'uebung', 'fehler']) {
      const p = JSON.parse(JSON.stringify(modell.fabrik('vorlage-' + code, art)));
      assert.equal(m.istProjekt(p), true);
      assert.equal(m.aufgabeVon(p), code);
      if (art === 'fehler') {
        const lose = p.adern.filter((a: { nach: string | null }) => a.nach === null);
        assert.equal(lose.length, 1);
        assert.equal(lose[0].ziel, modell.fehler);
        assert.equal(modell.vorlagenZiel(lose[0]), modell.fehler);
      }
    }
  }
  const alt = m.fabrik('alarm-alt', 'fertig');
  delete alt.aufgabe;
  assert.equal(m.istProjekt(alt), true);
  assert.equal(m.aufgabeVon(alt), 'alarm');
  alt.aufgabe = 'unbekannt';
  assert.equal(m.istProjekt(alt), false);
});

function rufEntwurf() {
  let p = m.leer('freie-uebung');
  for (const [i, art] of ['quelle', 'taster', 'glocke'].entries()) {
    p = m.einfuegen(p, art, null, [140 + 200 * i, 200]);
    assert.ok(m.istProjekt(p));
  }
  p.adern = [
    { id: 'a1', von: 'G1:L', nach: 'S1:3', ziel: 'S1:3' },
    { id: 'a2', von: 'S1:4', nach: 'P1:X1', ziel: 'P1:X1' },
    { id: 'a3', von: 'P1:X2', nach: 'G1:N', ziel: 'G1:N' }
  ];
  return p;
}

test('Eigene Rufanlage: frei verdrahtet, Drehung verschiebt Klemmen und Abzweig erhält den Strom', () => {
  let projekt = rufEntwurf();
  const initial = m.fuerProjekt(projekt);
  assert.deepEqual(Array.from(initial.pinKoordinaten('S1:3')), [340, 170]);
  projekt.entwurf.teile[1].drehung = 90;
  const nachDrehung = m.fuerProjekt(projekt);
  assert.deepEqual(Array.from(nachDrehung.pinKoordinaten('S1:3')), [370, 200]);
  assert.equal(nachDrehung.takt(projekt, 20, {}, {}, {}).ergebnis.werte.P1.fliesst, false);
  const aktiv = nachDrehung.takt(projekt, 20, { S1: 1 }, {}, {}).ergebnis;
  assert.equal(aktiv.werte.P1.fliesst, true);
  assert.ok(Math.abs(nachDrehung.spannung(projekt, aktiv, 'P1:X1', 'P1:X2') - 24) < 0.01);
  projekt = m.abzweigen(projekt, [220, 185], 'a1').projekt;
  assert.equal(projekt.adern.length, 4);
  const modell = m.fuerProjekt(projekt);
  const result = modell.takt(projekt, 20, { S1: 1 }, {}, {}).ergebnis;
  const stroeme = modell.aderstroeme(projekt, result);
  assert.ok(stroeme.get('a1') > 0);
  assert.ok(Math.abs(stroeme.get('a1') - stroeme.get('a4')) < 1e-8);
  const ohneTaster = m.entfernen(projekt, 'S1', false);
  assert.equal(ohneTaster.adern.length, 2);
  assert.ok(m.istProjekt(ohneTaster));
});

test('Eigene Lernaufgabe prüft ihren Soll-Zustand und bewahrt Muster und Start unabhängig', () => {
  const vorlage = rufEntwurf();
  vorlage.entwurf.auftrag = {
    text: 'Schliesse die Glocke an. Beim Drücken des Tasters muss sie ertönen.',
    muster: structuredClone(vorlage.adern),
    start: vorlage.adern.map((a: { id: string }) => a.id === 'a2' ? { ...a, nach: null, abgezogen: true } : a),
    prueffall: { signal: 'P1', aktiv: true, temperatur: 20, sekunden: 0, stellungen: { S1: 1 } }
  };
  const lernkopie = m.lernkopie('lernkopie-1', vorlage);
  assert.ok(m.istProjekt(lernkopie));
  assert.equal(m.pruefen(lernkopie).bestanden, false);
  assert.equal(m.fuerProjekt(lernkopie).vorlagenZiel(lernkopie.adern[1]), 'P1:X1');
  lernkopie.adern[1].nach = 'P1:X1';
  assert.equal(m.pruefen(lernkopie).bestanden, true);
  assert.equal(vorlage.entwurf.auftrag.start[1].nach, null);
  assert.equal(vorlage.entwurf.auftrag.muster[1].nach, 'P1:X1');
  assert.ok(m.istProjekt(vorlage));
  const importiert = m.importieren(m.exportieren(lernkopie), 'importierte-kopie');
  assert.ok(m.istProjekt(importiert));
  assert.equal(m.pruefen(importiert).bestanden, true);
  assert.notEqual(importiert.id, lernkopie.id);
  assert.equal(m.importieren(m.exportieren(lernkopie).replace('"version": 1', '"version": 2'), 'neue-version'), null);
  const beschaedigt = JSON.parse(m.exportieren(lernkopie));
  beschaedigt.projekt.adern[1].nach = 'F1:fehlt';
  assert.equal(m.importieren(JSON.stringify(beschaedigt), 'ungueltig'), null);
});

test('Bearbeitbare Kopien der Lehrmittelvorlagen behalten Geräte-IDs und Rechenverhalten', () => {
  for (const code of m.codes) {
    const lehrmittel = m.modelle[code];
    const original = lehrmittel.fabrik('original-' + code, 'fertig');
    const kopie = m.kopie('kopie-' + code, original, original.orte);
    assert.ok(m.istProjekt(kopie), code);
    assert.equal(m.aufgabeVon(kopie), 'eigen');
    const stellung = { S1: 1, S2: 1, S3: 1, S4: 1 };
    const vor = lehrmittel.takt(original, 60, stellung, {}, {}, 180).ergebnis;
    const nach = m.fuerProjekt(kopie).takt(kopie, 60, stellung, {}, {}, 180).ergebnis;
    assert.equal(nach.ok, true);
    for (const id of Object.keys(vor.werte)) assert.equal(nach.werte[id].fliesst, vor.werte[id].fliesst, code + ':' + id);
    kopie.adern[0].nach = null;
    assert.notEqual(original.adern[0].nach, null);
  }
});

test('Zwei frei verdrahtete Zeitrelais schalten ihre eigenen Kontakte mit getrennten Verzögerungen', () => {
  let p = m.leer('zwei-zeitrelais');
  for (const [index, [art, relay]] of [
    ['quelle', null], ['zeitrelais', null], ['zeitrelais', null], ['schliesser', 'K1'],
    ['schliesser', 'K2'], ['lampe', null], ['horn', null]
  ].entries()) p = m.einfuegen(p, art, relay, [80 + index * 100, 250]);
  assert.ok(m.istProjekt(p));
  p.entwurf.teile.find((t: { id: string }) => t.id === 'K1').werte.dauer = 5;
  p.entwurf.teile.find((t: { id: string }) => t.id === 'K2').werte.dauer = 10;
  p.adern = [['G1:L', 'K1:A1'], ['G1:L', 'K2:A1'], ['K1:A2', 'G1:N'], ['K2:A2', 'G1:N'],
    ['G1:L', 'K1k1:13'], ['K1k1:14', 'P1:X1'], ['P1:X2', 'G1:N'],
    ['G1:L', 'K2k1:13'], ['K2k1:14', 'P2:X1'], ['P2:X2', 'G1:N']]
    .map(([von, nach], i) => ({ id: 'a' + (i + 1), von, nach, ziel: nach }));
  const modell = m.fuerProjekt(p);
  const zuerst = modell.takt(p, 20, {}, {}, {}, 5);
  assert.equal(zuerst.ergebnis.werte.P1.fliesst, true);
  assert.equal(zuerst.ergebnis.werte.P2.fliesst, false);
  const danach = modell.takt(p, 20, {}, zuerst.ergebnis.spulen, zuerst.uhren, 5);
  assert.equal(danach.ergebnis.werte.P2.fliesst, true);
});

test('Wegpunkte und Zeichenplan bleiben beim Export erhalten und Kreuzungen verdrahten nichts', () => {
  const p = m.beispiel('wege', 'motor');
  p.adern[0].wegpunkte = [[120, 180], [480, 180]];
  p.entwurf.plan = { marken: [{ id: 'z1', art: 'wand', von: [120, 180], nach: [480, 180] }] };
  const kopie = m.importieren(m.exportieren(p), 'wege-import');
  assert.ok(kopie);
  assert.equal(JSON.stringify(kopie.adern[0].wegpunkte), JSON.stringify(p.adern[0].wegpunkte));
  assert.equal(JSON.stringify(kopie.entwurf.plan), JSON.stringify(p.entwurf.plan));
  const weg = m.orthogonal([0, 0], [60, 60], [[40, 30]]);
  assert.ok(weg.slice(1).every((punkt: number[], i: number) => punkt[0] === weg[i][0] || punkt[1] === weg[i][1]));
  assert.equal(m.kreuzungen([[0, 35], [70, 35]], [[30, 0], [30, 70]]).length, 1);
  assert.equal(m.kreuzungen([[0, 35], [30, 35]], [[30, 0], [30, 70]]).length, 0);
  assert.ok(m.pruefen(kopie).bestanden);
});

test('Stromstoss, Treppenhausautomat und Schütz erfüllen alle vorbereiteten Prüffälle', () => {
  for (const art of ['treppe', 'stoss', 'motor']) {
    const p = m.beispiel('beispiel-' + art, art);
    assert.ok(m.istProjekt(p), art);
    const ergebnis = m.pruefen(p);
    assert.equal(ergebnis.ergebnisse.length, 3);
    assert.equal(ergebnis.bestanden, true, JSON.stringify(ergebnis.ergebnisse));
    const lernkopie = m.lernkopie('lern-' + art, p);
    assert.ok(m.istProjekt(lernkopie), art);
    assert.equal(m.pruefen(lernkopie).bestanden, false);
    assert.ok(p.adern.every((a: { nach: string | null }) => a.nach));
  }
  const p = m.beispiel('zeit-nachlauf', 'treppe');
  const ma = m.fuerProjekt(p);
  const gedrueckt = ma.takt(p, 20, { S1: 1 }, {}, {});
  const wartet = ma.takt(p, 20, {}, gedrueckt.ergebnis.spulen, gedrueckt.uhren, 29);
  assert.equal(wartet.ergebnis.werte.P1.fliesst, true);
  assert.equal(wartet.uhren.K1, 1);
  const abgelaufen = ma.takt(p, 20, {}, wartet.ergebnis.spulen, wartet.uhren, 1);
  assert.equal(abgelaufen.ergebnis.werte.P1.fliesst, false);
});

test('Durchgang, Unterbrechungsdiagnose und das Amperemeter verwenden die echte Verdrahtung', () => {
  const p = m.beispiel('messungen', 'motor');
  const ma = m.fuerProjekt(p);
  const aus = ma.takt(p, 20, {}, {}, {}, 0, false).ergebnis;
  assert.equal(ma.spannung(p, aus, 'G1:L', 'G1:N'), 0);
  assert.equal(ma.durchgang(p, aus, 'G1:N', 'M1:U2'), true);
  assert.equal(ma.durchgang(p, aus, 'G1:L', 'M1:U1'), false);
  const fehler = structuredClone(p);
  const ader = fehler.adern.find((a: { nach: string }) => a.nach === 'M1:U1');
  ader.nach = null;
  const unterbrochen = ma.takt(fehler, 20, { S1: 1 }, {}, {}).ergebnis;
  assert.equal(ma.diagnose(fehler, unterbrochen, ma.pinTeile.get('M1:U1')).offen.id, ader.id);
  const gemessen = m.amperemeterEinsetzen(p, p.adern.find((a: { nach: string }) => a.nach === 'M1:U1'), [650, 260]);
  assert.ok(m.istProjekt(gemessen));
  const mo = m.fuerProjekt(gemessen);
  const e = mo.takt(gemessen, 20, { S1: 1 }, {}, {}).ergebnis;
  assert.ok(e.ok, e.fehler);
  assert.ok(Math.abs(e.werte.A1.Ibetrag - 24 / 66) < 0.01);
});

test('Eine Reihenklemme leitet den Strom durch beide Anschlussadern', () => {
  const p = m.einfuegen(m.beispiel('klemmen', 'motor'), 'reihenklemme', null, [500, 350]);
  const ader = p.adern.find((a: { von: string }) => a.von === 'M1:U2');
  const nach = ader.nach;
  ader.nach = ader.ziel = 'X1:1';
  p.adern.push({ id: m.naechsteAder(p), von: 'X1:2', nach, ziel: nach });
  assert.ok(m.istProjekt(p));
  const mo = m.fuerProjekt(p);
  const e = mo.takt(p, 20, { S1: 1 }, {}, {}).ergebnis;
  assert.ok(e.werte.M1.fliesst, e.fehler);
  const stroeme = mo.aderstroeme(p, e);
  assert.ok(Math.abs(stroeme.get(ader.id) - 24 / 66) < 0.01);
  assert.ok(Math.abs(stroeme.get(p.adern.at(-1).id) - 24 / 66) < 0.01);
});

test('Lehrmittel 15.1: Stern und Dreieck werden aus den einzelnen Adern berechnet', () => {
  for (const [art, spannung, strom] of [['stern', 230, 230 / 60], ['dreieck', Math.sqrt(3) * 230, 3 * 230 / 60]] as const) {
    const p = m.beispiel(art, art);
    assert.equal(m.istProjekt(p), true);
    const modell = m.fuerProjekt(p);
    const stand = modell.takt(p, 20, {}, {}, {});
    assert.equal(stand.ergebnis.ok, true, stand.ergebnis.fehler);
    const motor = modell.motorwerte(p, stand.ergebnis, modell.teile.find((t: { id: string }) => t.id === 'M1'));
    assert.equal(motor.art.toLowerCase(), art);
    assert.equal(motor.fehlt, undefined);
    assert.ok(motor.wicklungen.every((w: { volt: number }) => Math.abs(w.volt - spannung) < 0.1));
    const stroeme = modell.aderstroeme(p, stand.ergebnis);
    assert.ok(['a1','a2','a3'].every(id => Math.abs(stroeme.get(id) - strom) < 0.01));
    assert.equal(stroeme.get('a4'), 0);
    assert.ok(m.pruefen(p).bestanden);
    const lernkopie = m.lernkopie('lernen', p);
    assert.equal(lernkopie.adern.length, 4);
    assert.equal(m.pruefen(lernkopie).bestanden, false);
    const aus = modell.takt(p, 20, {}, {}, {}, 0, false);
    assert.equal(modell.spannung(p, aus.ergebnis, 'G1:L1', 'G1:L2'), 0);
  }
});

test('Verteilung löst Sicherung und FI/RCD durch verschiedene simulierte Messwerte aus', () => {
  const p = m.beispiel('verteilung', 'verteilung');
  assert.ok(m.istProjekt(p));
  const modell = m.fuerProjekt(p);
  const gesund = modell.takt(p, 20, {}, {}, {});
  assert.equal(gesund.ergebnis.ok, true, gesund.ergebnis.fehler);
  assert.equal(gesund.ergebnis.werte.P1.fliesst, true);
  assert.equal(Object.keys(gesund.schutz).length, 0);
  const ueberlast = modell.takt(p, 20, { S1: 1 }, {}, {});
  assert.equal(ueberlast.schutz.F2.art, 'Überstrom');
  assert.ok(ueberlast.schutz.F2.ampere > 10);
  assert.equal(ueberlast.schutz.F1, undefined);
  const bleibtAus = modell.takt(p, 20, {}, {}, {}, 0, true, ueberlast.schutz);
  assert.equal(bleibtAus.ergebnis.werte.P1.fliesst, false);
  const fehlerstrom = modell.takt(p, 20, { S2: 1 }, {}, {});
  assert.equal(fehlerstrom.schutz.F1.art, 'Fehlerstrom');
  assert.ok(Math.abs(fehlerstrom.schutz.F1.ampere - 230 / 3300) < 0.001);
  assert.equal(fehlerstrom.schutz.F2, undefined);
  assert.equal(fehlerstrom.ergebnis.werte.P1.fliesst, false);
});

test('Geführte Fehlersuche trennt genau die ausgewählte Ader und speichert echte Messungen', () => {
  const vorlage = m.beispiel('stern', 'stern');
  let p = m.diagnoseKopie('fehlersuche', vorlage);
  assert.ok(m.istProjekt(p));
  assert.equal(p.adern[1].nach, 'M1:V1');
  const modell = m.fuerProjekt(p);
  const live = modell.takt(p, 20, {}, {}, {});
  const motor = modell.motorwerte(p, live.ergebnis, modell.teile.find((t: { id: string }) => t.id === 'M1'));
  assert.equal(motor.fehlt.phase, 'L2');
  assert.equal(modell.aderstroeme(p, live.ergebnis).get('a2'), 0);
  const u = modell.spannung(p, live.ergebnis, 'G1:L1', 'G1:L2');
  assert.ok(Math.abs(u - Math.sqrt(3) * 230) < 0.1);
  assert.equal(m.diagnoseMessung(p, 'messen', 'G1:L1', 'G1:L3', u), null);
  p = m.diagnoseMessung(p, 'messen', 'G1:L2', 'G1:L1', u);
  const aus = modell.takt(p, 20, {}, {}, {}, 0, false);
  const durchgang = modell.durchgang(p, aus.ergebnis, 'G1:L2', 'M1:V1');
  assert.equal(durchgang, false);
  p = m.diagnoseMessung(p, 'durchgang', 'G1:L2', 'M1:V1', durchgang);
  p.entwurf.diagnoseStand.vermutung = 'a2';
  const importiert = m.importieren(m.exportieren(p), 'protokoll');
  assert.ok(importiert);
  assert.equal(importiert.entwurf.diagnoseStand.messungen.length, 2);
  assert.equal(importiert.entwurf.diagnoseStand.vermutung, 'a2');
  assert.equal(vorlage.entwurf.diagnoseStand, undefined);
});

test('Eigenes Gerät erhält stabile Anschluss-IDs, Massstab und Materialliste über die Projektdatei', () => {
  let p = m.einfuegen(m.leer('kalibrieren'), 'quelle', null, [110, 100]);
  const g = { id: 'custom-k1', name: 'Eigener Lastwiderstand', symbol: 'RL', basis: 'widerstand', klemmen: ['E', 'A'], widerstand: 48 };
  assert.ok(m.istEigenesGeraet(g));
  assert.equal(m.istEigenesGeraet({ ...g, bild: 'data:image/svg+xml;base64,AAAA' }), false);
  p = m.eigenesGeraetEinsetzen(p, g, [260, 100]);
  p.adern = [{ id: 'a1', von: 'G1:L', nach: 'R1:1', ziel: 'R1:1' }, { id: 'a2', von: 'R1:2', nach: 'G1:N', ziel: 'G1:N' }];
  p.kabel = [{ von: 'G1', nach: 'R1', punkte: [[110, 200], [260, 200]] }];
  p.entwurf.plan = { marken: [], kalibrierung: { von: [100,100], nach: [200,100], meter: 4 } };
  const i = m.importieren(m.exportieren(p), 'kalibrierter-import');
  assert.ok(i);
  const modell = m.fuerProjekt(i);
  assert.equal(modell.pinNamen('R1:1'), 'R1:E');
  const live = modell.takt(i, 20, {}, {}, {});
  assert.ok(Math.abs(live.ergebnis.werte.R1.Ibetrag - 0.5) < 0.001);
  assert.equal(m.materialliste(i).kabel[0].meter, 14);
  assert.ok(m.materialliste(i).geraete.some(([name,n]: [string,number]) => name === g.name && n === 1));
  const kaputt = structuredClone(i);
  kaputt.entwurf.plan.kalibrierung.nach = kaputt.entwurf.plan.kalibrierung.von;
  assert.equal(m.istProjekt(kaputt), false);
});

test('Motor-Minuterie: Tasterzweig diagnostizieren und reparieren', () => {
  const fertig = m.beispiel('motor-minuterie', 'motorMinuterie');
  const motor = m.fuerProjekt(fertig);
  const ruhe = motor.takt(fertig, 20, {}, {}, {}).ergebnis;
  const kontakt = motor.offenerVersorgungskontakt(fertig, ruhe, 'M1');
  assert.equal(kontakt?.von, 'Q1k1:1');
  assert.equal(kontakt?.nach, 'Q1k1:2');
  const an = motor.takt(fertig, 20, { S1: 1 }, {}, {}).ergebnis;
  assert.equal(motor.offenerVersorgungskontakt(fertig, an, 'M1'), null);
  assert.equal(m.pruefen(fertig).ergebnisse.length, 6);
  assert.equal(m.pruefen(fertig).bestanden, true);
  const uebung = m.lernkopie('teilweise', fertig);
  assert.ok(uebung.adern.length > 0 && uebung.adern.length < fertig.adern.length);
  const diagnose = m.diagnoseKopie('diagnose', fertig);
  assert.ok(m.importieren(m.exportieren(diagnose), 'import'));
  const faelle = m.pruefen(diagnose).ergebnisse;
  assert.equal(faelle.find((f: { name: string }) => f.name === 'Taster 1 startet Motor').bestanden, true);
  assert.equal(faelle.find((f: { name: string }) => f.name === 'Taster 2 startet Motor').bestanden, false);
  const reparatur = m.kopie('reparatur', diagnose, diagnose.entwurf.front);
  assert.equal(m.pruefen(reparatur).bestanden, true);
});

test('Minuterie BE: zweiter Taster setzt den Nachlauf erneut auf die eingestellte Dauer', () => {
  const p = m.beispiel('nachtriggern', 'motorMinuterie');
  const modell = m.fuerProjekt(p);
  let stand = modell.takt(p, 20, { S1: 1 }, {}, {});
  const weiter = (sekunden: number, stellungen = {}) => {
    stand = modell.takt(p, 20, stellungen, stand.ergebnis.spulen, stand.uhren, sekunden, true, stand.schutz);
  };
  weiter(18);
  assert.equal(stand.uhren.K1, 12);
  weiter(0, { S2: 1 });
  assert.equal(stand.uhren.K1, 30);
  weiter(29);
  assert.equal(stand.ergebnis.werte.M1.fliesst, true);
  weiter(1);
  assert.equal(stand.ergebnis.werte.M1.fliesst, false);
});

test('Kabelweg: Name und Adernzuordnung sind optional, überstehen Export und Import und werden geprüft', () => {
  const alt = m.fabrik('kabel-alt', 'fertig');
  alt.kabel = [{ von: 'S1', nach: 'P1', punkte: [[110, 200], [260, 200]] }];
  assert.equal(m.istProjekt(alt), true);
  assert.equal(m.importieren(m.exportieren(alt), 'kabel-alt-import').kabel[0].name, undefined);
  const benannt = structuredClone(alt);
  benannt.kabel[0] = { ...benannt.kabel[0], name: 'W7', adern: ['a1', 'a2'] };
  assert.equal(m.istProjekt(benannt), true);
  const wieder = m.importieren(m.exportieren(benannt), 'kabel-import');
  assert.equal(wieder.kabel[0].name, 'W7');
  assert.deepEqual([...wieder.kabel[0].adern], ['a1', 'a2']);
  assert.equal(m.istProjekt({ ...benannt, kabel: [{ ...benannt.kabel[0], name: 'x'.repeat(41) }] }), false);
  assert.equal(m.istProjekt({ ...benannt, kabel: [{ ...benannt.kabel[0], name: 7 }] }), false);
  assert.equal(m.importieren(m.exportieren({ ...benannt, kabel: [{ ...benannt.kabel[0], name: 'x'.repeat(41) }] }), 'zu-lang'), null);
});

// Werte aus dem vm-Kontext haben einen anderen Array-Prototyp; der Vergleich läuft über die JSON-Form.
const same = (a: any, b: any) => assert.equal(JSON.stringify(a), JSON.stringify(b));
test('Klemmenleisten: Nummern, Reihenfolge und Brücke bleiben über die Projektdatei erhalten', () => {
  let p = m.leer('klemmenleiste-test');
  for (const _ of [1, 2, 3]) p = m.einfuegen(p, 'reihenklemme', null, [300 + _ * 60, 200]);
  for (const id of ['X1', 'X2', 'X3']) p = m.klemmeLeisteSetzen(p, id, 'X1');
  assert.ok(m.istProjekt(p));
  same(m.klemmenLeisten(p).map((g: any) => [g.name, g.klemmen.map((t: any) => t.id)]), [['X1', ['X1', 'X2', 'X3']]]);

  p = m.klemmenNummerieren(p, 'X1');
  same(m.klemmenLeisten(p)[0].klemmen.map((t: any) => t.klemmennummer), [1, 2, 3]);
  p = m.klemmeVerschieben(p, 'X1', 1);
  same(m.klemmenLeisten(p)[0].klemmen.map((t: any) => t.id), ['X2', 'X1', 'X3']);
  same(m.klemmenLeisten(p)[0].klemmen.map((t: any) => t.klemmennummer), [1, 2, 3]);
  assert.equal(m.klemmeVerschieben(p, 'X2', -1), null);

  p = m.klemmeBruecke(p, 'X2');
  const br = p.adern.find((a: any) => a.bruecke);
  same([br.von, br.nach, br.bruecke], ['X2:1', 'X1:1', true]);
  assert.ok(m.istProjekt(p));
  assert.equal(m.klemmeBruecke(p, 'X2').adern.length, p.adern.length - 1, 'zweiter Aufruf löst die Brücke');
  assert.equal(m.klemmeBruecke(p, 'X3'), null, 'letzte Klemme hat keine nächste');

  const zurueck = m.importieren(m.exportieren(p), p.id);
  assert.ok(zurueck, 'Export und Import lehnen das Projekt nicht ab');
  same(zurueck.entwurf.teile.map((t: any) => [t.id, t.leiste, t.klemmennummer]),
    p.entwurf.teile.map((t: any) => [t.id, t.leiste, t.klemmennummer]));
  assert.equal(zurueck.adern.find((a: any) => a.bruecke).nach, 'X1:1');
});

test('Klemmenleisten: ungültige Werte werden abgelehnt, alte Projekte laden unverändert', () => {
  const alt = m.beispiel('klemmen', 'motor');
  assert.ok(m.istProjekt(alt));
  assert.equal(alt.entwurf.teile.some((t: any) => 'leiste' in t || 'klemmennummer' in t), false);
  let p = m.einfuegen(alt, 'reihenklemme', null, [500, 300]);
  const x = () => structuredClone(p);
  const zu = (aender: any) => { const k = x(); aender(k); return m.istProjekt(k); };
  assert.equal(zu((k: any) => { k.entwurf.teile.at(-1).leiste = 'Eine zu lange Leiste'; }), false);
  assert.equal(zu((k: any) => { k.entwurf.teile.at(-1).leiste = '   '; }), false);
  assert.equal(zu((k: any) => { k.entwurf.teile.at(-1).klemmennummer = 0; }), false);
  assert.equal(zu((k: any) => { k.entwurf.teile.at(-1).klemmennummer = 1.5; }), false);
  assert.equal(zu((k: any) => { k.adern.push({ id: m.naechsteAder(k), von: 'X1:1', nach: 'X1:2', ziel: 'X1:2', bruecke: 'ja' }); }), false);
  assert.equal(zu((k: any) => { k.adern.push({ id: m.naechsteAder(k), von: 'X1:1', nach: null, ziel: 'X1:2', bruecke: true }); }), false);
  assert.equal(zu((k: any) => { k.entwurf.teile.at(-1).leiste = 'X1'; k.entwurf.teile.at(-1).klemmennummer = 1; }), true);
});

/* ---- Gerätewerte, Motorschutz, Endschalter, Wahlschalter, Katalog-Alarm ---- */

const verdrahtet = (p: any, kanten: string[][]) => {
  p.adern = kanten.map(([von, nach], i) => ({ id: 'a' + (i + 1), von, nach, ziel: nach }));
  return p;
};
/** Ein Rechenschritt für ein eigenes Projekt, ohne Zeit. */
const rechne = (p: any, temp: number, spulen: Record<string, boolean> = {}, stellungen: Record<string, number> = {}) =>
  m.fuerProjekt(p).takt(p, temp, stellungen, spulen, {}, 0).ergebnis;
const kopieMit = (p: any, teil: string, werte: Record<string, number | undefined>) => {
  const k = structuredClone(p);
  const t = k.entwurf.teile.find((x: { id: string }) => x.id === teil);
  for (const [key, wert] of Object.entries(werte)) {
    if (wert === undefined) delete t.werte[key];
    else t.werte[key] = wert;
  }
  return k;
};

test('Gerätewerte: Leistung P rechnet R = Un² / P, ohne P bleibt der Standardwert', () => {
  let p = m.einfuegen(m.leer('lampe-p'), 'quelle', null, [80, 250]);
  p = m.einfuegen(p, 'lampe', null, [300, 250]);
  p = verdrahtet(p, [['G1:L', 'P1:X1'], ['P1:X2', 'G1:N']]);
  assert.ok(m.istProjekt(p));
  // Ohne P: R = 529 Ω wie bisher, bei 24 V also etwa 1,1 W.
  assert.ok(Math.abs(rechne(p, 20, {}).werte.P1.P - 24 * 24 / 529) < 0.01);
  const mit = kopieMit(p, 'P1', { P: 100 });
  assert.ok(m.istProjekt(mit));
  assert.ok(Math.abs(rechne(mit, 20, {}).werte.P1.P - 100) < 0.01);
  for (const wert of [0, -5, 100001]) assert.equal(m.istProjekt(kopieMit(p, 'P1', { P: wert })), false, 'P=' + wert);
  const zurueck = m.importieren(m.exportieren(mit), 'import');
  assert.equal(zurueck.entwurf.teile.find((t: { id: string }) => t.id === 'P1').werte.P, 100);
});

test('Gerätewerte: Ein Motor mit mehr Leistung zieht mehr Strom und löst die Sicherung mit kleinem In aus', () => {
  let p = m.einfuegen(m.leer('motor-p'), 'quelle', null, [80, 250]);
  p = m.einfuegen(p, 'sicherung', null, [260, 250]);
  p = m.einfuegen(p, 'motor', null, [440, 250]);
  p = verdrahtet(p, [['G1:L', 'F1:1'], ['F1:2', 'M1:U1'], ['M1:U2', 'G1:N']]);
  assert.ok(m.istProjekt(p));
  const schwach = m.fuerProjekt(kopieMit(p, 'M1', { P: 100 })).takt(kopieMit(p, 'M1', { P: 100 }), 20, {}, {}, {}, 0);
  assert.equal(schwach.schutz.F1, undefined);
  assert.ok(Math.abs(m.aderstroeme(kopieMit(p, 'M1', { P: 100 }), schwach.ergebnis).get('a2') - 100 / 24) < 0.01);
  const starkP = kopieMit(p, 'M1', { P: 750 });
  const stark = m.fuerProjekt(starkP).takt(starkP, 20, {}, {}, {}, 0);
  assert.equal(stark.schutz.F1.art, 'Überstrom');
  assert.ok(Math.abs(stark.schutz.F1.ampere - 750 / 24) < 0.1);
});

test('Motorschutzschalter löst erst nach der eingestellten Zeit aus, nicht sofort', () => {
  let p = m.einfuegen(m.leer('motorschutz'), 'quelle', null, [80, 250]);
  p = m.einfuegen(p, 'motorschutz', null, [260, 250]);
  p = m.einfuegen(p, 'lampe', null, [440, 250]);
  p = kopieMit(p, 'P1', { P: 100 });
  p = verdrahtet(p, [['G1:L', 'Q1:1'], ['Q1:2', 'P1:X1'], ['P1:X2', 'G1:N']]);
  assert.ok(m.istProjekt(p));
  assert.equal(p.entwurf.teile.find((t: { id: string }) => t.id === 'Q1').katalog, 'motorschutz');
  const modell = m.fuerProjekt(p);
  let schutz = {}, uhren = {}, spulen = {};
  for (let s = 1; s <= 4; s++) {
    const r = modell.takt(p, 20, {}, spulen, uhren, 1, true, schutz);
    assert.equal(r.schutz.Q1, undefined, 'nach ' + s + ' s noch nicht ausgelöst');
    assert.equal(r.ergebnis.werte.P1.fliesst, true, 'nach ' + s + ' s leuchtet die Lampe');
    ({ spulen, uhren, schutz } = r);
  }
  const fuenf = modell.takt(p, 20, {}, spulen, uhren, 1, true, schutz);
  assert.equal(fuenf.schutz.Q1?.art, 'Überstrom');
  assert.equal(fuenf.ergebnis.werte.P1.fliesst, false);
  // Die Schutz-Rücksetzung der Werkstatt setzt Schutz und Zeit zurück.
  assert.equal(modell.takt(p, 20, {}, {}, {}, 0, true, {}).ergebnis.werte.P1.fliesst, true);
});

test('Endschalter: rastender Schliesser an 13 und 14, bedienbar wie ein Schalter', () => {
  let p = m.einfuegen(m.leer('endschalter'), 'quelle', null, [80, 250]);
  p = m.einfuegen(p, 'endschalter', null, [260, 250]);
  p = m.einfuegen(p, 'lampe', null, [440, 250]);
  p = verdrahtet(p, [['G1:L', 'B1:13'], ['B1:14', 'P1:X1'], ['P1:X2', 'G1:N']]);
  assert.ok(m.istProjekt(p));
  assert.equal(m.katalog.endschalter.nr, '13 14');
  assert.equal(m.katalog.endschalter.praefix, 'B');
  const modell = m.fuerProjekt(p);
  assert.equal(modell.bedienung.find((b: { id: string }) => b.id === 'B1')?.art, 'schalter');
  assert.equal(modell.takt(p, 20, { B1: 0 }, {}, {}, 0).ergebnis.werte.P1.fliesst, false);
  assert.equal(modell.takt(p, 20, { B1: 1 }, {}, {}, 0).ergebnis.werte.P1.fliesst, true);
});

test('Wahlschalter: drei Stellungen, 0 verbindet nichts, 1 verbindet C mit 1, 2 mit 2', () => {
  let p = m.einfuegen(m.leer('wahl'), 'quelle', null, [80, 250]);
  p = m.einfuegen(p, 'wahlschalter', null, [260, 250]);
  p = m.einfuegen(p, 'lampe', null, [440, 150]);
  p = m.einfuegen(p, 'lampe', null, [440, 350]);
  p = verdrahtet(p, [['G1:L', 'S1:C'], ['S1:1', 'P1:X1'], ['S1:2', 'P2:X1'], ['P1:X2', 'G1:N'], ['P2:X2', 'G1:N']]);
  assert.ok(m.istProjekt(p));
  assert.equal(m.katalog.wahlschalter.nr, 'C 1 2');
  assert.equal(m.katalog.wahlschalter.praefix, 'S');
  const modell = m.fuerProjekt(p);
  assert.equal(modell.bedienung.find((b: { id: string }) => b.id === 'S1')?.stufen, 3);
  const [null0, eins, zwei] = [0, 1, 2].map(st => modell.takt(p, 20, { S1: st }, {}, {}, 0).ergebnis.werte);
  assert.equal(null0.P1.fliesst, false);
  assert.equal(null0.P2.fliesst, false);
  assert.equal(eins.P1.fliesst, true);
  assert.equal(eins.P2.fliesst, false);
  assert.equal(zwei.P1.fliesst, false);
  assert.equal(zwei.P2.fliesst, true);
});

test('Temperatur-Alarm aus Katalogteilen in einem leeren Projekt: Hupe ab der Schaltschwelle', () => {
  let p = m.einfuegen(m.leer('alarm-katalog'), 'quelle', null, [80, 250]);
  p = m.einfuegen(p, 'fuehler', null, [200, 120]);
  p = m.einfuegen(p, 'relais', null, [200, 380]);
  p = m.einfuegen(p, 'schliesser', 'K1', [360, 120]);
  p = m.einfuegen(p, 'horn', null, [520, 120]);
  p = verdrahtet(p, [['G1:L', 'B1:1'], ['B1:2', 'K1:A1'], ['K1:A2', 'G1:N'],
    ['G1:L', 'K1k1:13'], ['K1k1:14', 'P1:X1'], ['P1:X2', 'G1:N']]);
  assert.ok(m.istProjekt(p));
  const bei = (temp: number) => {
    let r = rechne(p, temp);
    for (let i = 0; i < 3; i++) r = rechne(p, temp, r.spulen);
    return r;
  };
  assert.equal(bei(49).werte.P1.fliesst, false);
  assert.equal(bei(50).spulen.K1, true);
  assert.equal(bei(50).werte.P1.fliesst, true);
});

test('Spulenspannung: eine 230-V-Spule zieht an 24 V nicht an, die 24-V-Spule zieht an', () => {
  let p = m.einfuegen(m.leer('spule-un'), 'quelle', null, [80, 250]);
  p = m.einfuegen(p, 'relais', null, [260, 250]);
  p = verdrahtet(p, [['G1:L', 'K1:A1'], ['K1:A2', 'G1:N']]);
  assert.equal(rechne(kopieMit(p, 'K1', { Un: 24 }), 20).spulen.K1, true);
  assert.equal(rechne(kopieMit(p, 'K1', { Un: 230 }), 20).spulen.K1, false);
});

test('Alte Projekte ohne Gerätewerte rechnen wie vor der Änderung', () => {
  const verteilung = m.beispiel('verteilung', 'verteilung');
  const f = m.fuerProjekt(verteilung).takt(verteilung, 20, { S1: 1 }, {}, {}, 0);
  assert.equal(f.schutz.F2.art, 'Überstrom');
  assert.ok(Math.abs(f.schutz.F2.ampere - 19.594842760284337) < 1e-9);
  const stern = m.beispiel('stern', 'stern');
  const s = m.fuerProjekt(stern).takt(stern, 20, {}, {}, {}, 0);
  assert.ok(Math.abs(m.aderstroeme(stern, s.ergebnis).get('a1') - 3.833333333563333) < 1e-9);
  const minuterie = m.beispiel('motorMinuterie', 'motorMinuterie');
  const mm = m.fuerProjekt(minuterie).takt(minuterie, 20, { S1: 1 }, {}, {}, 0);
  assert.ok(Math.abs(mm.ergebnis.werte.M1.P - 8.72668756221904) < 1e-9);
});

test('Messprotokoll (Paket B): alte Projekte laden unverändert, Messwerte mit Schaltzustand überstehen Export und Import', () => {
  const alt = m.fabrik('messprotokoll-alt', 'fertig');
  assert.equal(m.istProjekt(JSON.parse(JSON.stringify(alt))), true, 'ein altes Projekt ohne neue Felder bleibt gültig');
  const messung = { art: 'messen', von: 'S1:1', nach: 'S1:2', wert: 230,
    zustand: 'S1 gedrückt, K1 angezogen', zeit: '2026-12-06T10:15:00.000Z' };
  const mit = { ...alt, messungen: [messung, { art: 'durchgang', von: 'S1:1', nach: 'S1:2', wert: true }] };
  assert.equal(m.istProjekt(mit), true);
  const zurueck = m.importieren(m.exportieren(mit), 'messung-test');
  assert.ok(zurueck);
  // Die Ausgabe der Simulation läuft in einem eigenen Kontext: Vergleich über JSON.
  assert.deepEqual(JSON.parse(JSON.stringify(zurueck.messungen)), mit.messungen);
  assert.equal(zurueck.messungen[0].zustand, 'S1 gedrückt, K1 angezogen');
  // Länge wird begrenzt: über 120 Zeichen für den Schaltzustand wird das ganze Projekt abgelehnt.
  assert.equal(m.istProjekt({ ...alt, messungen: [{ ...messung, zustand: 'x'.repeat(121) }] }), false);
});

test('Fehlersuche (Paket B): eine unbekannte Fehlerart wird abgelehnt', () => {
  const lernkopie = m.diagnoseKopie('fehler-art', m.beispiel('motorMinuterie', 'motorMinuterie'));
  assert.ok(lernkopie);
  assert.equal(m.istProjekt(lernkopie), true);
  const fall = lernkopie.entwurf!.auftrag!.fehlersuche!;
  const falsch = { ...lernkopie, entwurf: { ...lernkopie.entwurf!, auftrag: { ...lernkopie.entwurf!.auftrag!,
    fehlersuche: { ...fall, art: 'falsch' } } } };
  assert.equal(m.istProjekt(falsch as unknown), false);
});

test('Fehlersuche (Paket B): ein Kontakt, der nie schliesst, lässt den Verbraucher nicht laufen', () => {
  const muster = m.beispiel('motorMinuterie', 'motorMinuterie');
  const gesund = m.diagnoseKopie('fehler-gesund', muster)!;
  const fall = gesund.entwurf!.auftrag!.fehlersuche!;
  // Q1k1:1 ist der Hauptkontakt des Schützes; an ihm liegt die Ader a14.
  const kontakt = { ...gesund, entwurf: { ...gesund.entwurf!, auftrag: { ...gesund.entwurf!.auftrag!,
    fehlersuche: { ader: 'a14', schritte: fall.schritte, text: fall.text, art: 'kontakt' as const, kontakt: 'Q1k1:1' } } } };
  assert.equal(m.istProjekt(kontakt), true, 'der Kontakt Q1k1:1 mit seiner Ader a14 muss gültig sein');
  const ohneFehler = m.fuerProjekt(gesund).takt(gesund, 20, { S1: 1 }, {}, {}, 0);
  const mitFehler = m.fuerProjekt(kontakt).takt(kontakt, 20, { S1: 1 }, {}, {}, 0);
  assert.ok(ohneFehler.ergebnis.werte.M1.P > 0, 'ohne Fehler läuft der Motor');
  assert.equal(mitFehler.ergebnis.werte.M1.P, 0, 'mit dem offenen Kontakt läuft der Motor nicht');
  // Ein Kontakt, der nicht an einer Ader liegt, wird abgelehnt.
  assert.equal(m.istProjekt({ ...kontakt, entwurf: { ...kontakt.entwurf!, auftrag: { ...kontakt.entwurf!.auftrag!,
    fehlersuche: { ...kontakt.entwurf!.auftrag!.fehlersuche!, kontakt: 'S1:3' } } } } as unknown), false);
  // Die gezeichneten Adern bleiben unverändert: der Fehler ist nicht sichtbar.
  assert.deepEqual(kontakt.adern, gesund.adern);
  assert.deepEqual(m.kontaktPins(kontakt).includes('Q1k1:1'), true);
});

// Gerät austauschen (Etappe 5, Punkt 9): Vorschau, Umhängen der Adern, Export → Import.
function schalterSchaltung(katalogSchalter = 'schalter') {
  let p = m.leer('austausch-test');
  p = m.einfuegen(p, 'quelle', null, [100, 100])!;
  p = m.einfuegen(p, 'lampe', null, [300, 100])!;
  p = m.einfuegen(p, katalogSchalter, null, [200, 100])!;
  return { ...p, adern: [
    { id: 'a1', von: 'G1:L', nach: 'S1:1', ziel: 'S1:1' },
    { id: 'a2', von: 'S1:2', nach: 'P1:X1', ziel: 'P1:X1' },
    { id: 'a3', von: 'G1:N', nach: 'P1:X2', ziel: 'P1:X2' }
  ] };
}

test('Gerät austauschen: Schalter gegen Wechselschalter übernimmt alle Adern nach gleichem Klemmennamen', () => {
  const p = schalterSchaltung();
  assert.ok(m.austauschErsatz(p.entwurf!.teile.find((t: any) => t.id === 'S1')!).includes('wechsler'));
  const plan = m.austauschPlan(p, 'S1', 'wechsler');
  assert.equal(plan.fehler, undefined);
  assert.equal(plan.uebernommen, 2);
  assert.equal(plan.neuZuordnen, 0);
  const neu = m.austauschen(p, 'S1', 'wechsler');
  assert.ok(neu);
  assert.equal(neu!.id, 'S1', 'Kennung bleibt, der Kennbuchstabe S passt');
  const teil = neu!.projekt.entwurf!.teile.find((t: any) => t.id === 'S1')!;
  assert.equal(teil.zeichen, 'ch-schema3');
  assert.equal(teil.klemmen.join(' '), '3 1 2');
  assert.equal(neu!.projekt.adern.find((a: any) => a.id === 'a1')!.nach, 'S1:1');
  assert.equal(neu!.projekt.adern.find((a: any) => a.id === 'a2')!.von, 'S1:2');
  assert.ok(m.istProjekt(neu!.projekt));
  const zurueck = m.importieren(m.exportieren(neu!.projekt), 'austausch-test');
  assert.equal(JSON.stringify(zurueck), JSON.stringify({ ...neu!.projekt, id: 'austausch-test' }));
});

test('Gerät austauschen: nicht passende Klemme wird als neu zuzuordnen gemeldet und kann offen bleiben', () => {
  let p = schalterSchaltung('wechsler');
  p = m.einfuegen(p, 'lampe', null, [300, 200])!;
  p.adern = p.adern.map((a: any) => a.id === 'a1' ? { ...a, von: 'G1:L', nach: 'S1:1', ziel: 'S1:1' } : a)
    .concat({ id: 'a4', von: 'S1:3', nach: 'P2:X1', ziel: 'P2:X1' });
  const plan = m.austauschPlan(p, 'S1', 'schalter');
  assert.equal(plan.neuZuordnen, 1, 'die Klemme 3 hat am Schalter keinen Namen');
  assert.equal(plan.zeilen.find((z: any) => z.alt === '3')!.uebernommen, false);
  const offen = m.austauschen(p, 'S1', 'schalter', { '3': '' });
  assert.ok(offen);
  const a4 = offen!.projekt.adern.find((a: any) => a.id === 'a4')!;
  assert.equal(a4.von, 'P2:X1');
  assert.equal(a4.nach, null, 'das Ende an der Klemme 3 ist offen, die Ader bleibt');
  assert.ok(m.istProjekt(offen!.projekt));
  // Die Klemme 1 gehört schon der Ader 1 (gleicher Name): eine zweite Zuordnung dorthin ist abgelehnt.
  assert.match(m.austauschPlan(p, 'S1', 'schalter', { '3': '1' }).fehler ?? '', /nicht frei/);
});

test('Gerät austauschen: Ader ohne zweites Ende kann nicht offen bleiben, Gegenstellen ohne Ersatz sind abgelehnt', () => {
  const p = schalterSchaltung('wechsler');
  p.adern = [...p.adern, { id: 'a4', von: 'S1:3', nach: null, ziel: 'S1:3' }];
  assert.match(m.austauschPlan(p, 'S1', 'schalter', { '3': '' }).fehler ?? '', /zweites Ende/);
  assert.equal(m.austauschErsatz(p.entwurf!.teile.find((t: any) => t.id === 'G1')!).length, 0);
  assert.equal(m.austauschPlan(p, 'S1', 'lampe').fehler !== undefined, true);
});

test('Etappe 6, Punkt 17: Stromkreis wird automatisch zugeordnet, Handwahl überschreibt und übersteht Export und Import', () => {
  const p = m.beispiel('kreis-motor', 'motorMinuterie');
  const modell = m.fuerProjekt(p);
  const karte: Map<string, string> = modell.kreisKarte(p.adern);
  assert.equal(karte.get('M1'), 'haupt', 'Motor gehört zum Hauptstromkreis');
  assert.equal(karte.get('Q1k1'), 'haupt', 'Hauptkontakt am Motor gehört zum Hauptstromkreis');
  assert.equal(karte.get('Q1'), 'steuer', 'Schützspule gehört zum Steuerstromkreis');
  assert.equal(karte.get('S1'), 'steuer', 'Taster gehört zum Steuerstromkreis');
  assert.equal(karte.get('G1'), 'beide', 'die Versorgung gehört zu beiden');
  const motorader = p.adern.find((a: { von: string; nach: string | null }) => a.von === 'M1:U1' || a.nach === 'M1:U1');
  assert.ok(motorader, 'Motorader vorhanden');
  assert.equal(modell.kreisVonAder(motorader, karte), 'haupt');
  assert.equal(modell.kreisZeigt('steuer', 'haupt'), false);
  assert.equal(modell.kreisZeigt('beide', 'haupt'), true);

  p.entwurf.teile = p.entwurf.teile.map((t: { id: string }) => t.id === 'M1' ? { ...t, kreis: 'steuer' } : t);
  const handwahl = m.fuerProjekt(p).kreisKarte(p.adern);
  assert.equal(handwahl.get('M1'), 'steuer', 'die Handwahl überschreibt die Automatik');
  const kopie = m.importieren(m.exportieren(p), 'kreis-import');
  assert.ok(kopie, 'Export und Import gelingen');
  assert.equal(kopie.entwurf.teile.find((t: { id: string }) => t.id === 'M1').kreis, 'steuer');
  assert.equal(kopie.entwurf.teile.find((t: { id: string }) => t.id === 'Q1k1').kreis, undefined);
});

test('Etappe 6, Punkt 17: ein altes Projekt ohne Kreisfeld lädt und ordnet gleich zu; ein ungültiger Wert wird abgelehnt', () => {
  const alt = m.beispiel('kreis-alt', 'motorMinuterie');
  const text = m.exportieren(alt);
  assert.ok(!text.includes('"kreis"'), 'das Beispiel trägt kein Kreisfeld');
  const geladen = m.importieren(text, 'kreis-alt-import');
  assert.ok(geladen, 'altes Projekt lädt');
  assert.deepEqual([...m.fuerProjekt(geladen).kreisKarte(geladen.adern)], [...m.fuerProjekt(alt).kreisKarte(alt.adern)]);
  assert.equal(m.istProjekt(alt), true);

  const mitFeld = structuredClone(alt);
  mitFeld.entwurf.teile[0].kreis = 'haupt';
  assert.equal(m.istProjekt(mitFeld), true, 'ein gültiger Wert wird angenommen');
  const kaputt = structuredClone(alt);
  kaputt.entwurf.teile[0].kreis = 'links';
  assert.equal(m.istProjekt(kaputt), false, 'ein ungültiger Wert wird abgelehnt');
});

/* ---- Etappe 6: Raum, Leitungsweg und Fehlerfall (optionale Felder) ---- */
test('alte Projekte ohne Leitungswege und Raumfelder laden unverändert', () => {
  const p = m.beispiel('alt-motor', 'motor');
  assert.ok(m.istProjekt(p));
  assert.equal(p.leitungswege, undefined);
  assert.ok(p.kabel.every((k: { leitungsweg?: string }) => k.leitungsweg === undefined));
  const wieder = JSON.parse(JSON.stringify(p));
  assert.equal(JSON.stringify(wieder), JSON.stringify(p));
  assert.ok(m.istProjekt(wieder));
});

test('Leitungswege und Kabelzuordnung überstehen Export und Import; ungültige Werte werden abgelehnt', () => {
  const p = m.beispiel('leitung', 'motor');
  const kabel = [{ von: 'G1', nach: 'M1', punkte: [[60, 300]], typ: 'NYM-J 3x1,5' }];
  const mit = { ...p, kabel, leitungswege: [{ id: 'l1', name: 'Dose', punkte: [[60, 60], [200, 60], [200, 140]] }] };
  mit.kabel = [{ ...kabel[0], leitungsweg: 'l1' }];
  assert.ok(m.istProjekt(mit));
  const wieder = JSON.parse(JSON.stringify(mit));
  assert.equal(JSON.stringify(wieder), JSON.stringify(mit));
  assert.ok(m.istProjekt(wieder));
  const ungueltig = (aenderung: object) => ({ ...mit, ...aenderung });
  assert.equal(m.istProjekt(ungueltig({ leitungswege: [{ id: 'x1', punkte: [[1, 1], [2, 2]] }] })), false, 'falsche Kennung');
  assert.equal(m.istProjekt(ungueltig({ leitungswege: [{ id: 'l1', punkte: [[1, 1]] }] })), false, 'ein Punkt ist kein Weg');
  assert.equal(m.istProjekt(ungueltig({ leitungswege: [{ id: 'l1', name: 'x'.repeat(41), punkte: [[1, 1], [2, 2]] }] })), false, 'Name zu lang');
  assert.equal(m.istProjekt(ungueltig({ leitungswege: [{ id: 'l1', punkte: [[1, 1], [999, 2]] }] })), false, 'Punkt ausserhalb');
  assert.equal(m.istProjekt(ungueltig({ kabel: mit.kabel.map((k: object) => ({ ...k, leitungsweg: 'weg' })) })), false, 'Kabelweg mit falscher Kennung');
  // Ein verwaister Verweis wird nicht abgelehnt: das Kabel bleibt, es liegt nur auf keinem sichtbaren Weg.
  assert.ok(m.istProjekt(ungueltig({ leitungswege: undefined })), 'verwaister Verweis bleibt gültig');
});

test('ein Raum im Grundriss hat eine Fläche, sobald der Massstab stimmt', () => {
  let p = m.beispiel('raum', 'motor');
  const plan = { marken: [{ id: 'z1', art: 'raum', von: [35, 30], nach: [235, 130], text: 'Büro' }] };
  p = { ...p, entwurf: { ...p.entwurf, plan } };
  assert.ok(m.istProjekt(p), 'Raum ist gültiger Plan');
  assert.equal(m.raumFlaeche(p, plan.marken[0]), null, 'ohne Massstab keine Fläche');
  // 100 Einheiten sind 5 m: 0,05 m je Einheit. 200 × 100 Einheiten = 50 m².
  const kal = { ...p, entwurf: { ...p.entwurf, plan: { ...plan, kalibrierung: { von: [0, 0], nach: [100, 0], meter: 5 } } } };
  assert.ok(Math.abs(m.raumFlaeche(kal, plan.marken[0]) - 50) < 1e-9);
  const falsch = { ...p, entwurf: { ...p.entwurf, plan: { marken: [{ id: 'z1', art: 'raum2', von: [1, 1], nach: [2, 2] }] } } };
  assert.equal(m.istProjekt(falsch), false, 'unbekannte Markenart');
});

test('Einrasten: ein Gerät nahe einer Wand (höchstens 12 Einheiten) springt auf die Wand', () => {
  const wand: [[number, number], [number, number]][] = [[[35, 30], [35, 442]]];
  assert.equal(JSON.stringify(m.anWandRasten([40, 100], wand)), '[35,100]');
  assert.equal(m.anWandRasten([60, 100], wand), null, 'zu weit weg bleibt frei');
  assert.equal(JSON.stringify(m.anWandRasten([200, 438], [[[35, 442], [785, 442]]])), '[200,442]');
});

test('Fehlerfall: Schutzgerät vor dem Verbraucher, Körperschluss am FI, Überlast nur mit Motorschutz', () => {
  const motor = m.beispiel('fehler-motor', 'motorSchutz');
  assert.ok(m.istProjekt(motor));
  const modell = m.fuerProjekt(motor);
  const ergebnis = modell.takt(motor, 20, {}, {}, {}).ergebnis;
  const ziele = modell.fehlerZiele(motor, ergebnis);
  assert.ok(ziele.some((z: { art: string; ziel: string; schutz: string }) => z.art === 'kurzschluss' && z.ziel === 'M1' && z.schutz === 'F1'));
  assert.ok(ziele.some((z: { art: string; ziel: string; schutz: string }) => z.art === 'ueberlast' && z.ziel === 'M1' && z.schutz === 'Q1'));
  assert.equal(ziele.some((z: { art: string }) => z.art === 'koerper'), false, 'kein FI in diesem Plan');
  const weg = modell.fehlerStromkreis(motor, ergebnis, { schutz: 'F1', ziel: 'M1' });
  assert.ok(weg.size >= 2, 'der Stromkreis besteht aus Adern');

  const vert = m.beispiel('fehler-verteilung', 'verteilung');
  const vmodell = m.fuerProjekt(vert);
  const vziele = vmodell.fehlerZiele(vert, vmodell.takt(vert, 20, {}, {}, {}).ergebnis);
  assert.ok(vziele.some((z: { art: string; ziel: string; schutz: string }) => z.art === 'koerper' && z.ziel === 'P1' && z.schutz === 'F1'));
});

test('Überlast wirkt erst nach der Verzögerung, und nur mit dem Fehlerfall', () => {
  const motor = m.beispiel('fehler-zeit', 'motorSchutz');
  const modell = m.fuerProjekt(motor);
  let schutz: Record<string, { art: string; ampere?: number }> = {}, uhren = {};
  for (let s = 1; s <= 4; s++) {
    const r = modell.takt(motor, 20, {}, {}, uhren, 1, true, schutz, ['Q1']);
    uhren = r.uhren; schutz = r.schutz;
    assert.equal(schutz.Q1, undefined, 'nach ' + s + ' s noch nicht ausgelöst');
  }
  const spaet = modell.takt(motor, 20, {}, {}, uhren, 2, true, schutz, ['Q1']);
  assert.equal(spaet.schutz.Q1?.art, 'Überstrom', 'nach der Verzögerung ausgelöst');
  // Ohne Fehlerfall läuft der Motor mit 0,36 A und löst nie aus.
  let ohne: Record<string, { art: string; ampere?: number }> = {}, u2 = {};
  for (let s = 1; s <= 8; s++) { const r = modell.takt(motor, 20, {}, {}, u2, 1, true, ohne); u2 = r.uhren; ohne = r.schutz; }
  assert.equal(ohne.Q1, undefined);
});

// Etappe 7, Punkt 39: die Prüfung vergleicht Netze und Schaltverhalten, nicht Ader-Kennungen oder Führung.
function rufMuster() {
  const vorlage = rufEntwurf();
  vorlage.entwurf.auftrag = {
    text: 'Schliesse die Glocke an. Beim Drücken des Tasters muss sie ertönen.',
    muster: structuredClone(vorlage.adern),
    start: vorlage.adern.map((a: { id: string }) => a.id === 'a2' ? { ...a, nach: null, abgezogen: true } : a),
    prueffall: { signal: 'P1', aktiv: true, temperatur: 20, sekunden: 0, stellungen: { S1: 1 } }
  };
  return vorlage;
}
const adernMit = (vorlage: any, ersatz: any[]) => ({ ...vorlage, adern: [...vorlage.adern.filter((a: { id: string }) => !ersatz.some(e => e.id === a.id)), ...ersatz] });

test('Netze: umgekehrt gezogene Ader und andere Wegpunkte bestehen, die Musterlösung bleibt unverändert', () => {
  const vorlage = rufMuster();
  const a2 = vorlage.adern.find((a: { id: string }) => a.id === 'a2');
  const umgekehrt = adernMit(vorlage, [{ ...a2, von: 'P1:X1', nach: 'S1:4', ziel: 'S1:4' }]);
  const pruef = m.pruefen(umgekehrt);
  assert.equal(pruef.bestanden, true);
  assert.equal(pruef.verbindungen.length, 0);
  const gefuehrt = adernMit(vorlage, [{ ...a2, wegpunkte: [[300, 250], [330, 255]] }]);
  assert.equal(m.pruefen(gefuehrt).bestanden, true);
  assert.equal(m.pruefen(gefuehrt).verbindungen.length, 0);
  assert.equal(vorlage.entwurf.auftrag.muster.find((a: { id: string }) => a.id === 'a2').von, 'S1:4');
});

test('Netze: Abzweig über eine freie Reihenklemme besteht, wenn die Musterlösung nur A–B hat', () => {
  const vorlage = rufMuster();
  const mit = m.einfuegen(vorlage, 'reihenklemme', null, [400, 120]);
  assert.ok(m.istProjekt(mit));
  const klemme = mit.entwurf.teile.find((t: { katalog?: string }) => t.katalog === 'reihenklemme');
  const x1 = klemme.id + ':1';
  const a2 = vorlage.adern.find((a: { id: string }) => a.id === 'a2');
  const abzweig = { ...mit, adern: [...mit.adern.filter((a: { id: string }) => a.id !== 'a2'),
    { ...a2, nach: x1, ziel: x1 }, { id: 'a9', von: x1, nach: 'P1:X1', ziel: 'P1:X1' }] };
  const pruef = m.pruefen(abzweig);
  assert.equal(pruef.bestanden, true, pruef.meldung);
  assert.equal(pruef.verbindungen.length, 0);
});

test('Netze: vertauschte Klemme fällt durch, mit Netzzeile und Verhaltenszeile', () => {
  const vorlage = rufMuster();
  const a2 = vorlage.adern.find((a: { id: string }) => a.id === 'a2');
  const vertauscht = adernMit(vorlage, [{ ...a2, nach: 'P1:X2', ziel: 'P1:X2' }]);
  const pruef = m.pruefen(vertauscht);
  assert.equal(pruef.bestanden, false);
  assert.ok(pruef.verbindungen.some((z: string) => z.startsWith('Verbindung fehlt: P1:X1')), JSON.stringify(pruef.verbindungen));
  assert.ok(pruef.verbindungen.some((z: string) => z.startsWith('Zusätzliche Verbindung: ')), JSON.stringify(pruef.verbindungen));
  const verhalten = pruef.ergebnisse[0]!.meldung;
  assert.ok(verhalten.startsWith('Verhalten: Bei S1 gedrückt sollte P1 ertönen'), verhalten);
  assert.equal(m.pruefen({ ...vorlage, adern: vorlage.adern.filter((a: { id: string }) => a.id !== 'a2') }).bestanden, false);
});

test('Geräte und Beschriftungen: neue Auftragsfelder überstehen Export und Import, alte Projekte laden', () => {
  const vorlage = rufMuster();
  const alt = m.importieren(m.exportieren(vorlage), 'alt-ohne-feld');
  assert.ok(alt && m.istProjekt(alt));
  assert.equal(alt.entwurf.auftrag.ohneBeschriftung, undefined);
  const neu = structuredClone(vorlage);
  neu.entwurf.auftrag.ohneBeschriftung = ['S1'];
  assert.equal(m.istProjekt(neu), true);
  const wieder = m.importieren(m.exportieren(neu), 'mit-feld');
  assert.ok(wieder && m.istProjekt(wieder));
  assert.deepEqual([...wieder.entwurf.auftrag.ohneBeschriftung], ['S1']);
  for (const wert of [['XX'], 'S1', ['S1', 'S1'], Array.from({ length: 41 }, () => 'S1'), [7]]) {
    const kaputt = structuredClone(vorlage);
    kaputt.entwurf.auftrag.ohneBeschriftung = wert;
    assert.equal(m.istProjekt(kaputt), false, JSON.stringify(wert));
    assert.equal(m.importieren(JSON.stringify({ format: 'redion-elektro-uebung', version: 1, projekt: kaputt }), 'kaputt'), null);
  }
});

test('Geräte und Beschriftungen: ein gelöschtes Gerät verschwindet aus der Liste, die Lernkopie leert nur die Beschriftung', () => {
  const vorlage = rufMuster();
  vorlage.entwurf.auftrag.ohneBeschriftung = ['S1', 'P1'];
  const ohneTaster = m.entfernen(vorlage, 'S1', false);
  assert.ok(ohneTaster && m.istProjekt(ohneTaster));
  assert.deepEqual([...ohneTaster.entwurf.auftrag.ohneBeschriftung], ['P1']);
  const kopie = m.lernkopie('lernkopie-beschriftung', vorlage);
  assert.ok(kopie && m.istProjekt(kopie));
  assert.deepEqual([...kopie.entwurf.auftrag.ohneBeschriftung], ['S1', 'P1']);
  assert.equal(m.fuerProjekt(kopie).geraete.S1, '');
  assert.equal(m.fuerProjekt(kopie).geraete.P1, '');
  assert.equal(m.fuerProjekt(kopie).geraete.G1, vorlage.entwurf.namen.G1);
  assert.equal(vorlage.entwurf.namen.S1 !== '', true, 'die Vorlage behält ihre Namen');
});

test('Übungsreihe 1–5: jede Aufgabe ist gültig, ihre Musterlösung besteht alle Prüffälle', () => {
  const reihe = m.uebungsreihe.map((r: { art: string }) => r.art);
  assert.equal(JSON.stringify(reihe), JSON.stringify(['ausschaltung', 'wechsel', 'selbsthaltung', 'motorMinuterie', 'motorSchutz']));
  for (const { art, lernziel } of m.uebungsreihe) {
    assert.ok(lernziel.length > 10, art);
    const p = m.beispiel('reihe-' + art.toLowerCase(), art);
    assert.ok(m.istProjekt(p), art);
    const ergebnis = m.pruefen(p);
    assert.equal(ergebnis.bestanden, true, art + ' ' + JSON.stringify(ergebnis.ergebnisse));
    assert.ok(p.adern.every((a: { nach: string | null }) => a.nach), art);
    const lernkopie = m.lernkopie('lern-reihe-' + art.toLowerCase(), p);
    assert.ok(m.istProjekt(lernkopie), art);
    assert.equal(m.pruefen(lernkopie).bestanden, false, art);
  }
});

test('Selbsthaltung: nach EIN loslassen bleibt das Schütz angezogen, nach AUS fällt es ab', () => {
  const p = m.beispiel('selbst-halten', 'selbsthaltung');
  const ma = m.fuerProjekt(p);
  const gedrueckt = ma.takt(p, 20, { S2: 1 }, {}, {});
  assert.equal(gedrueckt.ergebnis.spulen.Q1, true);
  const losgelassen = ma.takt(p, 20, {}, gedrueckt.ergebnis.spulen, gedrueckt.uhren, 0);
  assert.equal(losgelassen.ergebnis.spulen.Q1, true);
  assert.equal(losgelassen.ergebnis.werte.P1.fliesst, true);
  const aus = ma.takt(p, 20, { S1: 1 }, losgelassen.ergebnis.spulen, losgelassen.uhren, 0);
  assert.equal(aus.ergebnis.spulen.Q1, false);
  assert.equal(aus.ergebnis.werte.P1.fliesst, false);
});

test('Wechselschaltung: gleiche Stellung lässt die Lampe leuchten, verschiedene nicht', () => {
  const p = m.beispiel('wechsel-zwei', 'wechsel');
  const ma = m.fuerProjekt(p);
  const licht = (s1: number, s2: number) => ma.takt(p, 20, { S1: s1, S2: s2 }, {}, {}).ergebnis.werte.P1.fliesst;
  assert.equal(licht(0, 0), true);
  assert.equal(licht(1, 0), false);
  assert.equal(licht(0, 1), false);
  assert.equal(licht(1, 1), true);
});

/* ---- Etappe 8, Punkt 44: Projektdatei mit allem; Punkt 45: Listen als CSV ---- */

const EIGEN_TASTER = { id: 'eig-taster', name: 'Dreh-Taster', basis: 'taster', symbol: 'T', klemmen: ['A', 'B'] };
/** Ein Projekt, in dem JEDES optionale Feld seit Etappe 2 gesetzt ist (Zeichnung, Verdrahtung, Werte, Übung). */
function vollesProjekt(): any {
  let p = m.einfuegen(rufMuster(), 'reihenklemme', null, [420, 300]);
  p = m.einfuegen(p, 'reihenklemme', null, [460, 300]);
  p = m.eigenesGeraetEinsetzen(p, EIGEN_TASTER, [300, 350]);
  const k = structuredClone(p);
  const teil = (id: string) => k.entwurf.teile.find((t: { id: string }) => t.id === id);
  const reihe = teil('X1'), reihe2 = teil('X2'), taster = teil('S1'), eigen = k.entwurf.teile.at(-1);
  for (const [t, nr, leiste] of [[reihe, 1, 'X1'], [reihe2, 2, 'X1']] as const) { t.klemmennummer = nr; t.leiste = leiste; }
  taster.kreis = 'haupt'; taster.abschnitt = 'Ansteuerung'; taster.drehung = 90; taster.beschriftungen = { '3': '13' };
  eigen.kreis = 'steuer'; eigen.werte = { R: 470 };
  teil('G1').werte = { ...teil('G1').werte, U: 24, P: 40 };
  teil('G1').abschnitt = 'Versorgung';
  k.entwurf.raeume = ['Technikraum', 'Arbeitsraum', 'Flur'];
  k.entwurf.plan = {
    marken: [{ id: 'z1', art: 'wand', von: [10, 10], nach: [300, 10] },
      { id: 'z2', art: 'mass', von: [10, 60], nach: [300, 60], text: '3 m', automatisch: true }],
    hintergrund: 'data:image/png;base64,iVBORw0KGgo=',
    kalibrierung: { von: [10, 10], nach: [300, 10], meter: 3 }
  };
  k.entwurf.auftrag.ohneBeschriftung = ['P1'];
  k.entwurf.auftrag.freieBauteile = ['S1'];
  k.entwurf.auftrag.fehlersuche = { ader: 'a1', art: 'kontakt', kontakt: 'S1:3', text: 'Der Taster schliesst nicht.',
    schritte: [{ art: 'messen', von: 'G1:L', nach: 'G1:N', hinweis: 'Spannung messen' }] };
  k.entwurf.lernkopie = true;
  k.entwurf.eingesetzt = ['S1'];
  k.entwurf.diagnoseStand = { messungen: [230], vermutung: 'a1' };
  k.letzteAdernummer = 9;
  k.messungen = [{ art: 'messen', von: 'G1:L', nach: 'G1:N', wert: 230, zustand: 'Taster offen', zeit: '10:42' },
    { art: 'durchgang', von: 'S1:3', nach: 'S1:4', wert: false }];
  k.leitungswege = [{ id: 'l1', name: 'Flur', punkte: [[10, 400], [300, 400]] }];
  k.kabel = [{ von: 'G1', nach: 'P1', punkte: [[100, 260]], typ: '3 × 1,5 mm²', name: 'Kabel Flur', adern: ['a1'], leitungsweg: 'l1' }];
  k.adern = [
    { id: 'a1', von: 'G1:L', nach: 'S1:3', ziel: 'S1:3', farbe: 'Blau', kennzeichen: 'L1', wegpunkte: [[150, 200], [160, 220]], abgezogen: false },
    { id: 'a2', von: 'X1:1', nach: 'X2:1', ziel: 'X2:1', bruecke: true },
    { id: 'a3', von: 'S1:4', nach: null, ziel: 'G1:N', abgezogen: true }
  ];
  k.entwurf.auftrag.muster = structuredClone(k.adern);
  k.entwurf.auftrag.start = structuredClone(k.adern);
  return k;
}

test('Punkt 44: ein Projekt mit jedem optionalen Feld überlebt Export → Import unverändert', () => {
  const voll = vollesProjekt();
  assert.equal(m.istProjekt(voll), true);
  const zurueck = m.importieren(m.exportieren(voll), 'voll-kopie');
  assert.ok(zurueck && m.istProjekt(zurueck));
  assert.deepStrictEqual(pur(zurueck), pur({ ...voll, id: 'voll-kopie' }));
});

test('Punkt 44: eigenes Gerät reist mit, der Import legt es an, und ein gleiches wird nicht doppelt angelegt', () => {
  const voll = vollesProjekt();
  const text = m.exportieren(voll);
  assert.deepStrictEqual(pur(JSON.parse(text).eigeneGeraete), [EIGEN_TASTER]);
  let nr = 0;
  const neu = () => 'neu-' + ++nr;
  const leer = m.importierePaket(text, 'imp-1', { geraete: [], projektIds: [], neueId: neu });
  assert.ok(leer);
  assert.deepStrictEqual(pur(leer.neueGeraete.map((g: { id: string }) => g.id)), ['eig-taster']);
  assert.deepStrictEqual(pur(leer.meldungen), []);
  const gleich = m.importierePaket(text, 'imp-2', { geraete: [structuredClone(leer.neueGeraete[0])], projektIds: [], neueId: neu });
  assert.ok(gleich);
  assert.deepStrictEqual(pur(gleich.neueGeraete), []);
  assert.deepStrictEqual(pur(gleich.meldungen), []);
});

test('Punkt 44: gleiche Gerätekennung mit anderem Inhalt wird NICHT überschrieben, sondern neu angelegt und im Projekt umgebogen', () => {
  const voll = vollesProjekt();
  const andere = { ...EIGEN_TASTER, name: 'Anderer Taster', klemmen: ['C', 'D'] };
  const paket = m.importierePaket(m.exportieren(voll), 'imp-3', { geraete: [andere], projektIds: [], neueId: () => 'eig-neu' });
  assert.ok(paket);
  assert.deepStrictEqual(pur(paket.neueGeraete.map((g: { id: string; name: string }) => [g.id, g.name])), [['eig-neu', 'Dreh-Taster']]);
  assert.equal(paket.projekt.entwurf.teile.at(-1).eigen.id, 'eig-neu');
  assert.equal(m.istProjekt(paket.projekt), true);
  assert.equal(paket.meldungen.length, 1);
  assert.match(paket.meldungen[0], /Dreh-Taster/);
  assert.equal(andere.name, 'Anderer Taster', 'das vorhandene Gerät bleibt unangetastet');
});

test('Punkt 44: gleiche Projektkennung wird als Kopie mit neuer Kennung importiert, mit Meldung', () => {
  const voll = vollesProjekt();
  const paket = m.importierePaket(m.exportieren(voll), 'kopie-neu', { geraete: [], projektIds: [voll.id], neueId: () => 'x-1' });
  assert.ok(paket);
  assert.equal(paket.projekt.id, 'kopie-neu');
  assert.equal(paket.meldungen.length, 1);
  assert.match(paket.meldungen[0], /Kopie/);
  assert.equal(m.importierePaket(m.exportieren(voll), voll.id, { geraete: [], projektIds: [voll.id], neueId: () => 'x-2' }), null, 'eine belegte Kennung wird nie überschrieben');
});

test('Punkt 44: eine alte Datei ohne die späteren Felder und ohne eigenes Gerät lädt unverändert', () => {
  const alt = rufMuster();
  const datei = JSON.stringify({ format: 'redion-elektro-uebung', version: 1, projekt: alt });
  const paket = m.importierePaket(datei, 'alt-datei', { geraete: [], projektIds: [], neueId: () => 'x' });
  assert.ok(paket && m.istProjekt(paket.projekt));
  assert.deepStrictEqual(pur(paket.projekt), pur({ ...alt, id: 'alt-datei' }));
  assert.deepStrictEqual(pur(paket.neueGeraete), []);
  assert.deepStrictEqual(pur(paket.meldungen), []);
  assert.equal(JSON.parse(m.exportieren(alt)).eigeneGeraete, undefined, 'ohne eigenes Gerät bleibt das Feld weg');
});

test('Punkt 44: ein ungültiges eigenes Gerät in der Datei lehnt den Import ab, ohne Halbzustand', () => {
  const datei = JSON.parse(m.exportieren(vollesProjekt()));
  datei.eigeneGeraete = [{ id: 'Kaputt Id', name: '', basis: 'unbekannt' }];
  assert.equal(m.importierePaket(JSON.stringify(datei), 'kaputt', { geraete: [], projektIds: [], neueId: () => 'x' }), null);
});

const zeilenVon = (csv: string) => csv.replace(/^﻿/, '').split('\r\n')
  .map(z => z.split(';').map(c => c.slice(1, -1).replaceAll('""', '"')));
/** Objekte aus der vm-Umgebung haben andere Prototypen: vor dem Vergleich einmal durch JSON. */
const pur = (v: unknown): any => JSON.parse(JSON.stringify(v));

test('Punkt 45: die drei Listen beginnen mit BOM und Kopfzeile, eine Zeile je Teil, Ader und Klemme', () => {
  const voll = vollesProjekt();
  const stueck = m.listeCsv(voll, 'stueckliste');
  const klemmen = m.listeCsv(voll, 'klemmen');
  const adern = m.listeCsv(voll, 'adern');
  for (const csv of [stueck, klemmen, adern]) assert.equal(csv.charCodeAt(0), 0xfeff, 'BOM am Anfang');
  assert.deepStrictEqual(zeilenVon(stueck)[0], ['Menge', 'Bezeichnung', 'Kennzeichen', 'Katalog']);
  assert.deepStrictEqual(zeilenVon(klemmen)[0], ['Leiste', 'Klemme', 'Nummer', 'Ader(n) von', 'Ader(n) nach', 'Brücke']);
  assert.deepStrictEqual(zeilenVon(adern)[0], ['Ader', 'Von', 'Nach', 'Farbe', 'Kennzeichen', 'Kabel', 'Querschnitt']);
  assert.equal(zeilenVon(adern).length, voll.adern.length + 1);
  assert.equal(zeilenVon(klemmen).length, 2 + 1, 'zwei Reihenklemmen');
  assert.ok(zeilenVon(stueck).some(z => z[1] === 'Dreh-Taster' && z[0] === '1'), 'das eigene Gerät steht in der Stückliste');
  const ader1 = zeilenVon(adern).find(z => z[0] === '1');
  assert.deepStrictEqual(ader1, ['1', 'G1:L', 'S1:13', 'Blau', 'L1', 'Kabel Flur · 3 × 1,5 mm²', '1,5 mm²']);
});

test('Punkt 45: Werte, die mit = + - @ beginnen, werden mit Hochkomma geschützt; Anführungszeichen werden verdoppelt', () => {
  const k = vollesProjekt();
  k.entwurf.teile.at(-1).eigen.name = '=HYPERLINK("http://x")';
  k.kabel[0].name = '+Kabel';
  k.adern[0].farbe = 'Blau';
  const stueck = m.listeCsv(k, 'stueckliste');
  assert.ok(stueck.includes(`"'=HYPERLINK(""http://x"")";`), stueck);
  assert.ok(m.listeCsv(k, 'adern').includes(`"'+Kabel · 3 × 1,5 mm²"`));
  assert.ok(!/(^|;|\r\n)=/.test(stueck), 'keine Zelle beginnt mit einem nackten =');
});

test('Punkt 45: eine leere Zeichnung liefert nur die Kopfzeile', () => {
  const leer = m.leer('leer-liste');
  assert.equal(zeilenVon(m.listeCsv(leer, 'adern')).length, 1);
  assert.equal(zeilenVon(m.listeCsv(leer, 'stueckliste')).length, 1);
  assert.equal(zeilenVon(m.listeCsv(leer, 'klemmen')).length, 1);
});

// Etappe 10: die gespeicherten Stände reisen als optionales Feld `staende` mit der Projektdatei.
const standVon = (id: string, projektId: string, name = 'Aufgabe') => ({
  id, name, zeit: '2026-12-01T10:00:00.000Z', projekt: m.fabrik(projektId, 'fertig'),
});
const paketVon = (datei: object) => m.importierePaket(JSON.stringify(datei), 'neu-kopie', { geraete: [], projektIds: [], neueId: () => 'eig-neu' });

test('Etappe 10 · Stände: Export ohne Stände bleibt wie bisher, mit Ständen kommt das Feld dazu', () => {
  const p = m.fabrik('stand-original', 'fertig');
  assert.equal('staende' in JSON.parse(m.exportieren(p)), false, 'ohne Stände kein Feld');
  const mit = JSON.parse(m.exportieren(p, [standVon('s-1', 'stand-original')]));
  assert.equal(mit.staende.length, 1);
  assert.equal(mit.staende[0].id, 's-1');
});

test('Etappe 10 · Stände: alte Datei ohne Feld lädt ohne Meldung', () => {
  const paket = paketVon({ format: 'redion-elektro-uebung', version: 1, projekt: m.fabrik('alt-datei', 'fertig') });
  assert.ok(paket);
  assert.equal(paket.staende.length, 0);
  assert.equal(paket.meldungen.length, 0);
});

test('Etappe 10 · Stände: ungültige und doppelte Einträge werden verworfen und genannt', () => {
  const gut = standVon('s-gut', 'stand-original');
  const doppelt = standVon('s-gut', 'stand-original', 'Zweimal');
  const leer = { ...standVon('s-leer', 'stand-original'), name: '   ' };
  const paket = paketVon({ format: 'redion-elektro-uebung', version: 1, projekt: m.fabrik('stand-original', 'fertig'),
    staende: [gut, doppelt, leer] });
  assert.ok(paket);
  assert.equal(JSON.stringify(paket.staende.map((s: { id: string }) => s.id)), '["s-gut"]');
  assert.ok(paket.meldungen.some((t: string) => t.includes('2 von 3 gespeicherten Ständen')), paket.meldungen.join(' | '));
  assert.equal(paket.projekt.id, 'neu-kopie', 'das Projekt selbst bleibt erhalten');
});

test('Etappe 10 · Stände: ein Feld, das keine Liste ist, verwirft nur das Feld', () => {
  const paket = paketVon({ format: 'redion-elektro-uebung', version: 1, projekt: m.fabrik('stand-original', 'fertig'), staende: 'kaputt' });
  assert.ok(paket, 'die Datei wird nicht abgelehnt');
  assert.equal(paket.staende.length, 0);
  assert.ok(paket.meldungen.some((t: string) => t.includes('nicht lesbar')), paket.meldungen.join(' | '));
});

test('Etappe 10 · Stände: mehr als STAENDE_MAX behalten die jüngsten und nennen es', () => {
  const liste = Array.from({ length: m.STAENDE_MAX + 2 }, (_, i) => standVon('s-' + i, 'stand-original', 'Stand ' + i));
  const paket = paketVon({ format: 'redion-elektro-uebung', version: 1, projekt: m.fabrik('stand-original', 'fertig'), staende: liste });
  assert.ok(paket);
  assert.equal(paket.staende.length, m.STAENDE_MAX);
  assert.equal(paket.staende[0]?.id, 's-2', 'die ältesten fallen weg');
  assert.ok(paket.meldungen.some((t: string) => t.includes('jüngsten ' + m.STAENDE_MAX)), paket.meldungen.join(' | '));
});

test('Etappe 10 · Stände: Projekt-Kennung der Stände wird auf die neue Kennung umgeschrieben', () => {
  const paket = paketVon({ format: 'redion-elektro-uebung', version: 1, projekt: m.fabrik('stand-original', 'fertig'),
    staende: [standVon('s-1', 'stand-original')] });
  assert.ok(paket);
  assert.equal(paket.staende[0]?.projekt.id, 'neu-kopie');
  assert.equal(m.istStand(paket.staende[0]), true);
});


test('Drehstrom-Motorschutz trennt bei Überstrom alle drei Phasen und bleibt bis zur Rückstellung offen', () => {
  const normal = m.beispiel('motorschutz', 'motorschutz');
  assert.equal(m.istProjekt(normal), true);
  const modell = m.fuerProjekt(normal);
  const an = modell.takt(normal, 20, {}, {}, {});
  assert.equal(an.schutz.Q1, undefined);
  const motor = modell.teile.find((t: { id: string }) => t.id === 'M1');
  assert.equal(modell.motorBestromt(normal, an.ergebnis, motor), true);
  const ueberlast = { ...normal, entwurf: { ...normal.entwurf,
    teile: normal.entwurf.teile.map((t: { id: string }) => t.id === 'Q1' ? { ...t, werte: { In: 2 } } : t)
  } };
  const fehlerModell = m.fuerProjekt(ueberlast);
  const aus = fehlerModell.takt(ueberlast, 20, {}, {}, {});
  assert.equal(aus.schutz.Q1?.art, 'Überstrom');
  assert.ok(aus.schutz.Q1.ampere > 2);
  const kontakte = fehlerModell.kontakte(aus.ergebnis).filter((k: { von: string }) => k.von.startsWith('Q1:'));
  assert.equal(kontakte.length, 3);
  assert.ok(kontakte.every((k: { zu: boolean }) => !k.zu));
  assert.equal(modell.motorBestromt(normal, aus.ergebnis, motor), false);
  assert.equal(modell.takt(normal, 20, {}, {}, {}, 0, true, aus.schutz).schutz.Q1?.art, 'Überstrom');
  assert.equal(modell.takt(normal, 20, {}, {}, {}).schutz.Q1, undefined);
});


test('Drehfeld: alle sechs Phasenfolgen im Stern und Dreieck, ohne Versorgung unbekannt', () => {
  const faelle = [
    [['U1', 'V1', 'W1'], 'rechts'], [['V1', 'W1', 'U1'], 'rechts'], [['W1', 'U1', 'V1'], 'rechts'],
    [['U1', 'W1', 'V1'], 'links'], [['V1', 'U1', 'W1'], 'links'], [['W1', 'V1', 'U1'], 'links']
  ] as const;
  for (const art of ['stern', 'dreieck'] as const) {
    for (const [klemmen, richtung] of faelle) {
      const p = m.beispiel('phase-' + art, art);
      for (let i = 0; i < 3; i++) {
        const ader = p.adern.find((a: { von: string }) => a.von === 'G1:L' + (i + 1));
        ader.nach = ader.ziel = 'M1:' + klemmen[i];
      }
      assert.equal(m.istProjekt(p), true);
      const modell = m.fuerProjekt(p);
      const motor = modell.teile.find((t: { id: string }) => t.id === 'M1');
      const an = modell.takt(p, 20, {}, {}, {}).ergebnis;
      assert.equal(an.ok, true, an.fehler);
      assert.equal(modell.motorwerte(p, an, motor).phasefolge, richtung);
      assert.equal(modell.motorBestromt(p, an, motor), true);
      const aus = modell.takt(p, 20, {}, {}, {}, 0, false).ergebnis;
      assert.equal(modell.motorwerte(p, aus, motor).phasefolge, null);
      assert.equal(modell.motorBestromt(p, aus, motor), false);
      const unterbrochen = structuredClone(p);
      unterbrochen.adern.find((a: { von: string }) => a.von === 'G1:L2').nach = null;
      const mo = m.fuerProjekt(unterbrochen);
      const offen = mo.takt(unterbrochen, 20, {}, {}, {}).ergebnis;
      assert.equal(mo.motorwerte(unterbrochen, offen, mo.teile.find((t: { id: string }) => t.id === 'M1')).phasefolge, null);
    }
  }
});


test('Lernbeschriftungen: leere und falsche Antworten bestehen nicht, korrekte bleiben im Export', () => {
  const vorlage = rufMuster();
  vorlage.entwurf.auftrag.ohneBeschriftung = ['S1', 'P1'];
  const original = structuredClone(vorlage.entwurf.namen);
  let kopie = m.lernkopie('antworten', vorlage);
  kopie = { ...kopie, adern: structuredClone(vorlage.entwurf.auftrag.muster) };
  assert.equal(m.pruefen(kopie).bestanden, false);
  assert.equal(m.pruefen(kopie).beschriftungen.length, 2);
  assert.equal(m.fuerProjekt(kopie).geraete.S1, '');
  assert.ok(m.fuerProjekt(kopie).bedienung.every((b: { id: string; name: string }) =>
    b.id !== 'S1' || b.name === 'S1 · '));
  assert.equal(m.lernBeschriftungSetzen(vorlage, 'S1', 'Antwort'), null);
  assert.equal(m.lernBeschriftungSetzen(kopie, 'G1', 'Antwort'), null);
  assert.equal(m.lernBeschriftungSetzen(kopie, 'S1', 'x'.repeat(46)), null);
  kopie = m.lernBeschriftungSetzen(kopie, 'S1', 'Falscher Name');
  assert.equal(m.pruefen(kopie).beschriftungen[0].bestanden, false);
  assert.equal(m.fuerProjekt(kopie).geraete.S1, 'Falscher Name');
  kopie = m.lernBeschriftungSetzen(kopie, 'S1', '  ' + original.S1.toUpperCase() + '  ');
  kopie = m.lernBeschriftungSetzen(kopie, 'P1', original.P1);
  assert.ok(m.istProjekt(kopie));
  assert.equal(m.pruefen(kopie).bestanden, true, m.pruefen(kopie).meldung);
  const importiert = m.importieren(m.exportieren(kopie), 'antwort-import');
  assert.ok(importiert && m.istProjekt(importiert));
  assert.equal(m.pruefen(importiert).bestanden, true);
  assert.equal(m.fuerProjekt(importiert).geraete.P1, original.P1);
  const zurueck = m.lernBeschriftungSetzen(importiert, 'P1', '');
  assert.equal(m.fuerProjekt(zurueck).geraete.P1, '');
  assert.equal(m.pruefen(zurueck).bestanden, false);
  // Normalize the VM object to the test realm; still compare all names strictly.
  assert.deepEqual(structuredClone(vorlage.entwurf.namen), original);
  for (const wert of [{ G1: 'unzulässig' }, { S1: '  ' }, { S1: 12 }, { S1: 'x'.repeat(46) }, []]) {
    assert.equal(m.istProjekt({ ...kopie, entwurf: { ...kopie.entwurf, lernBeschriftungen: wert } }), false);
  }
});


test('PE-Lernprüfung: abgeschaltetes Modell, Unterbrechung, Fehlverbindung und Reihenklemme', () => {
  const p = m.beispiel('pe-stern', 'stern');
  const pe = (projekt: any, versorgt = false, ziel = 'M1:PE') =>
    m.fuerProjekt(projekt).schutzleiterPruefung(projekt, ziel, versorgt);
  assert.equal(pe(p, true).status, 'versorgung');
  assert.equal(pe(p).status, 'verbunden');
  assert.deepEqual([...pe(p).quellen], ['G1:PE']);
  assert.equal(pe(p, false, 'M1:U1').status, 'unbekannt');
  const getrennt = structuredClone(p);
  const ader = getrennt.adern.find((a: { nach: string }) => a.nach === 'M1:PE');
  ader.nach = null;
  assert.equal(pe(getrennt).status, 'unterbrochen');
  const falsch = structuredClone(p);
  const peAder = falsch.adern.find((a: { nach: string }) => a.nach === 'M1:PE');
  peAder.von = 'G1:N';
  assert.equal(pe(falsch).status, 'fehlverbindung');
  const gebrueckt = structuredClone(p);
  gebrueckt.adern.push({ id: m.naechsteAder(gebrueckt), von: 'M1:PE', nach: 'M1:U1', ziel: 'M1:U1' });
  assert.equal(pe(gebrueckt).status, 'fehlverbindung');
  const klemme = m.einfuegen(p, 'reihenklemme', null, [500, 220]);
  const x = klemme.entwurf.teile.find((t: { katalog: string }) => t.katalog === 'reihenklemme').id;
  const kAder = klemme.adern.find((a: { nach: string }) => a.nach === 'M1:PE');
  kAder.nach = kAder.ziel = x + ':1';
  klemme.adern.push({ id: m.naechsteAder(klemme), von: x + ':2', nach: 'M1:PE', ziel: 'M1:PE' });
  assert.ok(m.istProjekt(klemme));
  assert.equal(pe(klemme).status, 'verbunden');
  const ohneQuelle = m.entfernen(p, 'G1', false);
  assert.equal(pe(ohneQuelle).status, 'unbekannt');
});
