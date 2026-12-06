import { werkstattKlick, werkstattMenue, werkstattProjektwahl } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const datei = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-werkstatt.test/';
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
    await page.addInitScript(() => {
      const impulse: number[] = [];
      const abspielen = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (!this.loop) impulse.push(this.playbackRate.value);
        return abspielen.apply(this, args);
      };
      Object.assign(window, { elektroImpulse: impulse });
    });
    page.setDefaultTimeout(8500);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    await context.setOffline(true);

    const labor = page.locator('.ta-labor');
    const taste = (name: string) => labor.getByRole('button', { name, exact: true });
    const click = (name: string) => werkstattKlick(labor, name, mobil);
    const signal = (text: string) => labor.locator('.ta-signale').getByText(text, { exact: true }).waitFor();
    const aufgaben = labor.locator('[data-feld=aufgabe]');
    const arm = async (name: string) => {
      await click(name);
      assert.ok(await labor.locator('.ta-ader.aktiv').count() > 0);
    };
    const anzeige = async (id: string, name: string) => {
      await werkstattProjektwahl(labor, aufgaben, id);
      await labor.getByRole('heading', { name, exact: true }).waitFor();
    };
    const pin = (id: string) => labor.locator('.ta-inspektor button[data-aktion="pin"][data-id="' + id + '"]');
    const hoerbar = (tempo: number) => page.waitForFunction(tempo =>
      (window as Window & { elektroImpulse?: number[] }).elektroImpulse?.some(t => Math.abs(t - tempo) < .001), tempo);

    await anzeige('alarm', 'Temperaturalarm');
    await click('Ton einschalten');
    await taste('Ton ausschalten').waitFor();
    await arm('65 °C');
    await signal('P2 ertönt');
    await click('S1 · Quittieren');
    await hoerbar(1.04);
    await signal('P2 still');
    await signal('P1 leuchtet');
    await signal('K2 angezogen');
    await hoerbar(.87);
    await click('Ton ausschalten');
    await click('Fehlersuche');
    await arm('65 °C');
    await signal('P2 still');
    await click('P2:X2 ist offen');
    await pin('P2:X2').click();
    await signal('P2 ertönt');

    await anzeige('zeit', 'Temperaturüberwachung mit Zeitverzögerung');
    await arm('65 °C');
    await signal('P1 leuchtet');
    await signal('P2 still');
    for (let n = 0; n < 6; n++) await click('+30 s simulieren');
    await signal('P2 ertönt');
    await click('20 °C');
    await signal('P1 aus');
    assert.match(await labor.locator('#ta-zeitstand').innerText(), /^0 \/ 180 s/);
    await click('Fehlersuche');
    await arm('65 °C');
    assert.equal(await labor.getByRole('button', { name: '+30 s simulieren', exact: true, includeHidden: true }).isEnabled(), false);
    await click('K2T:A1 ist offen');
    await pin('K2Ts:A1').click();
    assert.equal(await labor.getByRole('button', { name: '+30 s simulieren', exact: true, includeHidden: true }).isEnabled(), true);

    await anzeige('besuch', 'Büro-Besuchsanzeige');
    await arm('Anmelden');
    await signal('Summer Büro ertönt');
    await signal('Summer Büro still');
    await arm('Eintreten');
    await signal('Eintreten · Korridor leuchtet');
    await signal('Summer Korridor ertönt');
    await signal('Summer Korridor still');
    await click('Ton einschalten');
    await arm('Warten');
    await hoerbar(.79);
    await click('Ton ausschalten');
    await signal('Warten · Büro leuchtet');
    await signal('Warten · Korridor leuchtet');
    await click('Fehlersuche');
    await arm('Warten');
    await signal('Warten · Büro leuchtet');
    await signal('Warten · Korridor aus');
    await click('P5:X2 ist offen');
    assert.equal(await pin('P4:X1').count(), 0);
    await labor.locator('.ta-bild [data-aktion="pin"][data-id="P4:X1"]').focus();
    await page.keyboard.press('Enter');
    await labor.getByRole('button', { name: /Vorlage: P5:X2/ }).click();
    await click('Ader abziehen');
    await pin('P5:X2').click();
    await signal('Warten · Korridor leuchtet');

    await anzeige('ruf', 'Rufanlage Büro und Werkstatt');
    const leitungsform = (id: string) => labor.locator('.ta-ader[data-id="' + id + '"] .ta-aderlinie').getAttribute('d');
    assert.equal(await leitungsform('a4'), 'M153 57 H219 V214');
    assert.equal(await leitungsform('a9'), 'M153 446 H219 V284');
    assert.match((await leitungsform('a15'))!, / V185 /);
    assert.match((await leitungsform('a16'))!, / V169 /);
    await click('Spannung messen');
    for (const [von, nach, effektiveSpannung] of [['G1:L', 'G1:N', 230], ['T1:2U', 'T1:2V', 12]] as const) {
      for (const id of [von, nach]) {
        await labor.locator('.ta-bild [data-aktion="pin"][data-id="' + id + '"]').focus();
        await page.keyboard.press('Enter');
      }
      assert.equal(await labor.locator('.ta-wert').innerText(), effektiveSpannung + ' V');
    }
    await click('Verdrahten');
    await arm('S1 · Rufen');
    await signal('Büroglocke ertönt');
    await signal('Büroglocke still');
    await click('Ton einschalten');
    await click('Rufziel · Büro');
    await hoerbar(1.18);
    await click('Ton ausschalten');
    await arm('S1 · Rufen');
    await signal('Werkstatthorn ertönt');
    await signal('Werkstatthorn still');
    await click('Fehlersuche');
    await click('Rufziel · Büro');
    await click('S1 · Rufen');
    await signal('Werkstatthorn still');
    await click('Q1:A1 ist offen');
    await pin('Q1s:A1').click();
    await werkstattMenue(labor, 'ta-simmenue');
    await labor.locator('button[data-aktion="bedienen"][data-id="S1"][aria-pressed="false"]').waitFor();
    await click('S1 · Rufen');
    await signal('Werkstatthorn ertönt');

    for (const id of ['alarm', 'zeit', 'besuch', 'ruf']) {
      await werkstattProjektwahl(labor, aufgaben, id);
      for (const view of ['Geräteansicht', 'Grundriss', 'Installationsplan', 'Verdrahtung', 'Stromlaufschema']) {
        await click(view);
        if (mobil) {
          assert.equal(await labor.getByRole('combobox', { name: 'Ansicht', exact: true }).locator('option:checked').textContent(), view);
        } else {
          assert.equal(await taste(view).getAttribute('aria-pressed'), 'true');
        }
      }
      await click('Selbst verdrahten');
      assert.ok(await labor.locator('.ta-ader.lose').count() > 0);
    }
    await page.evaluate(async () => {
      Store.setMeta('rundgangGesehen', true);
      await Store.flush();
    });
    await page.reload();
    await labor.waitFor();
    for (const id of ['alarm', 'zeit', 'besuch', 'ruf']) {
      await werkstattProjektwahl(labor, aufgaben, id);
      const projekt = labor.getByLabel('Projekt', { exact: true });
      await werkstattProjektwahl(labor, projekt, { label: (await projekt.locator('option').allTextContents()).find(text => text.startsWith('Fehlersuche'))! });
      assert.equal(await labor.locator('.ta-ader.lose').count(), 0, id + ': reparierte Ader nicht gespeichert');
      assert.equal(await labor.getByRole('button', { name: /ist offen/ }).count(), 0);
    }
    assert.deepEqual(fehler, []);
    await context.close();
    console.log(breite + ' px: Vier Übungen, Ton, Fehlersuche, Ansichten und Wiederöffnen mit gesperrtem Netz geprüft.');
  }
} finally {
  await browser.close();
}
