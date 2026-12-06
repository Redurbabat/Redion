import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Etappe 5, Punkte 6 und 7: Bauteilsuche mit Schweizer Begriffen, Vorschau-Karte,
// Tastatur (Pfeile, R, Strg+Z) und Führungslinien beim Ziehen mit der Maus.
const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-bibliothek.test/';
const executablePath = process.env.REDION_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  for (const breite of [1366, 390]) {
    const mobil = breite < 600;
    const context = await browser.newContext({
      viewport: { width: breite, height: mobil ? 844 : 960 }, isMobile: mobil, hasTouch: mobil,
      reducedMotion: 'reduce', serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const request = route.request();
      return request.url() === ursprung && request.isNavigationRequest()
        ? route.fulfill({ contentType: 'text/html', body: datei })
        : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);

    const labor = page.locator('.ta-labor');
    const klick = (name: string) => werkstattKlick(labor, name, mobil);
    const plan = labor.locator('.ta-plan');
    const palette = labor.getByRole('complementary', { name: 'Bauteilpalette' });
    const suche = palette.getByRole('searchbox', { name: 'Bauteile suchen' });
    const treffer = (name: string) => palette.getByRole('button', { name, exact: true });
    const teile = () => plan.locator('g.ta-symbol[data-teil]');
    const teil = (id: string) => plan.locator(`g.ta-symbol[data-teil="${id}"]`);
    const meldung = labor.locator('.ta-meldung');
    const schritt = async (warten: () => Promise<boolean>) => {
      for (let i = 0; i < 60; i++) {
        if (await warten()) return;
        await page.waitForTimeout(50);
      }
      throw new Error('Die Anzeige hat sich nicht bewegt.');
    };
    type Lage = { x: number; y: number; dreh: number };
    const lage = async (id: string): Promise<Lage> => {
      const t = await teil(id).getAttribute('transform') ?? '';
      const m = t.match(/translate\((-?[\d.]+) (-?[\d.]+)\) rotate\((-?[\d.]+)\)/);
      assert.ok(m, 'Die Lage des Bauteils ist lesbar: ' + t);
      return { x: Number(m[1]), y: Number(m[2]), dreh: Number(m[3]) };
    };

    await klick('Leeres Projekt');
    await klick('Bauteilpalette');

    // Punkt 6: Schweizer Begriffe und Synonyme, Gross/Klein und Umlaute egal.
    for (const [frage, name] of [
      ['Schütz', 'Schützspule'], ['SCHUETZ', 'Schützspule'], ['Minuterie', 'Treppenhausautomat'],
      ['Wechselschalter', 'Wechselschalter'], ['Schema 3', 'Wechselschalter'], ['RCD', 'FI/RCD'], ['LS', 'Leitungsschutzschalter']
    ] as const) {
      await suche.fill(frage);
      await treffer(name).waitFor();
    }
    await suche.fill('Minuterie');
    assert.equal(await treffer('Schützspule').count(), 0, 'Minuterie findet keine Schützspule');

    // Vorschau: Schaltzeichen als SVG, Kennbuchstabe und Klemmen; ↓ wandert, Enter fügt ein.
    await suche.press('ArrowDown');
    const vorschau = palette.getByRole('region', { name: 'Vorschau Treppenhausautomat' });
    await vorschau.waitFor();
    assert.equal(await vorschau.locator('svg.ta-vorschau-zeichen').count(), 1, 'Die Vorschau zeigt das Schaltzeichen als SVG');
    assert.match(await vorschau.innerText(), /Kennbuchstabe\s+K/);
    assert.match(await vorschau.innerText(), /A1, A2/, 'Die Vorschau nennt die Klemmen');
    const liste = await palette.locator('.ta-katalog-liste').boundingBox();
    const kasten = await vorschau.boundingBox();
    assert.ok(liste && kasten && kasten.y >= liste.y + liste.height - 1, 'Die Vorschau liegt unter der Liste und überdeckt nichts');

    const vorher = await teile().count();
    await page.keyboard.press('Enter');
    await page.waitForFunction(n => document.querySelectorAll('.ta-plan g.ta-symbol[data-teil]').length > n, vorher);
    const erster = await teile().last().getAttribute('data-teil');
    assert.ok(erster, 'Das eingefügte Bauteil hat eine Kennung');
    assert.equal(await suche.inputValue(), 'Minuterie', 'Die Suche bleibt nach dem Einfügen stehen');

    // Zweites Bauteil: Lampe, landet auf dem nächsten freien Platz.
    await suche.fill('Lampe');
    await suche.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForFunction(n => document.querySelectorAll('.ta-plan g.ta-symbol[data-teil]').length > n, vorher + 1);
    const lampe = await teile().last().getAttribute('data-teil');
    assert.ok(lampe && lampe !== erster);

    // Escape leert die Suche.
    await suche.fill('xyz');
    await suche.press('Escape');
    assert.equal(await suche.inputValue(), '', 'Escape leert die Suche');
    assert.ok(await palette.locator('.ta-katalog-liste button[data-aktion="palette-teil"]').count() > 3, 'Nach dem Leeren stehen wieder alle Bauteile da');

    // Punkt 7: Tastatur. Das neue Bauteil bekommt den Fokus, die Pfeile verschieben es.
    await suche.fill('Minuterie');
    await suche.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForFunction(n => document.querySelectorAll('.ta-plan g.ta-symbol[data-teil]').length > n, vorher + 2);
    const neu = await teile().last().getAttribute('data-teil');
    assert.ok(neu);
    await teil(neu).focus();
    const start = await lage(neu);

    await page.keyboard.press('ArrowRight');
    await schritt(async () => (await lage(neu)).x === start.x + 20);
    assert.equal((await lage(neu)).y, start.y, 'Pfeil rechts verschiebt nur waagrecht');
    assert.match(await meldung.innerText(), /nach rechts verschoben/, 'Die Ansage nennt die Richtung');
    assert.equal(await teil(neu).evaluate(el => el === document.activeElement), true, 'Der Fokus bleibt am Bauteil');

    await page.keyboard.press('Shift+ArrowDown');
    await schritt(async () => (await lage(neu)).y === start.y + 100);
    assert.match(await meldung.innerText(), /nach unten verschoben/);

    // R dreht um 90 Grad, ein Schritt zurück mit Strg+Z.
    await page.keyboard.press('r');
    await schritt(async () => (await lage(neu)).dreh === 90);
    await teil(neu).focus();
    await page.keyboard.press('Control+z');
    await schritt(async () => (await lage(neu)).dreh === 0);
    await teil(neu).focus();
    await page.keyboard.press('Control+z');
    await schritt(async () => (await lage(neu)).y === start.y);
    await teil(neu).focus();
    await page.keyboard.press('Control+z');
    await schritt(async () => (await lage(neu)).x === start.x);

    // Punkt 7: Führungslinien beim Ziehen mit der Maus, nach dem Loslassen weg.
    const linien = () => plan.locator('.ta-fuehrungslinie').count();
    const ziel = await lage(erster), zieh = await lage(lampe);
    const scale = await plan.evaluate(svg => (svg as SVGSVGElement).getScreenCTM()!.a);
    await teil(lampe).evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
    const sicht = await teil(lampe).boundingBox();
    assert.ok(sicht, 'Das Bauteil ist sichtbar');
    const sx = sicht.x + sicht.width / 2, sy = sicht.y + sicht.height / 2;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + (ziel.x - zieh.x) * scale * 0.5, sy, { steps: 5 });
    await page.mouse.move(sx + (ziel.x - zieh.x) * scale, sy, { steps: 8 });
    await schritt(async () => (await linien()) > 0);
    assert.ok(await linien() > 0, 'Beim Ziehen neben einem Bauteil erscheint eine Führungslinie');
    await page.mouse.up();
    await schritt(async () => (await linien()) === 0);
    assert.equal(await linien(), 0, 'Nach dem Loslassen ist die Führungslinie weg');
    assert.equal((await lage(lampe)).x, ziel.x, 'Das Bauteil ist auf die Fluchtlinie eingerastet');

    assert.deepEqual(fehler, [], 'Keine Seitenfehler bei ' + breite + ' px');
    await context.close();
    console.log((mobil ? 'Handy 390 px' : 'Desktop 1366 px') + ': Suche mit Synonymen, Vorschau unter der Liste, ↓/Enter/Escape, Pfeile, Umschalt-Pfeile, R, Strg+Z und Führungslinien beim Ziehen geprüft.');
  }
} finally {
  await browser.close();
}
