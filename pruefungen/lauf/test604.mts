/* Suite 604 — Drehstrom: die fünf Leiter und der Neutralleiterstrom
 * ============================================================================
 * Die Schweiz hängt an einem Netz von 3 × 400/230 V. Diese zwei Zahlen sind
 * der ganze Grund, warum diese Suite existiert — denn sie verführen zu einer
 * Abkürzung, die fast immer richtig aussieht und trotzdem falsch ist:
 *
 *     400 V = 230 V mal Wurzel 3
 *
 * Als ZAHL stimmt das. Als RECHENWEG ist es wertlos, weil es die Phasenlage
 * wegwirft — und mit ihr alles, was ein Lernender an Drehstrom verstehen
 * soll. Zwei Prüfungen hier gehen auf genau diesen Unterschied los:
 *
 *   §1 verlangt, dass die Spannung zwischen L2 und L3 um 90° gegen die von
 *      L1 versetzt ist. Aus einer Wurzel drei folgt kein einziger Winkel.
 *
 *   §4 ist der Fall, an dem die Abkürzung sichtbar zerbricht. Hängen zwei
 *      gleiche Lampen an L1 und L2, fliesst im Neutralleiter GENAU SO VIEL
 *      wie in einem Aussenleiter — nicht das Doppelte. Wer Beträge addiert,
 *      bekommt 0,87 A statt 0,43 A und merkt nichts, weil beide Zahlen
 *      plausibel sind. Und bei drei gleichen Lampen fliesst gar nichts,
 *      obwohl jeder Aussenleiter Strom führt. Das ist der Satz, der im
 *      Unterricht erklärt werden muss, und das ist die Prüfung dafür.
 *
 * §2 und §3 prüfen das Klemmenbrett: dieselben drei Wicklungen, nur andere
 * Brücken, und die Leistung verdreifacht sich. Auch diese Zahl wird
 * ausgerechnet und nicht eingetragen.
 *
 *   node pruefungen/lauf/test604.mts
 * ==========================================================================*/
import { chromium } from 'playwright';
import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

declare const Store: any; declare const App: any;
declare const Schaltplan: any; declare const Stromfluss: any;

const WURZEL = path.resolve(import.meta.dirname, '../..');
const PORT = 8948;

const TYP: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.json': 'application/json', '.mjs': 'text/javascript',
  '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon'
};
const server = http.createServer((a: IncomingMessage, b: ServerResponse) => {
  const rein = decodeURIComponent((a.url ?? '/').split('?')[0] ?? '/');
  const pfad = path.join(WURZEL, rein === '/' ? 'index.html' : rein.slice(1));
  if (!pfad.startsWith(WURZEL) || !fs.existsSync(pfad) || fs.statSync(pfad).isDirectory()) {
    b.writeHead(404); b.end(); return;
  }
  b.writeHead(200, { 'Content-Type': TYP[path.extname(pfad)] ?? 'application/octet-stream' });
  b.end(fs.readFileSync(pfad));
});
await new Promise<void>(f => { server.listen(PORT, () => f()); });

let ok = 0, weg = 0;
const p = (n: string, b: unknown, extra = ''): void => {
  if (b) { ok++; console.log('  ✓ ' + n); }
  else { weg++; console.log('  ✗ ' + n + (extra ? ' — ' + extra : '')); }
};
const nah = (ist: number, soll: number, tol = 0.01): boolean =>
  Math.abs(ist - soll) <= tol * Math.max(1, Math.abs(soll));
const pNah = (n: string, ist: number, soll: number, einheit: string, tol = 0.01): void =>
  p(n, nah(ist, soll, tol), `ist ${ist.toPrecision(5)} ${einheit}, soll ${soll.toPrecision(5)} ${einheit}`);
/** Winkelvergleich: −180° und +180° sind derselbe Winkel. */
const pWinkel = (n: string, ist: number, soll: number, tol = 0.5): void => {
  let d = Math.abs(ist - soll) % 360;
  if (d > 180) d = 360 - d;
  p(n, d <= tol, `ist ${ist.toFixed(2)}°, soll ${soll.toFixed(2)}°`);
};

const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});
const seite = await browser.newPage({ viewport: { width: 1320, height: 1000 } });
const fehler: string[] = [];
seite.on('pageerror', e => fehler.push('PAGEERROR: ' + e.message.slice(0, 140)));
await seite.goto(`http://localhost:${PORT}/index.html`);
await seite.waitForTimeout(2400);
await seite.evaluate(() => { Store.setMeta('rundgangGesehen', true);
                             Store.setMeta('neuerungenGesehen', 99);
                             Store.setMeta('kartenGemeldet', new Date().toISOString().slice(0, 10)); });
await seite.reload();
await seite.waitForTimeout(2400);
await seite.evaluate(() =>
  document.querySelectorAll('#rg-willkommen, .overlay').forEach(x => x.remove()));

await seite.evaluate(() => {
  (window as any).bau = () => {
    let z = 0, l = 0;
    const plan: any = Schaltplan.neuerPlan('stromlauf-aufgeloest');
    plan.teile = []; plan.leitungen = []; plan.texte = [];
    const teil = (zeichen: string, bmk: string, werte?: any) => {
      const t: any = { id: 't' + (++z), zeichen, x: z * 80, y: 40, drehung: 0,
                       gespiegelt: false, bmk, nummern: {}, gruppe: '', ebene: 'plan' };
      if (werte) t.werte = werte;
      plan.teile.push(t); return t;
    };
    const draht = (a: any, an: string, b: any, bn: string) => {
      l++;
      plan.leitungen.push({ id: 'l' + l, ebene: 'plan',
        punkte: [{ x: -900 - l * 40, y: -900 - l * 40 }],
        vonTeil: a.id, vonNr: an, nachTeil: b.id, nachNr: bn });
    };
    return { plan, teil, draht };
  };
});

