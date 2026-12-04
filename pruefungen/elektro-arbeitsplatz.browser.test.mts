import { werkstattKlick } from './elektro-bedienung.mts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const html = await readFile(new URL('../redion-einzeldatei.html', import.meta.url), 'utf8');
const ursprung = 'https://elektro-arbeitsplatz.test/';
const bilder = process.env.REDION_SCREENSHOTS;
const browser = await chromium.launch(process.env.REDION_CHROMIUM ? { executablePath: process.env.REDION_CHROMIUM } : {});

try {
  for (const mobil of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: mobil ? 390 : 1520, height: mobil ? 950 : 1140 }, deviceScaleFactor: mobil ? 2 : 1,
      isMobile: mobil, hasTouch: mobil, acceptDownloads: true, serviceWorkers: 'block'
    });
    await context.route('**/*', route => {
      const req = route.request();
      return req.isNavigationRequest() && req.url() === ursprung ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const fehler: string[] = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.goto(ursprung + '#elektro-werkstatt');
    await page.getByRole('button', { name: /Loslegen/ }).click();
    const labor = page.locator('.ta-labor');
    const taste = (name: string) => labor.getByRole('button', { name, exact: true });
    const plan = labor.locator('.ta-bild .ta-plan');
    const inspektor = labor.locator('.ta-inspektor');
    const dialog = page.getByRole('dialog');
    const svgPunkt = async (x: number, y: number) => plan.evaluate((svg, [x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
      return { x: p.x, y: p.y };
    }, [x, y]);
    const bild = async (name: string) => {
      if (!bilder) return;
      const offline = page.locator('#offline-streifen button[data-a="zu"]');
      if (await offline.isVisible()) await offline.click();
      await page.screenshot({ path: join(bilder, name), animations: 'disabled' });
    };

    await werkstattKlick(labor, 'Beispiel öffnen');
    await dialog.getByLabel('Schaltung').selectOption('stern');
    await dialog.getByRole('button', { name: 'Beispiel als Projekt öffnen' }).click();
    await context.setOffline(true);
    await werkstattKlick(labor, 'Zweite Ansicht');
    const vergleich = labor.getByRole('region', { name: 'Vergleichsansicht' });
    await vergleich.getByLabel('Zweite Ansicht').selectOption('grundriss');
    await vergleich.locator('.ta-ort[data-id="M1"]').press('Enter');
    await plan.locator('.ta-symbol[data-id="M1"].markiert').waitFor();
    await vergleich.locator('.ta-ort[data-id="M1"].markiert').waitFor();
    if (!mobil) {
      await page.evaluate(() => document.getElementById('scroll')?.scrollTo(0, 0));
      await bild('Redion-Zwei-Ansichten-Desktop.png');
    }
    await werkstattKlick(labor, 'Vergleich schliessen');
    await werkstattKlick(labor, 'Geräteansicht');
    const vorne = await plan.locator('.ta-pin[data-id="M1:U1"]').getAttribute('transform');
    await werkstattKlick(labor, 'Anschlussseite');
    await plan.locator('.ta-anschlussseite[data-id="M1"]').waitFor();
    assert.notEqual(await plan.locator('.ta-pin[data-id="M1:U1"]').getAttribute('transform'), vorne);
    await plan.locator('.ta-pin[data-id="M1:U1"]').press('Enter');
    await plan.locator('.ta-pin.markiert[data-id="M1:U1"]').waitFor();
    await werkstattKlick(labor, 'Gerätefront');
    await werkstattKlick(labor, 'Stromlaufschema');

    await werkstattKlick(labor, 'Mehrfachauswahl');
    const gruppenwerkzeuge = labor.getByRole('group', { name: 'Ausgewählte Bauteile' });
    if (mobil) {
      for (const id of ['G1', 'M1']) await plan.locator('.ta-symbol[data-id="' + id + '"]').press('Enter');
    } else {
      await plan.scrollIntoViewIfNeeded();
      const a = await svgPunkt(245, 70), b = await svgPunkt(445, 380);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 5 });
      await page.mouse.up();
      const start = await plan.locator('.ta-symbol[data-id="G1"]').getAttribute('transform');
      const mitte = await svgPunkt(345, 105), nach = await svgPunkt(405, 145);
      await page.mouse.move(mitte.x, mitte.y);
      await page.mouse.down();
      await page.mouse.move(nach.x, nach.y, { steps: 5 });
      await page.mouse.up();
      assert.notEqual(await plan.locator('.ta-symbol[data-id="G1"]').getAttribute('transform'), start);
      await werkstattKlick(labor, 'Rückgängig');
    }
    await gruppenwerkzeuge.getByText('2 ausgewählt', { exact: true }).waitFor();
    await werkstattKlick(labor, 'Oben ausrichten');
    const y = (s: string | null) => /translate\(\S+ (\S+)\)/.exec(s ?? '')?.[1];
    assert.equal(y(await plan.locator('.ta-symbol[data-id="G1"]').getAttribute('transform')),
      y(await plan.locator('.ta-symbol[data-id="M1"]').getAttribute('transform')));
    await werkstattKlick(labor, 'Rückgängig');
    const vorher = await plan.locator('.ta-ader').count();
    await werkstattKlick(labor, 'Gruppe kopieren');
    assert.equal(await plan.locator('.ta-ader').count(), vorher * 2);
    assert.equal(await plan.locator('.ta-symbol.ta-gruppiert').count(), 2);
    await werkstattKlick(labor, 'Rückgängig');
    await werkstattKlick(labor, 'Mehrfachauswahl');

    const viewport = labor.locator('.ta-bild');
    if (mobil) {
      await viewport.evaluate(el => {
        const trigger = (type: string, dist: number) => el.querySelector('svg')!.dispatchEvent(new TouchEvent(type, {
          bubbles: true, cancelable: true, touches: [
            new Touch({ identifier: 1, target: el, clientX: 140 - dist, clientY: 480 }),
            new Touch({ identifier: 2, target: el, clientX: 140 + dist, clientY: 480 })
          ]
        }));
        trigger('touchstart', 25);
        trigger('touchmove', 65);
        el.querySelector('svg')!.dispatchEvent(new TouchEvent('touchend', { bubbles: true }));
      });
    } else {
      await viewport.hover({ position: { x: 180, y: 140 } });
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, -350);
      await page.keyboard.up('Control');
    }
    await viewport.locator('xpath=self::*[@data-gezoomt="true"]').waitFor();
    const mini = labor.getByRole('button', { name: 'Planausschnitt zur Mitte verschieben' });
    await mini.click();
    assert.ok(await viewport.evaluate(el => el.scrollLeft > 0));
    if (!mobil) {
      await werkstattKlick(labor, 'Plan verschieben');
      const start = await viewport.evaluate(el => el.scrollLeft);
      const box = (await viewport.boundingBox())!;
      await page.mouse.move(box.x + 150, box.y + 100);
      await page.mouse.down();
      await page.mouse.move(box.x + 245, box.y + 100, { steps: 4 });
      await page.mouse.up();
      assert.ok(await viewport.evaluate(el => el.scrollLeft) < start);
      await werkstattKlick(labor, 'Plan verschieben');
    }
    await werkstattKlick(labor, 'Plan einpassen');

    if (mobil) {
      const anschluesse = taste('Anschlüsse');
      await anschluesse.scrollIntoViewIfNeeded();
      const vor = await page.evaluate(() => document.getElementById('scroll')!.scrollTop);
      await anschluesse.click();
      await inspektor.locator('xpath=self::*[contains(@class,"ta-inspektor-offen")]').waitFor();
      assert.equal(await page.evaluate(() => document.getElementById('scroll')!.scrollTop), vor);
      assert.ok(await inspektor.evaluate(el => Math.abs(window.innerHeight - el.getBoundingClientRect().bottom - 84) < 3));
      await bild('Redion-Anschluesse-Handy.png');
      await werkstattKlick(labor, 'Zum Plan');
    }

    await werkstattKlick(labor, 'Lautstärken');
    await dialog.getByRole('slider', { name: 'Motor' }).fill('25');
    await dialog.getByRole('button', { name: 'Lautstärken speichern', exact: true }).click();
    await werkstattKlick(labor, 'Lautstärken');
    assert.equal(await dialog.getByRole('slider', { name: 'Motor' }).inputValue(), '25');
    assert.equal(await dialog.getByRole('slider', { name: 'Relais' }).inputValue(), '100');
    await dialog.getByRole('button', { name: 'Abbrechen' }).click();

    const projekt = labor.getByRole('combobox', { name: 'Projekt', exact: true, includeHidden: true });
    const original = await projekt.inputValue();
    await werkstattKlick(labor, 'Übung erstellen');
    await dialog.getByRole('textbox', { name: 'Aufgabenstellung' }).fill('Setze den Motor ein und verdrahte ihn in Stern.');
    await dialog.getByRole('button', { name: 'Weiter' }).click();
    await dialog.getByRole('checkbox', { name: /M1.*Motorenklemmenbrett/, exact: false }).check();
    if (!mobil) await bild('Redion-Uebungsassistent-Desktop.png');
    await dialog.getByRole('button', { name: 'Weiter' }).click();
    await dialog.getByRole('button', { name: 'Übung speichern' }).click();
    await dialog.waitFor({ state: 'hidden' });
    if (!mobil) {
      for (const [knopf, ende] of [['Aufgabenblatt als PDF', '-Aufgabenblatt.pdf'], ['Musterlösung als PDF', '-Musterloesung.pdf']]) {
        const [download] = await Promise.all([page.waitForEvent('download'), werkstattKlick(labor, knopf!)]);
        assert.ok(download.suggestedFilename().endsWith(ende!));
        const datei = await readFile((await download.path())!);
        assert.equal(datei.subarray(0, 5).toString(), '%PDF-');
      }
    }
    await werkstattKlick(labor, 'Als Lernende testen');
    assert.notEqual(await projekt.inputValue(), original);
    assert.equal(await plan.locator('.ta-symbol[data-id="M1"]').count(), 0);
    await werkstattKlick(labor, 'Lösung prüfen');
    await labor.getByRole('status').getByText(/Setze zuerst die fehlenden Bauteile/).waitFor();
    await labor.locator('.ta-autor').getByRole('button', { name: 'M1 · Motorenklemmenbrett', exact: true }).click();
    if (mobil && await labor.getByRole('button', { name: 'Plan einpassen', exact: true, includeHidden: true }).count()) await werkstattKlick(labor, 'Plan einpassen');
    assert.equal(await plan.getAttribute('viewBox'), '0 0 820 490');
    await plan.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'start' }));
    const p = await svgPunkt(345, 313);
    if (mobil) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
    await plan.locator('.ta-symbol[data-id="M1"]').waitFor();
    assert.equal(await plan.getAttribute('data-schaltausschnitt'), 'true');
    await werkstattKlick(labor, 'Lösung prüfen');
    await werkstattKlick(labor, 'Klemme zeigen');
    assert.ok(await plan.locator('.ta-pin.fehler').count() > 0);
    for (const id of ['G1:L1', 'M1:U1', 'G1:L2', 'M1:V1', 'G1:L3', 'M1:W1',
      'G1:PE', 'M1:PE', 'M1:W2', 'M1:U2', 'M1:U2', 'M1:V2']) {
      await plan.locator('.ta-pin[data-id="' + id + '"]').press('Enter');
    }
    await werkstattKlick(labor, 'Lösung prüfen');
    await labor.getByRole('status').getByText(/Soll-Zustand ist erfüllt/).waitFor();
    await werkstattKlick(labor, 'Vorschau beenden');
    assert.equal(await projekt.inputValue(), original);
    assert.equal(await plan.locator('.ta-ader').count(), vorher);
    assert.equal(await labor.locator('.ta-zuletzt button').count(), 1);
    assert.deepEqual(fehler, []);
    console.log((mobil ? 'Handy' : 'Desktop') + ': Vergleich, Anschlussseite, Gruppe, Zoom, Audiopegel und Übungsvorschau geprüft.');
    await context.close();
  }
} finally {
  await browser.close();
}
