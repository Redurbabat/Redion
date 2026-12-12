import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, type Locator } from 'playwright';

type Punkt = { x: number; y: number };
type Teil = Punkt & { id: string; zeichen: string; bmk: string; drehung: number;
  gespiegelt: boolean; nummern: Record<string, string>; gruppe: string; ebene: string;
  werte: Record<string, number> };
type Plan = { teile: Teil[]; leitungen: Array<{ id: string; ebene: string; punkte: Punkt[];
  vonTeil: string; vonNr: string; nachTeil: string; nachNr: string }>; texte: unknown[] };
type Messwert = { richtung: 'vor' | 'rueck' | 'wechselnd' | 'keine'; vonKlemme: string; nachKlemme: string };
declare const Schaltplan: { neuerPlan(art: string): Plan; anschlussOrt(t: Teil, nr: string): Punkt | null };
declare const Stromfluss: { rechne(p: Plan, stellungen: Record<string, number>): {
  ok: boolean; konvergiert?: boolean; werte: Record<string, Messwert> } };
declare const Store: {
  addPage(parent: null, data: { text: string }): { id: string };
  addBlock(id: string, art: string, data: { text: string; plan: Plan }): unknown;
  flush(): Promise<void>;
};
declare const App: { zeichneBaum(): void; oeffne(id: string): void };
declare const Einstellungen: { S(name: string, wert: string): void };