type Erg = any;
const rechne = (bauen: string, stellung: Record<string, number> = {}): Promise<Erg> =>
  seite.evaluate(([quelle, st]: [string, any]) => {
    const { plan, teil, draht } = (window as any).bau();
    // eslint-disable-next-line no-new-func
    new Function('plan', 'teil', 'draht', quelle)(plan, teil, draht);
    const e = Stromfluss.rechne(plan, st);
    return { ok: e.ok, fehler: e.fehler, werte: e.werte, teilwerte: e.teilwerte,
             warnungen: e.warnungen, annahmen: e.annahmen, maxStrom: e.maxStrom,
             spannung: e.spannung, spannungWinkel: e.spannungWinkel,
             wechsel: e.wechsel, komplex: e.komplex };
  }, [bauen, stellung] as [string, any]);

const WURZEL3 = Math.sqrt(3);

/* ==========================================================================
 * §1 · Die Quelle: 230 V am Strang, 400 V zwischen den Aussenleitern
 * --------------------------------------------------------------------------
 * Gemessen wird mit Voltmetern, weil das die Frage aus dem Unterricht ist:
 * „Was zeigt das Messgerät zwischen L1 und L2?" — und weil ein Voltmeter im
 * Gegensatz zu einer Netznummer auch falsch angeschlossen werden kann.
 * ========================================================================*/
console.log('\n1 · Die Drehstromquelle');

const quelle = await rechne(`
  const q  = teil('drehstromquelle', 'G1');
  const v1 = teil('voltmeter', 'P1');
  const v2 = teil('voltmeter', 'P2');
  const v3 = teil('voltmeter', 'P3');
  draht(q, 'L1', v1, '+'); draht(q, 'N',  v1, '−');
  draht(q, 'L1', v2, '+'); draht(q, 'L2', v2, '−');
  draht(q, 'L2', v3, '+'); draht(q, 'L3', v3, '−');
`);
p('Die Drehstromquelle rechnet', quelle.ok, quelle.fehler);
p('Und zwar als Wechselstrom mit Zeigern', quelle.wechsel === true);
pNah('L1 gegen N sind 230 V', quelle.werte.t2.Ubetrag, 230, 'V');
pNah('L1 gegen L2 sind 400 V', quelle.werte.t3.Ubetrag, 230 * WURZEL3, 'V');
pNah('L2 gegen L3 sind ebenfalls 400 V', quelle.werte.t4.Ubetrag, 230 * WURZEL3, 'V');
/* Der Winkel ist der Punkt. Eine Wurzel drei hat keinen. */
pWinkel('L1 gegen L2 eilt um 30° vor', quelle.werte.t3.Uwinkel, 30);
pWinkel('L2 gegen L3 steht um 90° gedreht dazu', quelle.werte.t4.Uwinkel, -90);
p('Die beiden Aussenleiterspannungen sind gleich gross …',
  nah(quelle.werte.t3.Ubetrag, quelle.werte.t4.Ubetrag, 1e-6));
p('… und trotzdem nicht dieselbe Spannung',
  Math.abs(quelle.werte.t3.Uwinkel - quelle.werte.t4.Uwinkel) > 60);

/* ==========================================================================
 * §2 · Das Klemmenbrett in Stern
 * ========================================================================*/
console.log('\n2 · Motor in Sternschaltung');

const bauMotor = `
  const q = teil('drehstromquelle', 'G1');
  const m = teil('motor-klemmenbrett', 'M1');
  draht(q, 'L1', m, 'U1'); draht(q, 'L2', m, 'V1'); draht(q, 'L3', m, 'W1');
`;
const stern = await rechne(bauMotor, { t2: 1 });
p('Der Motor in Stern rechnet', stern.ok, stern.fehler);
const sU = stern.teilwerte.t2;
pNah('Am Strang U1–U2 liegen 230 V', sU['U1–U2'].Ubetrag, 230, 'V');
pNah('Am Strang V1–V2 ebenso', sU['V1–V2'].Ubetrag, 230, 'V');
pNah('Am Strang W1–W2 ebenso', sU['W1–W2'].Ubetrag, 230, 'V');
pNah('Der Strangstrom ist 230 V / 60 Ω', sU['U1–U2'].Ibetrag, 230 / 60, 'A');
const pStern = sU['U1–U2'].P + sU['V1–V2'].P + sU['W1–W2'].P;
pNah('Die Leistung ist 3 × 230² / 60', pStern, 3 * 230 * 230 / 60, 'W');
/* Die drei Strangströme stehen um 120° auseinander — sonst wäre es kein
   Drehfeld, sondern drei getrennte Wechselstromkreise. */
pWinkel('Strang U liegt auf 0°', sU['U1–U2'].Iwinkel, 0);
pWinkel('Strang V um 120° versetzt', sU['V1–V2'].Iwinkel, -120);
pWinkel('Strang W um weitere 120°', sU['W1–W2'].Iwinkel, 120);

/* ==========================================================================
 * §3 · Dasselbe Klemmenbrett in Dreieck
 * ========================================================================*/
console.log('\n3 · Motor in Dreieckschaltung');

const dreieck = await rechne(bauMotor, { t2: 2 });
p('Der Motor in Dreieck rechnet', dreieck.ok, dreieck.fehler);
const dU = dreieck.teilwerte.t2;
pNah('Am Strang liegen jetzt 400 V', dU['U1–U2'].Ubetrag, 230 * WURZEL3, 'V');
const pDreieck = dU['U1–U2'].P + dU['V1–V2'].P + dU['W1–W2'].P;
pNah('Die Leistung ist 3 × 400² / 60', pDreieck, 3 * (230 * WURZEL3) ** 2 / 60, 'W');
pNah('Dreieck zieht genau die dreifache Leistung von Stern',
  pDreieck / pStern, 3, '', 0.001);
/* Und ohne Brücken ist der Motor nicht falsch geschaltet, sondern offen. */
const ohne = await rechne(bauMotor, { t2: 0 });
p('Ohne Brücken fliesst nichts', ohne.ok && ohne.maxStrom < 1e-6,
  `maxStrom ${ohne.maxStrom}`);

/* ==========================================================================
 * §4 · Der Neutralleiterstrom — die Prüfung, auf die es ankommt
 * --------------------------------------------------------------------------
 * Gemessen mit einem Amperemeter im Neutralleiter. Sein Strom ist eine
 * Unbekannte des Gleichungssystems, also ein Messwert und keine Schätzung.
 * ========================================================================*/
