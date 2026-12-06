import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Etappe 6, Punkte 16 und 18: Die Auswahl wandert mit dem Ansichtswechsel (markiert, ins Bild geholt,
// in der Statuszeile ein Hinweis, wo sie fehlt), und die Klemmenbezeichnungen der Geräteansicht bleiben lesbar.
// Geprüft wird bei 1366 px und 390 px, mit echten Klicks in der echten Einzeldatei.
const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

// Sichtbar im Bildausschnitt: Mitte des Elements liegt innerhalb des Bildbereichs.
async function imBildAusschnitt(ziel: import('playwright').Locator): Promise<boolean> {
  return ziel.evaluate(el => {
    const r = el.closest('.ta-bild')!.getBoundingClientRect();
    const e = el.getBoundingClientRect();
    const mitteX = e.left + e.width / 2, mitteY = e.top + e.height / 2;
    return mitteX >= r.left && mitteX <= r.right && mitteY >= r.top && mitteY <= r.bottom;
  });
}

try {
  for (const mobil of [false, true]) {
    const kennung = mobil ? 'handy' : 'desktop';
    const url = `https://elektro-ansichten-auswahl-${kennung}.test/`;
    const context = await browser.newContext({
      viewport: mobil ? { width: 390, height: 950 } : { width: 1366, height: 900 },
      deviceScaleFactor: 1, isMobile: mobil, hasTouch: mobil, serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const request = route.request();
      return request.isNavigationRequest() && request.url() === url
        ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));

    await page.goto(url + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);
    const labor = page.locator('.ta-labor');
    const plan = labor.locator('.ta-plan');
    const bild = labor.locator('.ta-bild');
    const meldung = labor.locator('.ta-meldung');
    const klick = (name: string) => werkstattKlick(labor, name, mobil);

    // Beispiel mit Minuterie: K1 ist das Zeitrelais, Q1 das Schütz, M1 der Motor.
    await klick('Beispiel öffnen');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Schaltung').selectOption('motorMinuterie');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await labor.getByRole('heading', { name: 'Motor mit Minuterie und Betriebsanzeige' }).waitFor();

    // Punkt 16: K1 im Schema wählen, dann in die Geräteansicht wechseln.
    await klick('Stromlaufschema');
    await plan.locator('[data-aktion="teil"][data-id="K1"]').first().click();
    assert.ok(await plan.locator('.markiert[data-id="K1"]').count() >= 1, 'K1 ist im Schema gewählt');

    await klick('Geräteansicht');
    const geraetK1 = plan.locator('.ta-gehaeuse[data-id="K1"]');
    await geraetK1.waitFor();
    assert.equal(await geraetK1.evaluate(el => el.classList.contains('markiert')), true, 'K1 bleibt in der Geräteansicht markiert');
    assert.equal(await imBildAusschnitt(geraetK1), true, 'K1 liegt in der Geräteansicht im sichtbaren Bild');
    assert.doesNotMatch(await meldung.innerText(), /nicht dargestellt/, 'K1 ist in der Geräteansicht zu sehen, also kein Hinweis');

    // Zurück zum Schema: K1 bleibt gewählt und im Bild.
    await klick('Stromlaufschema');
    const schemaK1 = plan.locator('.ta-symbol[data-id="K1"]').first();
    await schemaK1.waitFor();
    assert.equal(await schemaK1.evaluate(el => el.classList.contains('markiert')), true, 'K1 bleibt im Schema gewählt');
    assert.equal(await imBildAusschnitt(schemaK1), true, 'K1 liegt im Schema im sichtbaren Bild');

    // Im Grundriss steht K1 als Ort, also bleibt die Auswahl dort markiert.
    await klick('Grundriss');
    assert.equal(await plan.locator('.ta-ort.markiert[data-id="K1"]').count(), 1, 'K1 ist im Grundriss markiert');

    // Adern: eine gewählte Ader, die der Grundriss nicht zeigt, meldet das in der Statuszeile.
    await klick('Stromlaufschema');
    const ader = plan.locator('.ta-ader[data-aktion="ader"]').first();
    const aderId = await ader.getAttribute('data-id');
    assert.ok(aderId, 'eine Ader ist im Schema anklickbar');
    // Die Ader selbst ist eine Gruppe ohne Fläche; geklickt wird ihr Trefferpfad.
    await ader.locator('.ta-adertreffer').first().click({ force: true });
    await klick('Grundriss');
    assert.match(await meldung.innerText(), /nicht dargestellt/, 'Ohne Ader oder Gerät im Grundriss kommt ein Hinweis');
    await klick('Stromlaufschema');
    assert.equal(await plan.locator(`.ta-ader.markiert[data-id="${aderId}"]`).count(), 1, 'Die gewählte Ader bleibt für die Rückkehr gespeichert');

    // Punkt 18: das Schütz Q1 als Hutschienengerät mit lesbaren Klemmen A1 und A2.
    await klick('Geräteansicht');
    if (mobil) await klick('Plan einpassen');
    await klick('Anschlussseite');
    const schuetz = plan.locator('.ta-schuetz[data-id="Q1"]');
    await schuetz.waitFor();
    const beschriftung = async (text: string) => plan.locator('g.ta-pin text').filter({ hasText: new RegExp(`^${text}$`) }).first()
      .evaluate(el => {
        const box = el.getBoundingClientRect();
        return { hoehe: box.height, deckkraft: getComputedStyle(el).opacity };
      });
    // Zoom 200 %: die Klemmenbezeichnungen bleiben lesbar (mindestens 9 px, deckend).
    await klick('Zoom vergrössern');
    await klick('Zoom vergrössern');
    for (const nr of ['A1', 'A2']) {
      const { hoehe, deckkraft } = await beschriftung(nr);
      assert.ok(hoehe >= 9, `Klemme ${nr} bei Zoom 200 % mindestens 9 px hoch (gemessen ${hoehe.toFixed(1)} px)`);
      assert.equal(deckkraft, '1', `Klemme ${nr} bei Zoom 200 % sichtbar, nicht ausgeblendet`);
    }
    // Ausgangszustand am Rechner: auch dort mindestens 9 px. Am Telefon blendet der eingepasste Plan
    // die Klemmenschrift bewusst aus, weil die Teilung unter etwa 14 px fiele (klemmen-aus).
    await klick('Zoom verkleinern');
    await klick('Zoom verkleinern');
    if (!mobil) {
      for (const nr of ['A1', 'A2']) {
        const { hoehe, deckkraft } = await beschriftung(nr);
        assert.ok(hoehe >= 9, `Klemme ${nr} bei 100 % mindestens 9 px hoch (gemessen ${hoehe.toFixed(1)} px)`);
        assert.equal(deckkraft, '1', `Klemme ${nr} bei 100 % sichtbar`);
      }
    }

    // Zurück zur Gerätefront: die Schützbewegung (Anker) gibt es weiter.
    await klick('Gerätefront');
    assert.equal(await plan.locator('.ta-gehaeuse[aria-label^="Q1 ·"] .ta-anker').count(), 1, 'ta-anker bleibt erhalten');

    assert.deepEqual(fehler, []);
    console.log(mobil ? 'Handy 390 px: Auswahl über Ansichten, Hinweis ohne Gerät und Klemmenschrift geprüft.'
      : 'Desktop 1366 px: Auswahl über Ansichten, Hinweis ohne Gerät und Klemmenschrift geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
