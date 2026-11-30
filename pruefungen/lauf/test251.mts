/* Suite 251 — Seitenzahlen und Kopfzeile beim Drucken (E244)
 * ============================================================================
 * AUFGABEN.md nannte es den „sichtbarsten Unterschied zu Word für
 * abzugebende Berichte": der Ausdruck hatte keine Seitenzahlen, keine
 * Kopfzeile, kein Datum. Jetzt leben sie in @page-Randkästen.
 *
 * §1 DER DRUCKRAHMEN TRÄGT DIE REGELN: counter(page) im Fusskasten, Titel
 *    und Datum oben, die erste Seite ohne Kopf (der H1 steht dort schon),
 *    und ein Titel mit Anführungszeichen und Backslash sprengt die
 *    CSS-content-Zeichenkette nicht.
 * §2 ECHTE BYTES, RUNDGELESEN: derselbe Rahmen wird per Chromium zu einem
 *    echten PDF gedruckt, das PDF wird in Redion EINGELESEN (derselbe Weg
 *    wie jedes Schul-Skript), und der Suchtext der zweiten Seite muss
 *    „Seite 2 von" und den Titel aus der Kopfzeile tragen. Redion liest
 *    seinen eigenen Ausdruck.
 * ==========================================================================*/
import _pfad from 'node:path';
const WURZEL = _pfad.resolve(import.meta.dirname, '../..');
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const PORT = 9011;
const TYP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2'
};
const server = createServer((q, a) => {
  let pfad = join(WURZEL, decodeURIComponent((q.url || '/').split('?')[0]!));
  if (existsSync(pfad) && statSync(pfad).isDirectory()) pfad = join(pfad, 'index.html');
  if (!existsSync(pfad) || !pfad.startsWith(WURZEL)) { a.statusCode = 404; a.end('weg'); return; }
  a.setHeader('Content-Type', TYP[extname(pfad)] || 'application/octet-stream');
  a.end(readFileSync(pfad));
});
await new Promise<void>(f => server.listen(PORT, () => f()));

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1400, height: 950 } });
const fehler: string[] = [];
p.on('pageerror', e => fehler.push('PAGEERROR: ' + e.message));

let ok = 0, weg = 0;
const pr = (name: string, gut: unknown, ist = ''): void => {
  if (gut) ok++; else weg++;
  console.log((gut ? '  ✓ ' : '  ✗ ') + name + (gut || !ist ? '' : ' — ' + ist));
};

await p.goto(`http://localhost:${PORT}/index.html`);
await p.waitForFunction(() => typeof App !== 'undefined' && typeof Store !== 'undefined' &&
  (document.getElementById('tree')?.children.length || 0) > 0, null, { timeout: 30000 });
await p.evaluate(() => {
  Store.setMeta('rundgangGesehen', true);
  document.getElementById('rg-willkommen')?.remove();
  document.querySelector('.produkt-onboarding-lage')?.remove();
});