console.log('\n4 · Der Strom im Neutralleiter');

const nLeiter = (lampen: number) => `
  const q = teil('drehstromquelle', 'G1');
  const a = teil('amperemeter', 'P1');
  const h1 = teil('lampe', 'E1');
  ${lampen >= 2 ? "const h2 = teil('lampe', 'E2');" : ''}
  ${lampen >= 3 ? "const h3 = teil('lampe', 'E3');" : ''}
  draht(q, 'L1', h1, 'X1'); draht(h1, 'X2', a, '+');
  ${lampen >= 2 ? "draht(q, 'L2', h2, 'X1'); draht(h2, 'X2', a, '+');" : ''}
  ${lampen >= 3 ? "draht(q, 'L3', h3, 'X1'); draht(h3, 'X2', a, '+');" : ''}
  draht(a, '−', q, 'N');
`;

const einStrang = 230 / 529;

const eine = await rechne(nLeiter(1));
p('Eine Lampe an L1 rechnet', eine.ok, eine.fehler);
pNah('Der Aussenleiter führt 230 V / 529 Ω', eine.werte.t3.Ibetrag, einStrang, 'A');
pNah('Der Neutralleiter führt genau denselben Strom zurück',
  eine.werte.t2.Ibetrag, einStrang, 'A');

const zwei = await rechne(nLeiter(2));
p('Zwei Lampen an L1 und L2 rechnen', zwei.ok, zwei.fehler);
pNah('Jeder Aussenleiter führt weiterhin seinen Strangstrom',
  zwei.werte.t3.Ibetrag, einStrang, 'A');
/* HIER zerbricht die Abkürzung. Zwei Zeiger um 120° versetzt ergeben addiert
   wieder genau einen — nicht zwei. Wer Beträge addiert, bekommt das Doppelte
   und merkt es nie, weil 0,87 A für zwei Lampen plausibel aussieht. */
pNah('Im Neutralleiter fliesst trotzdem nur EIN Strangstrom, nicht zwei',
  zwei.werte.t2.Ibetrag, einStrang, 'A');
p('Und ganz sicher nicht die Summe der Beträge',
  !nah(zwei.werte.t2.Ibetrag, 2 * einStrang, 0.05),
  `ist ${zwei.werte.t2.Ibetrag.toPrecision(5)} A`);

const drei = await rechne(nLeiter(3));
p('Drei gleiche Lampen rechnen', drei.ok, drei.fehler);
pNah('Jeder Aussenleiter führt seinen Strangstrom',
  drei.werte.t3.Ibetrag, einStrang, 'A');
/* Der Satz, den jeder Lernende hören muss: bei gleichmässiger Last ist der
   Neutralleiter stromlos, obwohl alle drei Aussenleiter Strom führen. */
p('Bei symmetrischer Last ist der Neutralleiter stromlos',
  drei.werte.t2.Ibetrag < 1e-3,
  `ist ${drei.werte.t2.Ibetrag.toPrecision(4)} A`);
p('Obwohl in den Aussenleitern sehr wohl Strom fliesst',
  drei.werte.t3.Ibetrag > 0.4);

/* ==========================================================================
 * §5 · Einphasig bleibt einphasig
 * --------------------------------------------------------------------------
 * Die Zeigerrechnung darf die bestehenden Schaltungen nicht verändern. Eine
 * Quelle ohne Phasenversatz muss dieselben Zahlen liefern wie vorher, und
 * zwar auf dem reellen Weg — sonst wäre jede Prüfung in test239 ein Zufall.
 * ========================================================================*/
console.log('\n5 · Einphasig rechnet weiter reell');

const einphasig = await rechne(`
  const q = teil('wechselspannung', 'G1');
  const h1 = teil('lampe', 'E1');
  const h2 = teil('lampe', 'E2');
  draht(q, 'L', h1, 'X1'); draht(h1, 'X2', h2, 'X1'); draht(h2, 'X2', q, 'N');
`);
p('Die Reihenschaltung rechnet', einphasig.ok, einphasig.fehler);
p('Sie wird NICHT komplex gerechnet — der reelle Weg genügt',
  einphasig.komplex === false);
pNah('Und liefert unverändert 115 V je Lampe', einphasig.werte.t2.Ubetrag, 115, 'V');

/* --------------------------------------------------------------------------
 * Und hier die Unterscheidung, die zwei Bögen lang gefehlt hat.
 *
 * „Muss komplex gerechnet werden" und „ist Wechselstrom" sind NICHT dasselbe.
 * Eine einphasige 230-V-Quelle hat die Phasenlage 0, wird also rein reell
 * gerechnet — Wechselstrom ist sie trotzdem. Wer die beiden gleichsetzt,
 * malt an den Lampenstromkreis einen festen Richtungspfeil, und das ist
 * genau die Behauptung, die E731 verbietet.
 *
 * Gefunden hat diesen Fehler ein BILD, kein Prüflauf: die Zahlen stimmten
 * alle, nur der Pfeil zeigte stur in eine Richtung. Deshalb steht er jetzt
 * hier als Zusage.
 * ------------------------------------------------------------------------ */
p('Sie ist trotzdem Wechselstrom', einphasig.wechsel === true);
p('Und ihre Richtung heisst „wechselnd", auch ohne Drehstrom',
  einphasig.werte.t2.richtung === 'wechselnd',
  `ist "${einphasig.werte.t2.richtung}"`);
p('Der Messwert ist der Effektivwert und trägt deshalb kein Vorzeichen',
  einphasig.werte.t2.U === einphasig.werte.t2.Ubetrag);
p('Der Winkel unterscheidet die beiden Richtungen trotzdem: 0° oder 180°',
  Math.abs(Math.abs(einphasig.werte.t1.Iwinkel - einphasig.werte.t2.Iwinkel) - 180) < 0.5
  || Math.abs(einphasig.werte.t1.Iwinkel - einphasig.werte.t2.Iwinkel) < 0.5,
  `${einphasig.werte.t1.Iwinkel}° gegen ${einphasig.werte.t2.Iwinkel}°`);

