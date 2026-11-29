/* Integration des Prüfzentrum-Kerns mit der echten Netzrechnung.
 * node --test pruefungen/schaltplan-anschlussfokus.test.cjs */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.resolve(__dirname, '..');

test('Offene Klemme fokussiert den richtigen Teil bei gemeinsamem Relais-BMK', () => {
  let ids = 0;
  const k = { Register: {}, Ids: { short: () => String(++ids) } };
  k.window = k;
  vm.createContext(k);
  for (const datei of [
    'quell/register/fachzeichen.js',
    'quell/bereiche/bloecke/arten/schaltplan.js',
    'quell/bereiche/elektro/simulation.js',
    'quell/bereiche/bloecke/arten/schaltplan-pruefung.js',
  ]) {
    vm.runInContext(fs.readFileSync(path.join(wurzel, datei), 'utf8'), k,
      { filename: datei, timeout: 3000 });
  }

  const { Schaltplan, Stromfluss, Planpruefung, Register } = k;
  const plan = Schaltplan.neuerPlan();
  Schaltplan.beispielBauen(plan, 'tuerklingel');
  plan.teile.push(
    { nummern: {}, id: 'spule', zeichen: 'spule', bmk: 'K1', x: 520, y: 180 },
    { nummern: {}, id: 'kontakt', zeichen: 'schuetz-schliesser', bmk: 'K1', x: 620, y: 280 },
  );
  const rechnung = Stromfluss.rechne(plan);
  assert.equal(rechnung.ok, true, rechnung.fehler);
  const alteWarnungen = rechnung.warnungen.filter(w => /^K1: .* hängt an keiner Leitung\.$/.test(w));
  assert.equal(alteWarnungen.length, 4);
  const { punkte } = Planpruefung.analysieren(plan, {
    anschluesseVon: Schaltplan.anschluesseVon,
    holeSymbol: Register.fachzeichen.holen,
    netze: Stromfluss.netze,
    offeneKlemmen: () => rechnung.offeneKlemmen ??
      rechnung.warnungen.filter(w => / hängt an keiner Leitung\.$/.test(w)),
  });
  for (const teil of plan.teile.slice(-2).reverse()) {
    for (const pin of Schaltplan.anschluesseVon(teil)) {
      const text = alteWarnungen.find(w => w.includes('Anschluss ' + pin.nr + ' '));
      const eintrag = punkte.find(p => p.art === 'offene-klemme' && p.text === text);
      assert.ok(eintrag, teil.id + ':' + pin.nr);
      assert.equal(eintrag.id, teil.id, text);
      assert.equal(eintrag.x, pin.x, text);
      assert.equal(eintrag.y, pin.y, text);
    }
  }
});