console.log('\n1 · Der Druckrahmen trägt Kopf, Datum und Seitenzähler');
/* Der Titel ist absichtlich gemein: Anführungszeichen und Backslash. */
const planTitel = 'Steuerung <Probe> & ' + 'Langtitel'.repeat(20);
type Druckprobe = 'a4-quer' | 'a3-hoch' | 'a3-quer';
const druckDokument = async (format?: Druckprobe, projektTitel = 'Bericht "Q3" \\ Schluss') => {
  const dokument = p.evaluate(async ({ planTitel, format, projektTitel }) => {
    const s = Store.addPage(null, { text: projektTitel });
    for (let i = 1; !format && i <= 100; i++)
      Store.addBlock(s.id, 'p', { text: 'Absatz ' + i + ': Der Prüfbericht beschreibt ' +
        'die Messreihe am Ohmschen Widerstand und die daraus errechnete Leistung.' });
    Store.addBlock(s.id, 'schaltplan', { text: planTitel, plan: {
      breite: 800, hoehe: 600,
      leitungen: [{ id: 'drucklinie', punkte: [{ x: 100, y: 100 }, { x: 300, y: 100 }] }],
      texte: [{ id: 'hinweis', t: 'ZeichnungAlpha', x: 660, y: 545, ebene: 'plan' }]
    } });
    Store.addBlock(s.id, 'schaltplan', { text: 'Steuerung Beta', plan: { breite: 500, hoehe: 900 } });
    const vorher = new Set(document.querySelectorAll('iframe'));
    const fertig = new Promise<string>(loese => {
      const beobachter = new MutationObserver(() => {
        const rahmen = [...document.querySelectorAll('iframe')].find(f => !vorher.has(f));
        const d = rahmen?.contentDocument;
        if (d && d.body && d.body.innerHTML) {
          beobachter.disconnect();
          loese(d.documentElement.outerHTML);
        }
      });
      beobachter.observe(document.body, { childList: true, subtree: true });
    });
    if (format) Werkzeuge.teilenMenue(document.getElementById('btn-page-menu'), Store.getBlock(s.id));
    else void Werkzeuge.drucken(Store.getBlock(s.id));
    return Promise.race([fertig, new Promise<string>(l => setTimeout(() => l(''), 15000))]);
  }, { planTitel, format, projektTitel });
  if (format) {
    await p.getByRole('menuitem', { name: /Papierformat zum Drucken wählen/ }).click();
    const namen = { 'a4-quer': 'A4 Querformat', 'a3-hoch': 'A3 Hochformat', 'a3-quer': 'A3 Querformat' };
    await p.locator('.overlay').getByRole('button', { name: namen[format] }).click();
  }
  return dokument;
};
const druckDoc = await druckDokument();