/* Gleichstrom dagegen ist beides nicht — und behält sein Vorzeichen. */
const batterie = await rechne(`
  const q = teil('batterie', 'G1');
  const h = teil('lampe', 'E1', { R: 100 });
  draht(q, '+', h, 'X1'); draht(h, 'X2', q, '−');
`);
p('Die Batterie ist weder komplex noch Wechselstrom',
  batterie.komplex === false && batterie.wechsel === false);
p('Und ihr Messwert behält das Vorzeichen als Richtung',
  batterie.werte.t2.U !== batterie.werte.t2.Ubetrag
  || batterie.werte.t2.U > 0);

/* ==========================================================================
 * §6 · Die Stromrichtung — und wann sie eine Lüge wäre
 * --------------------------------------------------------------------------
 * Die Knotenpotentialanalyse liefert vorzeichenbehaftete Ströme, die
 * Richtung ist also fast umsonst zu haben. Genau das ist die Gefahr: bei
 * Wechselstrom ist derselbe Pfeil falsch, weil der Strom hundertmal je
 * Sekunde umkehrt. Diese Prüfung verlangt deshalb ZWEIERLEI — dass die
 * Richtung bei Gleichstrom steht, und dass sie bei Wechselstrom NICHT als
 * feste Richtung ausgegeben wird.
 * ========================================================================*/
console.log('\n6 · Stromrichtung');

/* Gleichstrom: die Batterie treibt, die Richtung ist eine Tatsache. */
const gleich = await rechne(`
  const q = teil('batterie', 'G1');
  const h = teil('lampe', 'E1', { R: 100 });
  draht(q, '+', h, 'X1'); draht(h, 'X2', q, '−');
`);
p('Der Gleichstromkreis rechnet', gleich.ok, gleich.fehler);
p('Bei Gleichstrom steht eine feste Richtung da',
  gleich.werte.t2.richtung === 'vor' || gleich.werte.t2.richtung === 'rueck',
  `ist "${gleich.werte.t2.richtung}"`);
p('Sie nennt die beiden Klemmen, damit ein Pfeil weiss, wohin er zeigt',
  gleich.werte.t2.vonKlemme === 'X1' && gleich.werte.t2.nachKlemme === 'X2');
p('Und sagt es in einem Satz',
  /fliesst von X[12] nach X[12]/.test(gleich.werte.t2.richtungstext),
  gleich.werte.t2.richtungstext);
p('Bei Gleichstrom gibt es keinen „Augenblick" — das Feld bleibt leer',
  gleich.werte.t2.richtungJetzt === undefined);

/* Das Umpolen muss die Richtung umdrehen. Ohne diese Zusage wäre „vor"
   auch dann richtig, wenn es gar nicht gerechnet würde. */
const umgepolt = await rechne(`
  const q = teil('batterie', 'G1');
  const h = teil('lampe', 'E1', { R: 100 });
  draht(q, '−', h, 'X1'); draht(h, 'X2', q, '+');
`);
p('Umgepolt dreht sich die Richtung um',
  umgepolt.werte.t2.richtung !== gleich.werte.t2.richtung,
  `vorher "${gleich.werte.t2.richtung}", nachher "${umgepolt.werte.t2.richtung}"`);

/* Ohne Strom gibt es keine Richtung — auch keine erfundene. */
const dunkel = await rechne(`
  const q = teil('batterie', 'G1');
  const s = teil('ch-schema0', 'S1');
  const h = teil('lampe', 'E1', { R: 100 });
  draht(q, '+', s, '3'); draht(s, '4', h, 'X1'); draht(h, 'X2', q, '−');
`);
p('Fliesst nichts, ist die Richtung „keine"', dunkel.werte.t3.richtung === 'keine',
  `ist "${dunkel.werte.t3.richtung}"`);
p('Und der Satz behauptet keine Richtung',
  !/fliesst von/.test(dunkel.werte.t3.richtungstext), dunkel.werte.t3.richtungstext);

/* Und jetzt der Punkt, auf den es ankommt. */
p('Bei Wechselstrom ist die Richtung NICHT fest, sondern „wechselnd"',
  drei.werte.t3.richtung === 'wechselnd', `ist "${drei.werte.t3.richtung}"`);
/* Die Zahl muss stimmen: 50 Hz sind 50 volle Perioden je Sekunde, und die
   Richtung kehrt dabei HUNDERTMAL um — zweimal je Periode. „50-mal die
   Richtung gewechselt" ist die geläufige Redensart und trotzdem falsch; in
   einem Lehrmittel ist eine geläufige falsche Zahl die schlechteste Sorte. */
p('Der Satz nennt die Umkehr richtig: hundertmal, nicht fünfzigmal',
  /hundertmal/.test(drei.werte.t3.richtungstext)
  && !/50-mal je Sekunde/.test(drei.werte.t3.richtungstext),
  drei.werte.t3.richtungstext);
p('Und nennt den Pfeil beim Namen: Zählrichtung',
  /Zählrichtung/.test(drei.werte.t3.richtungstext));
p('Für den Bezugsaugenblick steht trotzdem eine Richtung da',
  ['vor', 'rueck', 'quer'].includes(drei.werte.t3.richtungJetzt),
  `ist "${drei.werte.t3.richtungJetzt}"`);
p('Und der Satz nennt auch diesen Augenblick',
  /Scheitels von L1/.test(drei.werte.t3.richtungstext));

/* Die drei Stränge eines Drehstrommotors dürfen im selben Augenblick NICHT
   alle dasselbe tun — sonst wäre es kein Drehfeld. Bei 0°, −120° und +120°
   ist der Kosinus 1, −0,5 und −0,5: einer vor, zwei zurück. */
const richtungen = ['U1–U2', 'V1–V2', 'W1–W2'].map(k => stern.teilwerte.t2[k].richtungJetzt);
p('Im Augenblick des Scheitels fliesst es nicht in allen drei Strängen gleich',
  new Set(richtungen).size > 1, richtungen.join(', '));