// Echte CAD-Fläche und echter Solver, ausschliesslich synthetische Pläne.
// Vier Kontexte decken Handy/Desktop, hell/dunkel und beide Ruheoptionen ab.
const kontexte = [
  { mobil: false, hell: false, ruhe: 'normal' },
  { mobil: false, hell: true, ruhe: 'system' },
  { mobil: true, hell: false, ruhe: 'app' },
  { mobil: true, hell: true, ruhe: 'normal' }
] as const;
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const bilder = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const { mobil, hell, ruhe } of kontexte) {
    const kennung = `${mobil ? 'Handy' : 'Desktop'}-${hell ? 'Hell' : 'Dunkel'}`;
    const url = `https://elektro-stromrichtung-${kennung.toLowerCase()}.test/`;
    const context = await browser.newContext({
      viewport: { width: mobil ? 390 : 1300, height: mobil ? 844 : 860 },
      isMobile: mobil, hasTouch: mobil, deviceScaleFactor: mobil ? 2 : 1,
      serviceWorkers: 'block', reducedMotion: ruhe === 'system' ? 'reduce' : 'no-preference'
    });
    await context.route('**/*', route => route.request().isNavigationRequest() && route.request().url() === url
      ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(url + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    if (hell) await page.keyboard.press('Control+Shift+L');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), hell ? 'light' : 'dark');
    if (ruhe === 'app') await page.evaluate(() => Einstellungen.S('bewegung', 'ruhig'));
    if (ruhe === 'app') assert.equal(await page.evaluate(() => document.body.dataset.bewegung), 'ruhig');

    const editor = page.locator('.sp-wrap');
    const svg = editor.locator('svg.sp-flaeche');
    const legende = editor.getByRole('region', { name: 'Stromrichtung', exact: true });
    const bildFertig = async () => {
      await page.locator('#toast.show').waitFor({ state: 'hidden' });
      await editor.locator('.sp-gleitet').waitFor({ state: 'hidden' });
      await page.evaluate(() => new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    };
    const bild = async (art: string) => {
      if (!bilder) return;
      await bildFertig();
      await page.screenshot({ path: join(bilder, `Stromrichtung-${art}-${kennung}.png`), animations: 'disabled' });
    };
    const oeffne = async (art: 'dc' | 'ac' | 'ungueltig' | 'unstet', umgepolt = false, eng = false) => {
      const schliessen = editor.getByRole('button', { name: 'Vollbild beenden', exact: true });
      if (await schliessen.isVisible()) await schliessen.click();
      const erwartet = await page.evaluate(async ({ art, umgepolt, eng }) => {
        const plan = Schaltplan.neuerPlan('stromlauf-aufgeloest');
        plan.teile = []; plan.leitungen = []; plan.texte = [];
        const teil = (id: string, zeichen: string, bmk: string, x: number, y: number, werte: Record<string, number>): Teil => {
          const t: Teil = { id, zeichen, bmk, x, y, werte, drehung: 0, gespiegelt: false,
            nummern: {}, gruppe: '', ebene: 'plan' };
          plan.teile.push(t); return t;
        };
        const draht = (a: Teil, an: string, b: Teil, bn: string, ueberY?: number) => {
          const von = Schaltplan.anschlussOrt(a, an), nach = Schaltplan.anschlussOrt(b, bn);
          if (!von || !nach) throw new Error(`Fixture ohne Anschluss ${a.id}:${an} / ${b.id}:${bn}`);
          const punkte = ueberY === undefined ? (von.x === nach.x || von.y === nach.y
            ? [von, nach] : [von, { x: von.x, y: nach.y }, nach])
            : [von, { x: von.x, y: ueberY }, { x: nach.x, y: ueberY }, nach];
          plan.leitungen.push({ id: 'l' + (plan.leitungen.length + 1), ebene: 'plan', punkte,
            vonTeil: a.id, vonNr: an, nachTeil: b.id, nachNr: bn });
        };
        const ac = art === 'ac';
        const quelle = teil('quelle', ac ? 'wechselspannung' : 'gleichspannung', 'G1', eng ? 80 : 60, 180, { U: umgepolt ? -24 : 24 });
        const schalter = teil('schalter', art === 'unstet' ? 'schuetz-oeffner' : 'ch-schema0',
          art === 'unstet' ? 'K1' : 'S1', 300, 100, {});
        const last = teil('last', art === 'unstet' ? 'spule' : 'lampe', art === 'unstet' ? 'K1' : 'E1',
          eng ? 160 : art === 'unstet' ? 300 : 290, eng ? 180 : 240, { R: 100, Un: 24 });
        const plus = ac ? 'L' : '+', minus = ac ? 'N' : '−';
        draht(quelle, plus, schalter, art === 'unstet' ? '21' : '3', 60);
        draht(schalter, art === 'unstet' ? '22' : '4', last, art === 'unstet' ? 'A1' : 'X1');
        draht(last, art === 'unstet' ? 'A2' : 'X2', quelle, minus, 360);
        if (art === 'ungueltig') {
          const zweite = teil('zweite', 'gleichspannung', 'G2', 170, 180, { U: 12 });
          draht(quelle, '+', zweite, '+', 40); draht(quelle, '−', zweite, '−', 380);
        }
        const e = Stromfluss.rechne(plan, { schalter: 1 });
        const seite = Store.addPage(null, { text: `Stromrichtung · ${art.toUpperCase()}${umgepolt ? ' · umgepolt' : ''}` });
        Store.addBlock(seite.id, 'schaltplan', { text: '', plan });
        await Store.flush();
        App.zeichneBaum(); App.oeffne(seite.id);
        return { ok: e.ok, konvergiert: e.konvergiert, quelle: e.werte.quelle, last: e.werte.last };
      }, { art, umgepolt, eng });
      await svg.locator('.sp-teil[data-id="quelle"]').waitFor();
      await editor.getByRole('button', { name: 'Vollbild', exact: true }).click();
      await editor.locator('.sp-start').click();
      return erwartet;
    };
    const schalten = async () => {
      const ziel = svg.locator('.sp-teil[data-id="schalter"]');
      if (mobil) await ziel.tap(); else await ziel.click();
    };
    const ohnePfeil = async (art: 'aus' | 'ungueltig', text: string) => {
      await legende.filter({ hasText: text }).waitFor();
      assert.equal(await legende.getAttribute('data-stromart'), art, kennung);
      assert.ok((await legende.innerText()).includes(text), kennung);
      assert.equal(await svg.locator('.sp-richtung').count(), 0, `${kennung}: kein behaupteter Richtungspfeil`);
    };
    const marker = (id: string) => svg.locator(`.sp-teil[data-id="${id}"] .sp-richtung`);
    const groesse = async (pfeil: Locator) => pfeil.evaluate(el => {
      const p = el.querySelector('.sp-richtung-pfeil')!;
      const text = el.querySelector<SVGGraphicsElement>('.sp-richtung-text')!;
      const r = p.getBoundingClientRect(), m = text.getScreenCTM()!;
      const g = (el as SVGGraphicsElement).getScreenCTM()!;
      const t = el.closest<SVGGraphicsElement>('.sp-teil')!.getScreenCTM()!;
      return { pfeil: Math.max(r.width, r.height), schrift: parseFloat(getComputedStyle(text).fontSize) * Math.hypot(m.a, m.b),
        x: g.e - t.e, y: g.f - t.f };
    });
    const lesbar = async () => {
      await bildFertig();
      for (const id of ['quelle', 'last']) {
        const m = await groesse(marker(id));
        assert.ok(m.pfeil >= 27, `${kennung} ${id}: Pfeil nur ${m.pfeil.toFixed(1)} px`);
        assert.ok(m.schrift >= 10.5, `${kennung} ${id}: Schrift nur ${m.schrift.toFixed(1)} px`);
        assert.equal(await marker(id).locator('.sp-richtung-grund').isVisible(), true);
      }
      // isVisible allein akzeptiert auch teilweise abgeschnittene SVG-Marken.
      const abgeschnitten = await svg.locator('.sp-richtung-grund').evaluateAll(grund => grund.flatMap(el => {
        const r = el.getBoundingClientRect();
        const s = el.closest('svg.sp-flaeche')!.getBoundingClientRect();
        const b = el.closest('.sp-buehne')!.getBoundingClientRect();
        const links = Math.max(0, s.left, b.left), rechts = Math.min(innerWidth, s.right, b.right);
        const oben = Math.max(0, s.top, b.top), unten = Math.min(innerHeight, s.bottom, b.bottom);
        return r.left >= links - 1 && r.right <= rechts + 1 && r.top >= oben - 1 && r.bottom <= unten + 1
          ? [] : [{ teil: el.closest('.sp-teil')?.getAttribute('data-id'),
            marke: { x: r.x, y: r.y, breite: r.width, hoehe: r.height }, clip: { links, rechts, oben, unten } }];
      }));
      assert.deepEqual(abgeschnitten, [], `${kennung}: Richtungsmarke am Bühnenrand abgeschnitten`);
    };
    const richtungPruefen = async (art: 'dc' | 'ac', erwartet: { quelle: Messwert | undefined; last: Messwert | undefined }) => {
      await marker('last').waitFor();
      assert.equal(await legende.getAttribute('data-stromart'), art);
      assert.ok((await legende.innerText()).includes(art === 'dc'
        ? 'Gleichstrom · technische Stromrichtung' : 'Wechselstrom · Richtung wechselt'));
      for (const id of ['quelle', 'last'] as const) {
        const wert = erwartet[id];
        assert.ok(wert, 'Fixture liefert einen echten Solver-Messwert');
        assert.equal(await marker(id).getAttribute('data-stromart'), art);
        assert.equal(await marker(id).getAttribute('data-richtung'), wert.richtung, `${kennung}: ${id}`);
        const text = await marker(id).locator('.sp-richtung-text').textContent() ?? '';
        const von = wert.richtung === 'rueck' ? wert.nachKlemme : wert.vonKlemme;
        const nach = wert.richtung === 'rueck' ? wert.vonKlemme : wert.nachKlemme;
        assert.ok(text.includes(von) && text.includes(nach), `${kennung}: Klemmenpaar fehlt in ${text}`);
        if (art === 'dc') assert.ok(text.indexOf(von) < text.lastIndexOf(nach), `${kennung}: Reihenfolge falsch in ${text}`);
      }
      await lesbar();
      const bewegung = await svg.locator('.sp-fluss').first().evaluate(el => {
        const animationen = el.getAnimations();
        return { laeuft: animationen.some(a => a.playState === 'running'),
          wandert: animationen.some(a => {
            const f = (a.effect as KeyframeEffect).getKeyframes();
            return ['strokeDashoffset', 'transform'].some(k => new Set(f.map(x => x[k]).filter(x => x !== undefined)).size > 1);
          }) };
      });
      assert.equal(bewegung.wandert, false, `${kennung}: Flussmarken suggerieren eine Leitungsrichtung`);
      assert.equal(bewegung.laeuft, ruhe === 'normal', `${kennung}: Ruheoption oder neutraler Puls fehlt`);
    };
    const pulsPruefen = async () => {
      const messen = () => svg.locator('.sp-fluss').first().evaluate(el => {
        const stil = getComputedStyle(el), r = el.getBoundingClientRect();
        return { deckkraft: Number(stil.opacity), versatz: stil.strokeDashoffset, x: r.x, y: r.y, breite: r.width, hoehe: r.height };
      });
      const proben: Array<Awaited<ReturnType<typeof messen>>> = [];
      for (let i = 0; i < 3; i++) {
        if (i) await page.evaluate(() => new Promise<void>(resolve => {
          const start = performance.now();
          const frame = (zeit: number) => { if (zeit - start >= 400) resolve(); else requestAnimationFrame(frame); };
          requestAnimationFrame(frame);
        }));
        proben.push(await messen());
        if (bilder) await page.screenshot({
          path: join(bilder, `Stromrichtung-Puls-${i + 1}-${kennung}.png`), animations: 'allow'
        });
      }
      const erste = proben[0]!;
      assert.ok(Math.max(...proben.map(p => p.deckkraft)) - Math.min(...proben.map(p => p.deckkraft)) > 0.05,
        'Der neutrale Puls ändert die tatsächlich gerenderte Deckkraft');
      for (const p of proben.slice(1)) {
        assert.equal(p.versatz, erste.versatz, 'Der Puls verschiebt keine Strichmarken entlang der Leitung');
        for (const k of ['x', 'y', 'breite', 'hoehe'] as const)
          assert.ok(Math.abs(p[k] - erste[k]) < 0.5, `Der Puls bewegt die Leitungsmarke nicht (${k})`);
      }
    };

    const dc = await oeffne('dc');
    assert.equal(dc.ok, true); assert.equal(dc.konvergiert, true);
    assert.notEqual(dc.quelle?.richtung, dc.last?.richtung, 'Quelle und Verbraucher haben entgegengesetzte technische Richtung');
    await ohnePfeil('aus', 'Kein Stromfluss · keine Richtungspfeile');
    await schalten();
    await richtungPruefen('dc', dc);
    await bild('DC');
    if (!mobil && !hell) await pulsPruefen();
    const position = await groesse(marker('last'));
    const dcForm = await marker('last').locator('.sp-richtung-pfeil').getAttribute('d');

    // Drei echte Zoomschritte halbieren den Massstab ungefähr (0,8³).
    for (let i = 0; i < 3; i++) await editor.getByRole('button', { name: 'Verkleinern', exact: true }).click();
    await lesbar();
    await editor.getByRole('button', { name: 'Alles zeigen', exact: true }).click();
    await lesbar();
    await schalten();
    await ohnePfeil('aus', 'Kein Stromfluss · keine Richtungspfeile');
    await bild('Aus');

    if (!mobil && !hell) {
      const umgepolt = await oeffne('dc', true);
      assert.notEqual(umgepolt.last?.richtung, dc.last?.richtung, 'Der echte Solver kehrt die DC-Richtung um');
      await schalten(); await richtungPruefen('dc', umgepolt);
      const nachher = await groesse(marker('last'));
      assert.ok(Math.abs(nachher.x - position.x) < 1 && Math.abs(nachher.y - position.y) < 1,
        'Beim Umpolen springt die Richtungsmarke auf die andere Symbolseite');
    }

    const ac = await oeffne('ac');
    assert.equal(ac.ok, true); assert.equal(ac.konvergiert, true);
    await schalten(); await richtungPruefen('ac', ac);
    assert.equal(ac.last?.richtung, 'wechselnd');
    assert.notEqual(await marker('last').locator('.sp-richtung-pfeil').getAttribute('d'), dcForm,
      'AC und DC müssen sich in der Pfeilform unterscheiden');
    await bild('AC');

    if (!mobil && !hell) {
      const unloesbar = await oeffne('ungueltig');
      assert.equal(unloesbar.ok, false, 'Parallele ideale Quellen sind tatsächlich unlösbar');
      await ohnePfeil('ungueltig', 'Stromrichtung nicht bestimmbar');
      const instabil = await oeffne('unstet');
      assert.equal(instabil.ok, true); assert.equal(instabil.konvergiert, false,
        'Der eigene Öffner schaltet seine Spule tatsächlich ab; der Solver findet keinen stabilen Zustand');
      await ohnePfeil('ungueltig', 'Stromrichtung nicht bestimmbar');

      // Konkreter Nachbarfall: Quelle und Lampe liegen dicht nebeneinander.
      // Die echte gleichspannung ist 60 px breit; keine erfundenen Symbolmasse.
      const dicht = await oeffne('dc', false, true);
      assert.equal(dicht.ok, true); assert.equal(dicht.konvergiert, true);
      await schalten(); await richtungPruefen('dc', dicht);
      const verdeckt = await svg.evaluate(el => {
        const treffer = [...el.querySelectorAll('.sp-teil > rect[fill="transparent"]')];
        return [...el.querySelectorAll('.sp-richtung-grund')].flatMap(grund => {
          const eigen = grund.closest('.sp-teil'), a = grund.getBoundingClientRect();
          return treffer.filter(hit => {
            if (hit.parentElement === eigen) return false;
            const b = hit.getBoundingClientRect();
            return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
          }).map(hit => ({ marke: eigen?.getAttribute('data-id'), verdecktesTeil: hit.parentElement?.getAttribute('data-id') }));
        });
      });
      assert.deepEqual(verdeckt, [], 'Die Richtungsmarke des dichten DC-Paars verdeckt kein Nachbarbauteil');
      await bild('DC-Eng');
    }
    assert.deepEqual(fehler, [], kennung);
    await context.close();
    console.log(`${kennung} (${ruhe}): DC/AC, Quelle/Last, stromlos, Zoom und sichtbare Stromrichtung geprüft.`);
  }
} finally {
  await browser.close();
}
