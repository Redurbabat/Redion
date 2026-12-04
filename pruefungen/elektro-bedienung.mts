import type { Locator } from 'playwright';

export async function werkstattMenue(labor: Locator, klasse: string) {
  const menue = labor.locator('details.' + klasse);
  if (await menue.getAttribute('open') === null) await menue.locator('summary').click();
}

async function menueFuer(labor: Locator, ziel: Locator) {
  const klasse = await ziel.evaluate(el => {
    const menue = el.closest('details[data-werkstattmenue]');
    return menue ? Array.from(menue.classList).find(name => name.endsWith('menue')) ?? null : null;
  });
  const anderes = labor.locator('details[data-werkstattmenue][open]' + (klasse ? ':not(.' + klasse + ')' : ''));
  while (await anderes.count()) await anderes.first().locator('summary').click();
  if (klasse) await werkstattMenue(labor, klasse);
}

export async function werkstattKlick(labor: Locator, name: string, handy = false) {
  const ziel = labor.getByRole('button', { name, exact: true, includeHidden: true });
  await menueFuer(labor, ziel);
  const ansicht = labor.getByRole('combobox', { name: 'Ansicht', exact: true });
  if (await ansicht.isVisible() && await ziel.getAttribute('data-aktion') === 'ansicht') {
    await ansicht.selectOption({ label: name });
    return;
  }
  if (handy) await ziel.tap();
  else await ziel.click();
}

export async function werkstattProjektwahl(labor: Locator, feld: Locator, wert: Parameters<Locator['selectOption']>[0]) {
  await werkstattMenue(labor, 'ta-projektmenue');
  await feld.selectOption(wert);
  const menue = labor.locator('.ta-projektmenue[open] summary');
  if (await menue.count()) await menue.click();
}