p('Genau einer der drei Stränge führt vorwärts',
  richtungen.filter((r: string) => r === 'vor').length === 1, richtungen.join(', '));

/* ==========================================================================
 * §7 · Und der Pfeil steht wirklich im Bild
 * --------------------------------------------------------------------------
 * Eine gerechnete Richtung, die niemand sieht, beantwortet keine Frage. Hier
 * wird deshalb der fertige SVG geprüft — dasselbe Bild, das die Planfläche
 * zeigt, nur ohne Browserfenster darum.
 *
 * Die entscheidende Zusage ist die letzte: der Unterschied zwischen
 * Gleich- und Wechselstrom muss in der FORM stecken. Ein Pfeil gegen zwei.
 * Wer die Farben nicht unterscheidet, muss ihn trotzdem sehen — §38 [hart].
 * ========================================================================*/
console.log('\n7 · Der Pfeil im Bild');

const zeichne = (bauen: string, stellung: Record<string, number> = {}): Promise<string> =>
  seite.evaluate(([quelle, st]: [string, any]) => {
    const { plan, teil, draht } = (window as any).bau();
    // eslint-disable-next-line no-new-func
    new Function('plan', 'teil', 'draht', quelle)(plan, teil, draht);
    const e = Stromfluss.rechne(plan, st);
    return Schaltplan.alsSvg(plan, { strom: e.ok ? {
      netzStrom: e.netzStrom, leitungNetz: e.leitungNetz,
      werte: e.werte, maxStrom: e.maxStrom } : undefined });
  }, [bauen, stellung] as [string, any]);

/* Nur die Richtungsmarke untersuchen, nicht das unterschiedliche Quellensymbol.
   Die beiden Pfeilspitzen werden an ihrer gefüllten Form erkannt; eine neue
   Reihenfolge der SVG-Pfadbefehle darf dieselbe Form weiterhin beschreiben. */
const directionMarks = (svg: string) => seite.evaluate(markup => {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0';
  host.innerHTML = markup;
  document.body.appendChild(host);
  try {
    return [...host.querySelectorAll<SVGGElement>('.sp-richtung')].flatMap(mark => {
      const arrow = mark.querySelector<SVGPathElement>('.sp-richtung-pfeil');
      const background = mark.querySelector<SVGRectElement>('.sp-richtung-grund');
      const text = mark.querySelector<SVGTextElement>('.sp-richtung-text');
      const matrix = mark.transform.baseVal.consolidate()?.matrix;
      const arrowMatrix = arrow?.transform.baseVal.consolidate()?.matrix;
      if (!arrow || !background || !text || !matrix || !arrowMatrix) return [];
      const x = background.x.baseVal.value, y = background.y.baseVal.value;
      const width = background.width.baseVal.value, height = background.height.baseVal.value;
      const corners = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]]
        .map(([px, py]) => new DOMPoint(px, py).matrixTransform(matrix));
      return [{
        id: mark.closest('.sp-teil')?.getAttribute('data-id'),
        kind: mark.getAttribute('data-stromart'), direction: mark.getAttribute('data-richtung'),
        text: text.textContent, role: mark.getAttribute('role'),
        accessible: mark.getAttribute('aria-label'), title: mark.querySelector('title')?.textContent,
        path: arrow.getAttribute('d'),
        forwardHead: arrow.isPointInFill(new DOMPoint(8, 4)) && arrow.isPointInFill(new DOMPoint(8, -4)),
        backwardHead: arrow.isPointInFill(new DOMPoint(-8, 4)) && arrow.isPointInFill(new DOMPoint(-8, -4)),
        axis: { x: arrowMatrix.a, y: arrowMatrix.b },
        center: { x: matrix.e, y: matrix.f },
        anchor: { x: Number(mark.dataset.ankerX), y: Number(mark.dataset.ankerY) },
        normal: { x: Number(mark.dataset.normalX), y: Number(mark.dataset.normalY) },
        declaredWidth: Number(mark.dataset.breite), declaredHeight: Number(mark.dataset.hoehe), width, height,
        straight: matrix.b === 0 && matrix.c === 0 && !text.hasAttribute('transform'),
        bounds: { l: Math.min(...corners.map(c => c.x)), r: Math.max(...corners.map(c => c.x)),
                  o: Math.min(...corners.map(c => c.y)), u: Math.max(...corners.map(c => c.y)) }
      }];
    });
  } finally {
    host.remove();
  }
}, svg);

const svgGleich = await zeichne(`
  const q = teil('batterie', 'G1');
  const h = teil('lampe', 'E1');
  draht(q, '+', h, 'X1'); draht(h, 'X2', q, '−');
`);
const dcMarks = await directionMarks(svgGleich);
p('Gleichstrom: ein Richtungspfeil steht im Bild', dcMarks.length > 0);
p('Gleichstrom: jede Marke hat genau eine kräftige Pfeilspitze',
  dcMarks.length > 0 && dcMarks.every(mark => mark.forwardHead && !mark.backwardHead));
p('Gleichstrom: die Marke nennt sichtbar das Klemmenpaar',
  dcMarks.find(mark => mark.id === 't2')?.text === 'X1 → X2');

const svgWechsel = await zeichne(`
  const q = teil('wechselspannung', 'G1');
  const h = teil('lampe', 'E1');
  draht(q, 'L', h, 'X1'); draht(h, 'X2', q, 'N');
`);
const acMarks = await directionMarks(svgWechsel);
p('Wechselstrom: ein Richtungspfeil steht im Bild', acMarks.length > 0);
p('Wechselstrom: jede Marke hat zwei entgegengesetzte Pfeilspitzen',
  acMarks.length > 0 && acMarks.every(mark => mark.forwardHead && mark.backwardHead));
p('Wechselstrom: das Klemmenpaar zeigt sichtbar beide Richtungen',
  acMarks.find(mark => mark.id === 't2')?.text === 'X1 ↔ X2');
p('Wechselstrom: der Pfeil trägt den Satz zur Zählrichtung',
  /Zählrichtung/.test(svgWechsel) && /hundertmal/.test(svgWechsel));

