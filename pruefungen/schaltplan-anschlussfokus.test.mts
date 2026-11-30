import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const wurzel = path.resolve(import.meta.dirname, '..');

test('Offene Klemme fokussiert den richtigen Teil bei gemeinsamem Relais-BMK', () => {
  let ids = 0;
  const k = vm.createContext({ Register: {}, Ids: { short: () => String(++ids) } });
  k.window = k;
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
  const alteWarnungen = rechnung.warnungen.filter((w: string) => /^K1: .* hängt an keiner Leitung\.$/.test(w));
  assert.equal(alteWarnungen.length, 4);
  const { punkte } = Planpruefung.analysieren(plan, {
    anschluesseVon: Schaltplan.anschluesseVon,
    holeSymbol: Register.fachzeichen.holen,
    netze: Stromfluss.netze,
    offeneKlemmen: () => rechnung.offeneKlemmen ??
      rechnung.warnungen.filter((w: string) => / hängt an keiner Leitung\.$/.test(w)),
  });
  for (const teil of plan.teile.slice(-2).reverse()) {
    for (const pin of Schaltplan.anschluesseVon(teil)) {
      const text = alteWarnungen.find((w: string) => w.includes('Anschluss ' + pin.nr + ' '));
      const eintrag = punkte.find((p: { art: string; text: string }) => p.art === 'offene-klemme' && p.text === text);
      assert.ok(eintrag, teil.id + ':' + pin.nr);
      assert.equal(eintrag.id, teil.id, text);
      assert.equal(eintrag.x, pin.x, text);
      assert.equal(eintrag.y, pin.y, text);
    }
  }
});
