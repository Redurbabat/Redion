// The native app reuses the shared settings dialog. Only regroup its existing
// buttons; keep their identifiers, handlers, search and detail navigation.
const groups: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['Geräte und Abgleich', ['konto', 'geraete', 'home-server']],
  ['App und Darstellung', ['allgemein', 'benachricht', 'emoji', 'ueber']],
  ['Arbeitsbereich und Daten', ['arbeitsplatz', 'bereiche', 'daten', 'speicher']],
  ['Freigaben und Sicherheit', ['sicherheit', 'oeffentlich', 'verifiziert']],
  ['Integrationen und Erweitert', ['verbindungen', 'ki', 'mcp', 'worker', 'schluessel', 'analysen', 'abrechnung']]
];

const phoneLabels: Readonly<Record<string, string>> = {
  allgemein: 'Allgemein',
  geraete: 'Geräte, Abgleich und Backups'
};

export function organizeIosSettingsNavigation(nav: HTMLElement): void {
  if (nav.dataset.iosSettingsOrganized === 'true') return;
  const cards = [...nav.querySelectorAll<HTMLElement>(':scope > .einst-karte')];
  const firstCard = cards[0];
  if (!firstCard) return;

  const rows = [...nav.querySelectorAll<HTMLButtonElement>(':scope > .einst-karte > button[data-b]')];
  const byId = new Map(rows.map(row => [row.dataset.b!, row]));
  if (!rows.length || byId.size !== rows.length) return;

  const doc = nav.ownerDocument;
  const content = doc.createDocumentFragment();
  const addGroup = (label: string, items: HTMLButtonElement[]) => {
    if (!items.length) return;
    const heading = doc.createElement('div');
    heading.className = 'einst-grp';
    heading.setAttribute('role', 'heading');
    heading.setAttribute('aria-level', '2');
    heading.textContent = label;
    const card = doc.createElement('div');
    card.className = 'einst-karte';
    card.dataset.material = 'einstellungen';
    card.hidden = items.every(row => row.hidden);
    heading.hidden = card.hidden;
    for (const row of items) {
      const title = phoneLabels[row.dataset.b!];
      const last = row.lastChild;
      if (title && last?.nodeType === 3) last.textContent = title;
      card.append(row);
    }
    content.append(heading, card);
  };

  for (const [label, ids] of groups) {
    const items: HTMLButtonElement[] = [];
    for (const id of ids) {
      const row = byId.get(id);
      if (!row) continue;
      items.push(row);
      byId.delete(id);
    }
    addGroup(label, items);
  }
  addGroup('Weitere Einstellungen', [...byId.values()]);

  const oldHeadings = nav.querySelectorAll(':scope > .einst-grp');
  firstCard.before(content);
  for (const node of [...oldHeadings, ...cards]) node.remove();
  nav.dataset.iosSettingsOrganized = 'true';
}

export function installIosSettingsNavigation(doc: Document): () => void {
  const selector = '.einst-fenster > .einst-nav';
  const organizeUnder = (root: ParentNode) => {
    root.querySelectorAll<HTMLElement>(selector).forEach(organizeIosSettingsNavigation);
  };
  organizeUnder(doc);
  const view = doc.defaultView;
  if (!doc.body || !view) return () => {};

  // The shared dialog is mounted afresh on every open. Watch only new
  // overlay roots, not ordinary content or edits inside the dialog.
  const observer = new view.MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof view.HTMLElement && node.classList.contains('overlay')) {
          organizeUnder(node);
        }
      }
    }
  });
  observer.observe(doc.body, { childList: true });
  return () => observer.disconnect();
}