/* Die Form muss den Unterschied tragen, nicht die Farbe.
   -------------------------------------------------------------------------
   Hier stand zuerst ein Vergleich der ganzen BILDER — und der war wertlos:
   die zwei Pläne enthalten ohnehin verschiedene Symbole (Batterie gegen
   Wechselspannungsquelle), also unterscheiden sie sich immer. Die Zusage
   konnte gar nicht rot werden, und §55.2 sagt, was das dann ist: keine
   Zusage. Verglichen wird jetzt der PFEIL, und nur er. */
p('Der Unterschied steckt in der Form des Pfeils, nicht in der Farbe (§38)',
  !!dcMarks[0]?.path && !!acMarks[0]?.path && dcMarks[0].path !== acMarks[0].path);
p('Jede Marke hat Hintergrund, waagrechten Text und ihre tatsächlichen Masse',
  [...dcMarks, ...acMarks].every(mark => mark.straight && mark.width >= 48 && mark.width <= 76
    && mark.height === 44 && mark.declaredWidth === mark.width && mark.declaredHeight === mark.height));
p('Stromart und Richtung bleiben auch ohne Farbunterschied auslesbar',
  dcMarks.every(mark => mark.kind === 'dc' && ['vor', 'rueck'].includes(mark.direction || ''))
  && acMarks.every(mark => mark.kind === 'ac' && mark.direction === 'wechselnd'));
p('Die Richtungsmarke hat denselben erklärenden Titel und zugänglichen Namen',
  [...dcMarks, ...acMarks].every(mark => mark.role === 'img' && !!mark.accessible
    && mark.accessible === mark.title));

const reverseMarks = await directionMarks(await zeichne(`
  const q = teil('batterie', 'G1');
  const h = teil('lampe', 'E1');
  draht(q, '−', h, 'X1'); draht(h, 'X2', q, '+');
`));
const forwardLamp = dcMarks.find(mark => mark.id === 't2');
const reverseLamp = reverseMarks.find(mark => mark.id === 't2');
p('Umpolen kehrt den gezeichneten Pfeil wirklich um',
  !!forwardLamp && !!reverseLamp && forwardLamp.direction === 'vor' && reverseLamp.direction === 'rueck'
  && Math.hypot(forwardLamp.axis.x + reverseLamp.axis.x, forwardLamp.axis.y + reverseLamp.axis.y) < 1e-6);
p('Umpolen verschiebt die Marke nicht auf die andere Symbolseite',
  !!forwardLamp && !!reverseLamp && forwardLamp.center.x === reverseLamp.center.x
  && forwardLamp.center.y === reverseLamp.center.y
  && forwardLamp.anchor.x === reverseLamp.anchor.x && forwardLamp.anchor.y === reverseLamp.anchor.y);
p('Nach dem Umpolen steht das umgekehrte Klemmenpaar im Bild', reverseLamp?.text === 'X2 → X1');

const namedMarks = await directionMarks(await zeichne(`
  const q = teil('batterie', 'G1');
  const h = teil('lampe', 'E1');
  h.nummern.X1 = 'L <"'; h.nummern.X2 = 'N &>';
  draht(q, '+', h, 'X1'); draht(h, 'X2', q, '−');
`));
const namedLamp = namedMarks.find(mark => mark.id === 't2');
p('Eigene Anschlussanzeigen bleiben sichtbar und werden als Text escaped',
  namedLamp?.text === 'L <" → N &>' && namedLamp.accessible === namedLamp.title
  && !!namedLamp.accessible?.includes('von L <" nach N &>'));

/* E733/L253: aussermittige Klemmen hatten die Pfeile IN FI und Quelle
   geschoben. Die erwarteten Rahmen kommen aus den tatsächlichen Symbolmassen,
   nicht aus derselben Platzierungsformel, die hier geprüft wird. */
const directionCases = [
  { name: 'FI', id: 't2', frame: { l: 0, o: 0, r: 60, u: 70 }, vertical: true, rotation: '', fi: true },
  { name: 'FI gedreht und gespiegelt', id: 't2', frame: { l: -5, o: 5, r: 65, u: 65 },
    vertical: false, rotation: 'f.drehung = 90; f.gespiegelt = true;', fi: true },
  { name: 'Drehstromquelle', id: 't1', frame: { l: 0, o: 0, r: 160, u: 80 }, vertical: false, rotation: '', fi: false },
  { name: 'Drehstromquelle gedreht und gespiegelt', id: 't1', frame: { l: 40, o: -40, r: 120, u: 120 },
    vertical: true, rotation: 'q.drehung = 90; q.gespiegelt = true;', fi: false }
];
for (const item of directionCases) {
  const source = item.fi ? `
    const q = teil('wechselspannung', 'G1');
    const f = teil('fi-schutzschalter', 'F1');
    const h = teil('lampe', 'E1');
    ${item.rotation}
    draht(q, 'L', f, '1'); draht(f, '2', h, 'X1');
    draht(h, 'X2', f, 'N2'); draht(f, 'N', q, 'N');
  ` : `
    const q = teil('drehstromquelle', 'G1');
    const h = teil('lampe', 'E1');
    ${item.rotation}
    draht(q, 'L1', h, 'X1'); draht(h, 'X2', q, 'N');
  `;
  const marks = await directionMarks(await zeichne(source, item.fi ? { t2: 1 } : {}));
  const mark = marks.find(value => value.id === item.id);
  p(item.name + ': die ganze Marke bleibt mit Abstand ausserhalb des Symbols',
    !!mark && (item.vertical ? mark.bounds.r <= item.frame.l - 7.99 : mark.bounds.u <= item.frame.o - 7.99));
  p(item.name + ': der Skalierungsanker liegt auf der freien Symbolkante',
    !!mark && (item.vertical
      ? mark.anchor.x === item.frame.l && mark.anchor.y === (item.frame.o + item.frame.u) / 2
        && mark.normal.x === -1 && mark.normal.y === 0
      : mark.anchor.x === (item.frame.l + item.frame.r) / 2 && mark.anchor.y === item.frame.o
        && mark.normal.x === 0 && mark.normal.y === -1));
}