pr('Es gibt ein Druckdokument', druckDoc.length > 500, druckDoc.length + ' Zeichen');
pr('Der Fusskasten zählt: „Seite " counter(page) " von " counter(pages)',
  /@bottom-center\{content:"Seite " counter\(page\) " von " counter\(pages\)/.test(druckDoc));
pr('Der Titel steht oben links — mit escaptem " und \\',
  druckDoc.includes('@top-left{content:"Bericht \\"Q3\\" \\\\ Schluss"'),
  (druckDoc.match(/@top-left\{[^}]{0,60}/) || ['(kein top-left)'])[0]);
pr('Das Datum steht oben rechts (Tag. Monat Jahr)',
  /@top-right\{content:"\d{1,2}\. [A-ZÄÖÜ][a-zä]+ \d{4}"/.test(druckDoc),
  (druckDoc.match(/@top-right\{[^}]{0,60}/) || ['(kein top-right)'])[0]);
pr('Die erste Seite trägt keinen Kopf — dort steht der H1',
  /@page:first\{@top-left\{content:none\}@top-right\{content:none\}\}/.test(druckDoc));
pr('Der Rand wohnt in @page, der body hat keinen zweiten (margin:0)',
  /@page\{size:A4;margin:20mm 18mm 22mm/.test(druckDoc) && /body\{[^}]*margin:0/.test(druckDoc));

console.log('\n2 · Echte Bytes: Redion liest seinen eigenen Ausdruck');
const druckSeite = await b.newPage();
await druckSeite.setContent(druckDoc, { waitUntil: 'load' });
await druckSeite.emulateMedia({ media: 'print' });
await druckSeite.setViewportSize({ width: 658, height: 964 });
const plaene = await druckSeite.locator('.plan-druck').evaluateAll(figuren => figuren.map(figur => {
  const titel = figur.querySelector<HTMLElement>('strong')!;
  const nummer = figur.querySelector<HTMLElement>('figcaption span')!;
  return {
    titel: titel.textContent, nummer: nummer.textContent,
    passt: titel.scrollWidth <= titel.clientWidth && nummer.getBoundingClientRect().right <= figur.getBoundingClientRect().right,
    svg: !!figur.querySelector('svg.sp-flaeche')
  };
}));
pr('Planname bleibt vollständig, Blattnummer steht daneben',
  plaene.length === 2 && plaene[0]?.titel === planTitel && plaene.every((plan, i) =>
    plan.passt && plan.svg && plan.nummer === 'Blatt ' + (i + 1)));
const pdfBytes = await druckSeite.pdf({ preferCSSPageSize: true });
const langerProjektTitel = 'Übungsplan' + 'Langtitel'.repeat(20);
await druckSeite.setContent(await druckDokument(undefined, langerProjektTitel));
const projektKopf = await druckSeite.locator('h1').evaluate(kopf => ({
  titel: kopf.textContent, textBreite: kopf.scrollWidth, verfuegbar: kopf.clientWidth
}));
pr('Langer Projektname bleibt auf A4 vollständig im Druckbereich',
  projektKopf.titel === langerProjektTitel && projektKopf.textBreite <= projektKopf.verfuegbar,
  projektKopf.textBreite + ' px Textbreite bei ' + projektKopf.verfuegbar + ' px Druckbreite');
await druckSeite.close();
pr('Der Druck ergibt ein echtes PDF', pdfBytes.subarray(0, 5).toString() === '%PDF-',
  pdfBytes.subarray(0, 8).toString());
pr('… mit mehr als einer Seite (sonst prüft §2 nichts)',
  (pdfBytes.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length >= 2,
  String((pdfBytes.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length));

await p.evaluate(async () => {
  const s = Store.addPage(null, { text: 'Kontrolle' });
  App.oeffne(s.id);
});
await p.waitForFunction(() => !!document.getElementById('scroll'));
await p.evaluate((hex: string) => {
  const bytes = Uint8Array.from((hex.match(/../g) || []).map(h => parseInt(h, 16)));
  const dt = new DataTransfer();
  dt.items.add(new File([bytes], 'ausdruck.pdf', { type: 'application/pdf' }));
  document.getElementById('scroll')!.dispatchEvent(
    new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
}, pdfBytes.toString('hex'));
await p.waitForSelector('.overlay [data-w="untereinander"]', { timeout: 20000 });
await p.click('.overlay [data-w="untereinander"]');
await p.waitForFunction(() => (Object.values(Store.cache.blocks || {}) as any[])
  .some(b => b.type === 'pdfseite' && b.alive && String(b.suchtext).includes('Steuerung Beta')),
  null, { timeout: 90000 });

const seiten = await p.evaluate(() =>
  (Object.values(Store.cache.blocks) as any[])
    .filter(b => b.type === 'pdfseite' && b.alive)
    .sort((a, b2) => a.nr - b2.nr)
    .map(b => String(b.suchtext || '')));

pr('Seite 1 trägt ihre Nummer im Fuss: „Seite 1 von N"',
  /Seite 1 von \d+/.test(seiten[0] || ''), (seiten[0] || '').slice(0, 120));
pr('Seite 2 auch: „Seite 2 von N"',
  /Seite 2 von \d+/.test(seiten[1] || ''), (seiten[1] || '').slice(0, 120));
pr('Seite 2 trägt den Titel als Kopfzeile',
  /Bericht "Q3" \\ Schluss/.test(seiten[1] || ''), (seiten[1] || '').slice(0, 160));
pr('Seite 1 trägt den Titel als H1 (nicht doppelt gemogelt: §1 hat den Kopf dort abgeschaltet)',
  /Bericht "Q3" \\ Schluss/.test(seiten[0] || ''), (seiten[0] || '').slice(0, 160));

pr('PDF enthält die Vektorzeichnung und beide Blattnummern',
  seiten.some(text => text.includes('ZeichnungAlpha') && text.includes('Blatt 1')) &&
  seiten.some(text => text.includes('Steuerung Beta') && text.includes('Blatt 2')),
  seiten.map(text => text.slice(-300)).join(' | '));
console.log('\n3 · Papierformate und Zeichnung am Blattrand');
const formate = [
  ['a4-quer', 297, 210], ['a3-hoch', 297, 420], ['a3-quer', 420, 297]
] as const;
const formatSeite = await b.newPage();
await formatSeite.emulateMedia({ media: 'print' });
for (const [format, breite, hoehe] of formate) {
  await formatSeite.setViewportSize({ width: Math.floor((breite - 36) * 96 / 25.4), height: 1500 });
  await formatSeite.setContent(await druckDokument(format));
  const passt = await formatSeite.locator('.plan-druck').evaluateAll((figuren, hoehe) =>
    figuren.length === 2 && figuren.every((figur, index) => {
      const svg = figur.querySelector<SVGSVGElement>('svg.sp-flaeche')!;
      const box = svg.getBoundingClientRect();
      const beschriftung = [...svg.querySelectorAll('text')].find(el => el.textContent === 'ZeichnungAlpha');
      const textBox = beschriftung?.getBoundingClientRect();
      return figur.getBoundingClientRect().height <= (hoehe - 42) * 96 / 25.4 &&
        (index !== 0 || !!textBox && textBox.x >= box.x && textBox.y >= box.y &&
          textBox.right <= box.right && textBox.bottom <= box.bottom);
    }), hoehe);
  pr(format + ': Plankopf, Zeichnung und Randbeschriftung passen in den Druckbereich', passt);
  const pdf = await formatSeite.pdf({ preferCSSPageSize: true });
  const boxes = [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
  pr(format + ': PDF hat die gewählte Blattgrösse und Ausrichtung', boxes.length > 0 &&
    boxes.every(box => Math.abs(Number(box[1]) - breite * 72 / 25.4) < 2 &&
      Math.abs(Number(box[2]) - hoehe * 72 / 25.4) < 2));
}
await formatSeite.close();

console.log('\n4 · Tastatur bei 390 px');
await p.setViewportSize({ width: 390, height: 740 });
await p.evaluate(() => {
  const seite = Store.addPage(null, { text: 'Tastaturprobe' });
  Store.addBlock(seite.id, 'schaltplan', { text: 'Planprobe', plan: { breite: 800, hoehe: 600 } });
  App.oeffne(seite.id);
  return seite.id as string;
});
const seitenAktionen = p.locator('#btn-page-menu');
await seitenAktionen.waitFor({ state: 'visible', timeout: 5000 });
const teilenMenue = p.getByRole('menu', { name: 'Diese Seite weitergeben' });
const formatAktion = teilenMenue.locator('[data-a="pdf-format"]');
const oeffneTeilen = async () => {
  await seitenAktionen.press('Enter');
  // Das Menü setzt den Suchfeldfokus nach seinem Öffnen zeitversetzt.
  await p.waitForFunction(() => document.activeElement?.matches('.menu .menu-suche input'));
  await p.keyboard.type('Teilen');
  await p.keyboard.press('Enter');
  await teilenMenue.waitFor();
};
const oeffneFormat = async () => {
  for (let i = 0; i < 8 && !(await formatAktion.evaluate(el => el === document.activeElement)); i++)
    await p.keyboard.press('ArrowDown');
  if (!(await formatAktion.evaluate(el => el === document.activeElement)))
    throw new Error('Papierformat-Wahl war per Pfeiltaste nicht erreichbar.');
  await p.keyboard.press('Enter');
};
await oeffneTeilen();
const fokusStand = () => p.evaluate(() => {
  const anker = document.getElementById('btn-page-menu')!;
  return JSON.stringify({ aktiv: document.activeElement?.outerHTML.slice(0, 140),
    sichtbar: !!anker.getClientRects().length, inert: !!anker.closest('[inert]') });
});
const menueFokus = await teilenMenue.evaluate(m => m.contains(document.activeElement));
pr('Das Teilen-Menü übernimmt den Tastaturfokus', menueFokus);
await oeffneFormat();
const formatDialog = p.locator('.overlay').getByRole('dialog', { name: 'Papierformat zum Drucken' });
await formatDialog.waitFor({ timeout: 5000 });
const namen = ['A4 Hochformat', 'A4 Querformat', 'A3 Hochformat', 'A3 Querformat'];
pr('Vier eindeutige Formatnamen', (await Promise.all(namen.map(name =>
  formatDialog.getByRole('button', { name, exact: true }).count()))).every(anzahl => anzahl === 1));
await p.keyboard.press('Tab');
pr('Im Formatdialog ist der Tastaturfokus sichtbar', await formatDialog.evaluate(dialog => {
  const aktiv = document.activeElement;
  if (!aktiv || !dialog.contains(aktiv) || !aktiv.matches(':focus-visible')) return false;
  const stil = getComputedStyle(aktiv);
  return (stil.outlineStyle !== 'none' && parseFloat(stil.outlineWidth) > 0) || stil.boxShadow !== 'none';
}));
await p.keyboard.press('Escape');
await formatDialog.waitFor({ state: 'hidden', timeout: 5000 });
pr('Escape gibt den Fokus an die Seitenaktionen zurück',
  await p.evaluate(() => document.activeElement?.id === 'btn-page-menu'), await fokusStand());
// Der Fokus kehrt sofort zurück. Für den zweiten Durchlauf das Ausblenden abwarten.
await p.locator('[data-insel-traeger="geht"]').waitFor({ state: 'detached' });

await oeffneTeilen();
await oeffneFormat();
await formatDialog.waitFor({ timeout: 5000 });
const a3Quer = formatDialog.getByRole('button', { name: 'A3 Querformat', exact: true });
for (let i = 0; i < 6 && !(await a3Quer.evaluate(el => el === document.activeElement)); i++)
  await p.keyboard.press('Tab');
pr('A3 Querformat ist per Tab erreichbar', await a3Quer.evaluate(el => el === document.activeElement));
await p.keyboard.press('Enter');
await formatDialog.waitFor({ state: 'hidden', timeout: 5000 });
await p.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f =>
  f.contentDocument?.body?.textContent?.includes('Tastaturprobe') &&
  f.contentDocument?.querySelector('style')?.textContent?.includes('@page{size:A3 landscape')));
await p.waitForFunction(() => ![...document.querySelectorAll('iframe')].some(f =>
  f.contentDocument?.body?.textContent?.includes('Tastaturprobe')));
pr('Enter wählt A3 quer und der Druckweg gibt den Fokus zurück',
  await p.evaluate(() => document.activeElement?.id === 'btn-page-menu'), await fokusStand());

console.log('\n5 · PDF-Lesbarkeit in beiden App-Themen');
await p.setViewportSize({ width: 1400, height: 950 });
const kontrastSeite = await b.newPage({ viewport: { width: 980, height: 900 } });
let hellerDruck = '';
for (const thema of ['light', 'dark'] as const) {
  await p.emulateMedia({ colorScheme: thema });
  await p.evaluate(thema => { document.documentElement.dataset.theme = thema; }, thema);
  const dokument = await druckDokument('a4-quer');
  if (thema === 'light') hellerDruck = dokument;
  else pr('Dunkles App-Thema erzeugt dasselbe Druckdokument wie das helle', dokument === hellerDruck);
  await kontrastSeite.emulateMedia({ media: 'print', colorScheme: thema });
  await kontrastSeite.setContent(dokument);
  const pruefung = await kontrastSeite.locator('.plan-druck').evaluateAll(blaetter => {
    const kopf = blaetter[0]?.querySelector('strong');
    const text = blaetter[0]?.querySelector('svg text');
    const linie = blaetter[0]?.querySelector('svg .sp-leitung');
    const dunkel = (farbe: string) => /^(rgb\(17, 17, 17\)|rgb\(0, 0, 0\))$/.test(farbe);
    return {
      lesbar: !!kopf && !!text && !!linie && dunkel(getComputedStyle(kopf).color) &&
        dunkel(getComputedStyle(text).fill) && dunkel(getComputedStyle(linie).stroke) &&
        getComputedStyle(document.body).colorScheme !== 'dark',
      reihenfolge: blaetter.map(blatt => blatt.querySelector('figcaption span')?.textContent).join(', '),
      text: text?.textContent
    };
  });
  const pdf = await kontrastSeite.pdf({ preferCSSPageSize: true });
  pr(thema + ': lesbare Linie und Beschriftung, Reihenfolge Blatt 1 vor Blatt 2, PDF erzeugt',
    pruefung.lesbar && pruefung.text === 'ZeichnungAlpha' &&
    pruefung.reihenfolge === 'Blatt 1, Blatt 2' && pdf.subarray(0, 5).toString() === '%PDF-',
    JSON.stringify(pruefung));
}
await kontrastSeite.close();

pr('Keine Fehler auf der Seite', fehler.length === 0, fehler.join(' | '));
await b.close(); server.close();
console.log(`\n${ok} bestanden, ${weg} durchgefallen`);
process.exit(weg ? 1 : 0);