/* --------------------------------------------------------------------------
 * DIE MESSWERTE AN MEHRTEILIGEN BAUTEILEN
 *
 * An einem Klemmenbrett, einer Drehstromquelle und einem Übertrager stand
 * GAR KEINE Zahl: die Beschriftung kannte diese Arten nicht. Gefunden auf
 * einem Bild, nicht in einem Prüflauf.
 *
 * WELCHES Glied gezeigt wird, ist die zweite Frage. Nachgemessen führen am
 * Klemmenbrett in Stern alle fünf Glieder — drei Wicklungen und zwei Brücken
 * — GENAU DENSELBEN Strom; der Unterschied steht in der siebten Stelle.
 * „Das Glied mit dem grössten Strom" entscheidet dort also das Rundungs-
 * rauschen. Nach der Leistung liegen dieselben fünf fünf Grössenordnungen
 * auseinander (881 W gegen 0,015 W). Danach wird ausgewählt.
 * ------------------------------------------------------------------------ */
const zeichneMess = (bauen: string, stellung: Record<string, number> = {}): Promise<string> =>
  seite.evaluate(([quelle, st]: [string, any]) => {
    const { plan, teil, draht } = (window as any).bau();
    // eslint-disable-next-line no-new-func
    new Function('plan', 'teil', 'draht', quelle)(plan, teil, draht);
    const e = Stromfluss.rechne(plan, st);
    return Schaltplan.alsSvg(plan, { messwerte: true, strom: e.ok ? {
      netzStrom: e.netzStrom, leitungNetz: e.leitungNetz, werte: e.werte,
      teilwerte: e.teilwerte, maxStrom: e.maxStrom } : undefined });
  }, [bauen, stellung] as [string, any]);

const svgMotor = await zeichneMess(`
  const q = teil('drehstromquelle', 'G1');
  const m = teil('motor-klemmenbrett', 'M1');
  draht(q, 'L1', m, 'U1'); draht(q, 'L2', m, 'V1'); draht(q, 'L3', m, 'W1');
  draht(q, 'PE', m, 'PE');
`, { t2: 1 });
p('Am Klemmenbrett steht überhaupt eine Zahl',
  /sp-messwert/.test(svgMotor));
p('Und zwar die STRANGSPANNUNG',
  svgMotor.includes('>230 V<'),
  'gefunden: ' + (svgMotor.match(/>[^<]*V</g) || []).join(' ').slice(0, 90));
p('Der Strangstrom steht auch da', svgMotor.includes('>3.83 A<'),
  (svgMotor.match(/>[^<]*A</g) || []).join(' ').slice(0, 60));
p('Und die Leistung ist die SUMME der drei Stränge',
  svgMotor.includes('>2.64 kW<'),
  (svgMotor.match(/>[^<]*W</g) || []).join(' ').slice(0, 60));
/* Eine Brücke hat 0,0038 V. Stünde SIE am Symbol, wäre die Aussage „am
   Motor liegt nichts an" — und nach dem Strom allein könnte sie gewinnen. */
p('Und ausdrücklich nicht die Millivolt einer Brücke',
  !/>0(\.0+)? ?V</.test(svgMotor) && !/>[0-9.]+ mV</.test(svgMotor),
  (svgMotor.match(/>[^<]*V</g) || []).join(' ').slice(0, 90));

/* Beim Übertrager wird NICHT summiert: seine zwei Seiten sind derselbe
   Leistungsfluss, einmal hinein und einmal hinaus. */
const svgTrafo = await zeichneMess(`
  const q = teil('wechselspannung', 'G1');
  const T = teil('transformator', 'T1');
  const h = teil('klingel', 'E1', { R: 24 });
  draht(q, 'L', T, '1U'); draht(T, '1V', q, 'N');
  draht(T, '2U', h, 'X1'); draht(h, 'X2', T, '2V');
`);
p('Am Übertrager steht die durchgehende Leistung — 6 W',
  svgTrafo.includes('>6 W<'),
  (svgTrafo.match(/>[^<]*W</g) || []).join(' '));
p('Und ausdrücklich nicht die doppelte Summe beider Seiten',
  !svgTrafo.includes('>12 W<'),
  (svgTrafo.match(/>[^<]*W</g) || []).join(' '));

const svgAus = await zeichne(`
  const q = teil('wechselspannung', 'G1');
  const s = teil('ch-schema0', 'S1');
  const h = teil('lampe', 'E1');
  draht(q, 'L', s, '3'); draht(s, '4', h, 'X1'); draht(h, 'X2', q, 'N');
`, {});
p('Fliesst nichts, wird auch kein Pfeil gemalt',
  !svgAus.includes('sp-richtung'));

/* ==========================================================================
 * §8 · Der Transformator — Spannung geteilt, Strom vervielfacht
 * --------------------------------------------------------------------------
 * Ein idealer Übertrager hält zwei Verhältnisse ein, und das dritte folgt
 * daraus zwingend:
 *
 *     U1 = ü · U2        die Spannung wird geteilt
 *     I2 = ü · I1        der Strom wird im selben Mass grösser
 *     U1·I1 = U2·I2      also geht die Leistung unverändert hindurch
 *
 * Die dritte Zeile ist die Prüfung, auf die es ankommt. Sie steht nirgends
 * im Code — sie muss sich ERGEBEN. Wer nur die Spannung teilt und den Strom
 * vergisst, bekommt einen Transformator, der Leistung erfindet, und das
 * fällt an der Spannung allein nicht auf.
 * ========================================================================*/
console.log('\n8 · Der Transformator');

/* Ein Klingeltransformator: 230 V auf 12 V, daran eine 12-V-Klingel. */
const trafo = await rechne(`
  const q = teil('wechselspannung', 'G1');
  const T = teil('transformator', 'T1');
  const h = teil('klingel', 'E1', { R: 24 });
  draht(q, 'L', T, '1U'); draht(T, '1V', q, 'N');
  draht(T, '2U', h, 'X1'); draht(h, 'X2', T, '2V');
`);
p('Der Transformator rechnet', trafo.ok, trafo.fehler);
pNah('Primär liegen 230 V an', trafo.werte.t2.Ubetrag, 230, 'V');
const sek = trafo.teilwerte.t2['2U–2V'];
p('Es gibt einen Messwert für die Sekundärseite', !!sek);
pNah('Sekundär kommen 12 V heraus', sek.Ubetrag, 12, 'V');
pNah('Durch die Klingel fliessen 12 V / 24 Ω', sek.Ibetrag, 12 / 24, 'A');
/* Und der Primärstrom ist um die Übersetzung KLEINER. */
pNah('Primär fliesst nur der ü-te Teil davon',
  trafo.werte.t2.Ibetrag, (12 / 24) / (230 / 12), 'A');

/* DIE ZUSAGE, DIE DEN GANZEN ÜBERTRAGER TRÄGT — und ein Fallstrick darin.
   -------------------------------------------------------------------------
   Hier stand zuerst: Primärleistung gegen Sekundärleistung, beide aus den
   Messwerten des Übertragers. Das sah zwingend aus und war ein ZIRKELSCHLUSS:
   der sekundäre Strom wird als „primärer mal Übersetzung" abgeleitet, also
   stimmt U1·I1 = U2·I2 auch dann, wenn der Übertrager in der MATRIX falsch
   steht. Die Gegenprobe hat es bewiesen — mit einem Stempel, der den Strom
   gar nicht übersetzt, blieb die Zusage grün, während die Klingel 9,58 A
   statt 0,5 A bekam.

   Verglichen wird deshalb gegen die LAST. Ihre Leistung rechnet sich aus den
   Knotenspannungen und ihrem eigenen Widerstand — sie weiss nichts vom
   Übertrager und kann seinen Fehler nicht mittragen. */
const pPrim = trafo.werte.t2.Ubetrag * trafo.werte.t2.Ibetrag;
const pLast = trafo.werte.t3.P;
pNah('Die Leistung geht unverändert hindurch — gemessen an der LAST',
  pPrim, pLast, 'W', 0.002);
p('Sie ist auch nicht null — sonst wäre die Zusage geschenkt',
  pLast > 5, `${pLast.toFixed(2)} W`);
/* Und die abgeleitete Sekundärseite muss zur Last passen, sonst behauptet
   der Übertrager etwas anderes als der Kreis, an dem er hängt. */
pNah('Der abgeleitete Sekundärstrom stimmt mit dem der Last überein',
  sek.Ibetrag, trafo.werte.t3.Ibetrag, 'A', 0.002);

/* Eine andere Übersetzung muss andere Zahlen geben — sonst wäre `ue`
   gar nicht gelesen worden. */
const trafo2 = await rechne(`
  const q = teil('wechselspannung', 'G1');
  const T = teil('transformator', 'T1', { ue: 10 });
  const h = teil('klingel', 'E1', { R: 24 });
  draht(q, 'L', T, '1U'); draht(T, '1V', q, 'N');
  draht(T, '2U', h, 'X1'); draht(h, 'X2', T, '2V');
`);
pNah('Mit Übersetzung 10 kommen 23 V heraus',
  trafo2.teilwerte.t2['2U–2V'].Ubetrag, 23, 'V');

/* Leerlauf: ohne Last fliesst nichts, und die Spannung steht trotzdem an.
   Ein idealer Übertrager hat keinen Leerlaufstrom — das ist eine Annahme,
   und sie steht am Bauteil. */
const leerlauf = await rechne(`
  const q = teil('wechselspannung', 'G1');
  const T = teil('transformator', 'T1');
  const v = teil('voltmeter', 'P1');
  draht(q, 'L', T, '1U'); draht(T, '1V', q, 'N');
  draht(T, '2U', v, '+'); draht(v, '−', T, '2V');
`);
p('Im Leerlauf rechnet er auch', leerlauf.ok, leerlauf.fehler);
pNah('Das Voltmeter zeigt die 12 V', leerlauf.werte.t3.Ubetrag, 12, 'V', 0.02);
p('Und primär fliesst so gut wie nichts', leerlauf.werte.t2.Ibetrag < 1e-3,
  `${leerlauf.werte.t2.Ibetrag.toExponential(2)} A`);
/* --------------------------------------------------------------------------
 * UND DIE GEGENRICHTUNG — sie gehört zwingend hierher.
 *
 * Damit der Übertrager rechnen konnte, musste die Schwelle gelockert werden,
 * ab der eine Matrix als singulär gilt: sie stand auf genau dem Wert von
 * GMIN, und eine freischwebende Sekundärseite hängt NUR an GMIN.
 *
 * Eine gelockerte Schwelle darf aber nicht dazu führen, dass eine wirklich
 * unlösbare Schaltung stillschweigend irgendwelche Zahlen liefert. Gemessen:
 * der echte singuläre Fall hat den Pivot exakt null, der Übertrager rund
 * 1e-12 — dazwischen liegen die neue Schwelle und reichlich Platz.
 * ------------------------------------------------------------------------ */
const zweiQuellen = await rechne(`
  const q1 = teil('wechselspannung', 'G1');
  const q2 = teil('wechselspannung', 'G2');
  const h  = teil('lampe', 'E1');
  draht(q1, 'L', q2, 'L'); draht(q1, 'N', q2, 'N');
  draht(q1, 'L', h, 'X1'); draht(h, 'X2', q1, 'N');
`);
p('Zwei ideale Quellen parallel bleiben unlösbar — auch mit der neuen Schwelle',
  zweiQuellen.ok === false, `ok=${zweiQuellen.ok}`);
p('Und die Meldung sagt auch warum',
  /eindeutige/.test(String(zweiQuellen.fehler)), zweiQuellen.fehler);

p('Der Übertrager nennt seine Annahme',
  (trafo.annahmen || []).some((a: string) => /ideal|Verluste/.test(a)),
  (trafo.annahmen || []).join(' | ').slice(0, 90));

p('Keine Fehler auf der Seite', fehler.length === 0, fehler.join(' | '));

console.log(`\n${ok} bestanden, ${weg} gescheitert`);
await browser.close();
server.close();
process.exit(weg ? 1 : 0);
