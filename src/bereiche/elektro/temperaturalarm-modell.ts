/*! ERZEUGT — NICHT VON HAND ÄNDERN. Quelle: src/bereiche/elektro/temperaturalarm-modell.ts (npm run bauen:ts). */

type WerkstattQuellplan = ReturnType<(typeof Schaltplan)['lesen']>;
type WerkstattQuellplanGeometrie = Pick<typeof Schaltplan, 'teilMasse' | 'anschluesseVon'>;

const TemperaturalarmModell = (() => {
  type Punkt = [number, number];
  type Geraet = string;
  type Aufgabe = 'zeit' | 'alarm' | 'besuch' | 'ruf';
  type Bedienung = { id: string; name: string; art: 'taster' | 'schalter' | 'wahl'; stufen?: number };
  type Signal = { id: string; name: string; art: 'relais' | 'lampe' | 'hupe' | 'summer' | 'glocke' | 'motor' };
  const leiter = {
    L: 'Aussenleiter', L1: 'Aussenleiter 1', L2: 'Aussenleiter 2', L3: 'Aussenleiter 3',
    N: 'Neutralleiter', PE: 'Schutzleiter', Steuer: 'Steuerader'
  };
  type Kennzeichen = keyof typeof leiter;
  const istKennzeichen = (wert: unknown): wert is Kennzeichen =>
    typeof wert === 'string' && Object.hasOwn(leiter, wert);
  const aderfarben = {
    Braun: '#a86d49', Schwarz: '#242424', Grau: '#939ca5', Blau: '#4389e8',
    'Grün-Gelb': '#39a555', Rot: '#e65b57', Weiss: '#f4f5f3', Orange: '#ec903b', Violett: '#b684d9'
  };
  type Aderfarbe = keyof typeof aderfarben;
  const istAderfarbe = (wert: unknown): wert is Aderfarbe =>
    typeof wert === 'string' && Object.hasOwn(aderfarben, wert);
  type Ader = { id: string; von: string; nach: string | null; ziel: string; abgezogen?: boolean;
    wegpunkte?: Punkt[]; farbe?: Aderfarbe; kennzeichen?: Kennzeichen | null; bruecke?: true };
  type Kabelweg = { von: Geraet; nach: Geraet; punkte: Punkt[]; typ?: string; adern?: string[]; name?: string; bezeichnung?: string; leitungsweg?: string };
  // Leitungsweg (Etappe 6, Punkt 20): eine Strecke über Dosen und Verteiler; Kabel liegen darauf (Kabelweg.leitungsweg).
  type Leitungsweg = { id: string; name?: string; punkte: Punkt[] };
  type Messung = { art: 'messen' | 'durchgang'; von: string; nach: string; wert: number | boolean;
    zustand?: string; zeit?: string };
  type Projekt = { id: string; aufgabe?: VorlageCode; entwurf?: Entwurf; art: 'fertig' | 'uebung' | 'fehler';
    adern: Ader[]; orte: Record<Geraet, Punkt>; kabel: Kabelweg[]; letzteAdernummer?: number; messungen?: Messung[]; leitungswege?: Leitungsweg[] };
  type Teil = { id: string; bmk: Geraet; zeichen: string; klemmen: string[]; punkt: Punkt; abschnitt?: string; werte?: Record<string, number>; drehung?: number; katalog?: KatalogId; beschriftungen?: Record<string, string>; eigen?: EigenesGeraet; leiste?: string; klemmennummer?: number; kreis?: 'haupt' | 'steuer' };
  // Etappe 6, Punkt 17: 'beide' gilt für Versorgungen, die zu beiden Stromkreisen gehören.
  type Kreis = 'haupt' | 'steuer' | 'beide';
  type Vorlage = {
    titel: string; kapitel: string; beschreibung: string; spannungen: string; temperatur: boolean;
    zeit?: { bmk: string; dauer: number }; zeitRelais?: Record<string, number>; muster?: Ader[]; geraete: Record<Geraet, string>; teile: Teil[];
    knoten: Record<string, Punkt>; orte: Record<Geraet, Punkt>; kabel: Kabelweg[]; adern: Array<[string, string]>;
    raeume: string[]; bedienung: Bedienung[]; signale: Signal[]; fehler: string;
  };
  const quelle = 'T1';
  const grenze = 50;
  const schwelle = 1e-6;
  const geraete: Record<Geraet, string> = {
    T1: 'Steuertransformator', B1: 'Temperaturkontakt', K1: 'Alarmrelais',
    K2: 'Quittierrelais', S1: 'Quittiertaster', P1: 'Signallampe', P2: 'Hupe'
  };
  const teile: Teil[] = [
    { id: quelle, bmk: 'T1', zeichen: 'wechselspannung', klemmen: ['L', 'N'], punkt: [74, 249], werte: { U: 24 } },
    { id: 'B1', bmk: 'B1', zeichen: 'temperaturfuehler', klemmen: ['1', '2'], punkt: [215, 121] },
    { id: 'K1s', bmk: 'K1', zeichen: 'spule', klemmen: ['A1', 'A2'], punkt: [215, 378], werte: { Un: 24 } },
    { id: 'K1k', bmk: 'K1', zeichen: 'schuetz-schliesser', klemmen: ['13', '14'], punkt: [345, 121] },
    { id: 'S1', bmk: 'S1', zeichen: 'taster-schliesser', klemmen: ['3', '4'], punkt: [345, 251] },
    { id: 'K2h', bmk: 'K2', zeichen: 'schuetz-schliesser', klemmen: ['13', '14'], punkt: [469, 251] },
    { id: 'K2s', bmk: 'K2', zeichen: 'spule', klemmen: ['A1', 'A2'], punkt: [345, 378], werte: { Un: 24 } },
    { id: 'P1', bmk: 'P1', zeichen: 'lampe', klemmen: ['X1', 'X2'], punkt: [615, 378], werte: { Un: 24 } },
    { id: 'K2o', bmk: 'K2', zeichen: 'schuetz-oeffner', klemmen: ['21', '22'], punkt: [753, 251] },
    { id: 'P2', bmk: 'P2', zeichen: 'hupe', klemmen: ['X1', 'X2'], punkt: [753, 378], werte: { Un: 24 } }
  ];
  const knoten: Record<string, Punkt> = {
    J1: [215, 57], J2: [345, 57], J3: [345, 190], J4: [469, 190], J5: [615, 190],
    J6: [753, 190], J7: [345, 310], J8: [215, 447], J9: [345, 447], J10: [615, 447], J11: [753, 447]
  };
  const ortVorgabe: Record<Geraet, Punkt> = {
    T1: [112, 328], B1: [498, 128], K1: [224, 328], K2: [334, 328],
    S1: [334, 225], P1: [636, 118], P2: [669, 239]
  };
  const kabelVorgabe: Kabelweg[] = [
    { von: 'T1', nach: 'B1', punkte: [[112, 400], [498, 400]] },
    { von: 'T1', nach: 'S1', punkte: [[112, 270]] },
    { von: 'T1', nach: 'P1', punkte: [[112, 70], [636, 70]] },
    { von: 'T1', nach: 'P2', punkte: [[112, 60], [669, 60]] }
  ];
  const vorgabe: Array<[string, string]> = [
    ['T1:L', 'J1'], ['J1', 'J2'], ['J1', 'B1:1'], ['J2', 'K1k:13'], ['B1:2', 'K1s:A1'],
    ['K1k:14', 'J3'], ['J3', 'J4'], ['J4', 'J5'], ['J5', 'J6'],
    ['J3', 'S1:3'], ['J4', 'K2h:13'], ['S1:4', 'J7'], ['K2h:14', 'J7'], ['J7', 'K2s:A1'],
    ['J5', 'P1:X1'], ['J6', 'K2o:21'], ['K2o:22', 'P2:X1'],
    ['T1:N', 'J8'], ['J8', 'J9'], ['J9', 'J10'], ['J10', 'J11'],
    ['J8', 'K1s:A2'], ['J9', 'K2s:A2'], ['J10', 'P1:X2'], ['J11', 'P2:X2']
  ];

  const aus = (id: string, name: string, art: Bedienung['art'] = 'taster'): Bedienung => ({ id, name, art });
  const melder = (id: string, name: string, art: Signal['art']): Signal => ({ id, name, art });
  const teil = (id: string, zeichen: string, pin: string, punkt: Punkt, bmk = id, werte?: Record<string, number>): Teil =>
    ({ id, bmk, zeichen, klemmen: pin.split(' '), punkt, ...(werte ? { werte } : {}) });
  const trafoAusgang = (u: number) => teil('T1', 'wechselspannung', 'L N', [74, 249], 'T1', { U: u });
  const last = (id: string, zeichen: string, punkt: Punkt, Un: number) => teil(id, zeichen, 'X1 X2', punkt, id, { Un });
  const spule = (id: string, bmk: string, punkt: Punkt, Un: number, zeichen = 'spule') =>
    teil(id, zeichen, 'A1 A2', punkt, bmk, { Un });

  const alarm: Vorlage = {
    titel: 'Temperaturalarm', kapitel: '10.8 · Aufgabe 2',
    beschreibung: 'Schwachstromanlage mit Alarmquittierung · 24 V~ Steuerkreis', spannungen: '24 V~ · Steuerstromkreis',
    temperatur: true, geraete, teile, knoten, orte: ortVorgabe, kabel: kabelVorgabe, adern: vorgabe,
    raeume: ['Technikraum', 'Arbeitsraum'], bedienung: [aus('S1', 'S1 · Quittieren')],
    signale: [melder('K1', 'K1', 'relais'), melder('K2', 'K2', 'relais'), melder('P1', 'P1', 'lampe'), melder('P2', 'P2', 'hupe')],
    fehler: 'P2:X2'
  };
  const zeit: Vorlage = {
    titel: 'Temperaturüberwachung mit Zeitverzögerung', kapitel: '10.8 · Aufgabe 1',
    beschreibung: 'Lampe bei Übertemperatur · Hupe nach drei Minuten · 24 V~',
    spannungen: '24 V~ · Steuerstromkreis', temperatur: true, zeit: { bmk: 'K2T', dauer: 180 },
    geraete: { T1: 'Steuertransformator', B1: 'Temperaturkontakt', K1: 'Alarmrelais', K2T: 'Zeitrelais', P1: 'Signallampe', P2: 'Hupe' },
    teile: [
      trafoAusgang(24), teil('B1', 'temperaturfuehler', '1 2', [215, 121]),
      spule('K1s', 'K1', [215, 378], 24), spule('K2Ts', 'K2T', [345, 378], 24, 'spule-anzugsverzoegert'),
      teil('K1k', 'schuetz-schliesser', '13 14', [615, 121], 'K1'), teil('K2Tk', 'schuetz-schliesser', '13 14', [753, 251], 'K2T'),
      last('P1', 'lampe', [615, 378], 24), last('P2', 'hupe', [753, 378], 24)
    ],
    knoten: { J1: [215, 57], J2: [615, 57], J3: [215, 190], J4: [615, 190],
      J5: [215, 447], J6: [345, 447], J7: [615, 447], J8: [753, 447] },
    orte: { T1: [112, 328], B1: [498, 128], K1: [224, 328], K2T: [334, 328], P1: [636, 118], P2: [669, 239] },
    kabel: kabelVorgabe.filter(k => k.nach !== 'S1'), raeume: ['Technikraum', 'Arbeitsraum'],
    adern: [
      ['T1:L', 'J1'], ['J1', 'J2'], ['J1', 'B1:1'], ['J2', 'K1k:13'], ['B1:2', 'J3'], ['J3', 'K1s:A1'],
      ['J3', 'K2Ts:A1'], ['K1k:14', 'J4'], ['J4', 'P1:X1'], ['J4', 'K2Tk:13'], ['K2Tk:14', 'P2:X1'],
      ['T1:N', 'J5'], ['J5', 'J6'], ['J6', 'J7'], ['J7', 'J8'],
      ['J5', 'K1s:A2'], ['J6', 'K2Ts:A2'], ['J7', 'P1:X2'], ['J8', 'P2:X2']
    ],
    bedienung: [], fehler: 'K2Ts:A1',
    signale: [melder('K1', 'K1', 'relais'), melder('K2T', 'K2T', 'relais'), melder('P1', 'P1', 'lampe'), melder('P2', 'P2', 'hupe')]
  };
  const besuch: Vorlage = {
    titel: 'Büro-Besuchsanzeige', kapitel: '10.9 · Aufgabe 3',
    beschreibung: 'Anmelden, Eintreten, Warten und Besetzt · 12 V~', spannungen: '12 V~ · Schwachstromanlage',
    raeume: ['Büro', 'Korridor'], temperatur: false,
    geraete: { T1: 'Steuertransformator', S1: 'Anmelden', S2: 'Eintreten', S3: 'Warten', S4: 'Besetzt',
      P1: 'Summer Büro', P2: 'Summer Korridor', P3: 'Eintreten Korridor', P4: 'Warten Büro',
      P5: 'Warten Korridor', P6: 'Besetzt Büro', P7: 'Besetzt Korridor' },
    teile: [
      trafoAusgang(12), teil('S1', 'taster-schliesser', '3 4', [160, 378]), last('P1', 'klingel', [160, 250], 12),
      teil('S2', 'taster-schliesser', '3 4', [284, 121]),
      last('P2', 'klingel', [260, 378], 12), last('P3', 'lampe', [354, 378], 12),
      teil('S3', 'ausschalter', '1 2', [455, 121]), last('P4', 'lampe', [440, 378], 12), last('P5', 'lampe', [530, 378], 12),
      teil('S4', 'ausschalter', '1 2', [650, 121]), last('P6', 'lampe', [627, 378], 12), last('P7', 'lampe', [725, 378], 12)
    ],
    knoten: {
      J1: [160, 57], J2: [284, 57], J3: [455, 57], J4: [650, 57],
      J5: [284, 188], J6: [455, 188], J7: [650, 188],
      J8: [160, 447], J9: [260, 447], J10: [354, 447], J11: [440, 447], J12: [530, 447], J13: [627, 447], J14: [725, 447]
    },
    adern: [
      ['T1:L','J1'], ['J1','J2'], ['J2','J3'], ['J3','J4'],
      ['J1','P1:X1'], ['P1:X2','S1:3'],
      ['J2','S2:3'], ['S2:4','J5'], ['J5','P2:X1'], ['J5','P3:X1'],
      ['J3','S3:1'], ['S3:2','J6'], ['J6','P4:X1'], ['J6','P5:X1'],
      ['J4','S4:1'], ['S4:2','J7'], ['J7','P6:X1'], ['J7','P7:X1'],
      ['T1:N','J8'], ['J8','J9'], ['J9','J10'], ['J10','J11'], ['J11','J12'], ['J12','J13'], ['J13','J14'],
      ['J8','S1:4'], ['J9','P2:X2'], ['J10','P3:X2'], ['J11','P4:X2'], ['J12','P5:X2'], ['J13','P6:X2'], ['J14','P7:X2']
    ],
    orte: { T1: [110, 375], S1: [710, 348], S2: [115, 191], S3: [115, 252], S4: [115, 315],
      P1: [260, 105], P2: [530, 105], P3: [665, 168], P4: [260, 250], P5: [665, 225],
      P6: [260, 315], P7: [665, 282] },
    kabel: [{ von: 'S2', nach: 'P3', punkte: [[370, 191], [470, 191]] },
      { von: 'S3', nach: 'P5', punkte: [[370, 220], [470, 220]] },
      { von: 'S4', nach: 'P7', punkte: [[370, 244], [470, 244]] }],
    bedienung: [aus('S1','Anmelden'), aus('S2','Eintreten'), aus('S3','Warten','schalter'), aus('S4','Besetzt','schalter')],
    signale: [melder('P1','Summer Büro','summer'), melder('P2','Summer Korridor','summer'), melder('P3','Eintreten · Korridor','lampe'),
      melder('P4','Warten · Büro','lampe'), melder('P5','Warten · Korridor','lampe'),
      melder('P6','Besetzt · Büro','lampe'), melder('P7','Besetzt · Korridor','lampe')],
    fehler: 'P5:X2'
  };
  const ruf: Vorlage = {
    titel: 'Rufanlage Büro und Werkstatt', kapitel: '10.9 · Aufgabe 4',
    beschreibung: 'S2 wählt das Rufziel · 12 V~ im Büro · 230 V~ in der Werkstatt', spannungen: '230 V~ Primärkreis · 12 V~ Steuerkreis',
    raeume: ['Verteilung', 'Werkstatt', 'Büro / Eingang'], temperatur: false,
    geraete: { G1: '230-V-Netz', T1: 'Transformator', Q1: 'Schütz', S1: 'Ruftaster', S2: 'Rufziel', P1: 'Horn Werkstatt', P2: 'Glocke Büro' },
    teile: [
      teil('G1','wechselspannung','L N',[55,250],'G1',{U:230}),
      teil('T1','transformator','1U 1V 2U 2V',[234,249],'T1',{ue:230/12}),
      teil('Q1k','schuetz-hauptkontakt','1 2',[153,120],'Q1'), last('P1','hupe',[153,376],230),
      spule('Q1s','Q1',[446,120],12), last('P2','klingel',[608,120],12),
      teil('S2','ch-schema3','3 1 2',[528,252]), teil('S1','taster-schliesser','3 4',[528,374])
    ],
    knoten: { J1: [55,57], J2: [153,57], J3: [55,446], J4: [153,446], J5: [309,56], J6: [446,56], J7: [608,56], J8: [309,447] },
    adern: [
      ['G1:L','J1'], ['J1','J2'], ['J2','Q1k:1'], ['J2','T1:1U'], ['Q1k:2','P1:X1'],
      ['G1:N','J3'], ['J3','J4'], ['J4','P1:X2'], ['J4','T1:1V'],
      ['T1:2U','J5'], ['J5','J6'], ['J6','J7'], ['J6','Q1s:A1'], ['J7','P2:X1'],
      ['Q1s:A2','S2:2'], ['P2:X2','S2:1'], ['S2:3','S1:3'], ['S1:4','J8'], ['J8','T1:2V']
    ],
    orte: { G1: [100,115], T1: [128,225], Q1: [148,334], P1: [416,202], P2: [666,150], S2: [682,254], S1: [667,366] },
    kabel: [{ von:'G1', nach:'P1', punkte:[[100,74],[416,74]] },
      { von:'T1', nach:'P2', punkte:[[128,99],[666,99]] }, { von:'P2', nach:'S1', punkte:[] }],
    bedienung: [aus('S2','Rufziel','wahl'), aus('S1','S1 · Rufen')],
    signale: [melder('Q1','Q1','relais'), melder('P1','Werkstatthorn','hupe'), melder('P2','Büroglocke','glocke')],
    fehler: 'Q1s:A1'
  };

  type VorlageCode = Aufgabe | 'eigen';
  type Entwurf = {
    name: string;
    teile: Teil[];
    namen: Record<string, string>;
    knoten: Record<string, Punkt>;
    front: Record<string, Punkt>;
    raeume: string[];
    plan?: Zeichenplan;
    auftrag?: Arbeitsauftrag;
    lernkopie?: boolean;
    eingesetzt?: string[];
    // Lernantworten bleiben von den Namen der Musterlösung getrennt.
    lernBeschriftungen?: Record<string, string>;
    diagnoseStand?: DiagnoseStand;
  };
  type PlanMarke = {
    id: string; art: 'wand' | 'tuer' | 'mass' | 'schiene' | 'kanal' | 'raum'; von: Punkt; nach: Punkt; text?: string; automatisch?: boolean;
  };
  type Kalibrierung = { von: Punkt; nach: Punkt; meter: number };
  type Zeichenplan = { marken: PlanMarke[]; hintergrund?: string; kalibrierung?: Kalibrierung };
  type EigenesGeraet = {
    id: string; name: string; basis: EigenBasis; symbol: string; klemmen: string[]; form?: 'kasten' | 'kreis' | 'schaltzeichen';
    widerstand?: number; bild?: string;
  };
  type Messauftrag = { art: 'messen' | 'durchgang'; von: string; nach: string; hinweis: string };
  // Art der Fehlerstelle. Fehlt sie, gilt 'unterbrochen' (alte Daten bleiben gleich).
  // vertauscht: die Enden der beiden Adern in `tausch` sind getauscht.
  // kontakt: der Kontakt `kontakt` (Klemme, z. B. 'K1:13') schliesst nie.
  const fehlerarten = ['unterbrochen', 'vertauscht', 'kontakt'] as const;
  type Fehlerart = typeof fehlerarten[number];
  type Fehlersuche = { ader: string; schritte: Messauftrag[]; adern?: Ader[]; text?: string;
    art?: Fehlerart; tausch?: [string, string]; kontakt?: string };
  type DiagnoseStand = { messungen: (number | boolean)[]; vermutung?: string };
  // ampere fehlt bei einem Fehlerfall, dessen Strom nicht gerechnet wird (Kurzschluss, Körperschluss).
  type Schutzstand = Record<string, { art: 'Fehlerstrom' | 'Überstrom'; ampere?: number }>;

  const linienlaenge = (punkte: Punkt[]): number => punkte.slice(1).reduce((summe, [x,y], i) =>
    summe + Math.hypot(x - punkte[i]![0], y - punkte[i]![1]), 0);
  const meterProEinheit = (p: Projekt): number | null => {
    const k = p.entwurf?.plan?.kalibrierung;
    return k ? k.meter / linienlaenge([k.von, k.nach]) : null;
  };
  const kabellaenge = (p: Projekt, k: Kabelweg): number | null => {
    const massstab = meterProEinheit(p);
    return massstab === null ? null : massstab * linienlaenge([p.orte[k.von]!, ...k.punkte, p.orte[k.nach]!]);
  };
  function materialliste(p: Projekt) {
    const m = fuerProjekt(p);
    // Je Bauteilname: Anzahl und die Kennzeichen (BMK), ohne Doppelte, für die Materialtabelle.
    const geraete = new Map<string, { anzahl: number; kennzeichen: string[] }>();
    for (const t of m.teile) {
      const id = benutzbar(t);
      const name = t.eigen?.name ?? (id ? katalog[id].name : t.zeichen);
      const eintrag = geraete.get(name) ?? { anzahl: 0, kennzeichen: [] };
      eintrag.anzahl += 1;
      if (!eintrag.kennzeichen.includes(t.bmk)) eintrag.kennzeichen.push(t.bmk);
      geraete.set(name, eintrag);
    }
    const kabel = p.kabel.map((k, i) => ({ von: k.von, nach: k.nach, bezeichnung: kabelName(k, i), typ: k.typ ?? '', meter: kabellaenge(p, k) }));
    const kabeltypen = new Map<string, number | null>();
    for (const k of kabel) {
      const typ = k.typ || 'Ohne Typ';
      kabeltypen.set(typ, k.meter === null ? null : (kabeltypen.get(typ) ?? 0) + k.meter);
    }
    const geraeteListe: [string, number, string][] = [...geraete].map(([name, e]) => [name, e.anzahl, e.kennzeichen.join(', ')]);
    return { geraete: geraeteListe, kabel, kabeltypen: [...kabeltypen] };
  }


  // A crossing is presentation only. Electrical junctions always have an explicit pin ID.
  function orthogonal(von: Punkt, nach: Punkt, punkte: Punkt[] = []): Punkt[] {
    const result = [von];
    for (const ziel of [...punkte, nach]) {
      const zuletzt = result.at(-1)!;
      if (zuletzt[0] !== ziel[0] && zuletzt[1] !== ziel[1]) result.push([zuletzt[0], ziel[1]]);
      if (zuletzt[0] !== ziel[0] || zuletzt[1] !== ziel[1]) result.push(ziel);
    }
    return result;
  }

  function leitungsKnicke(von: Punkt, nach: Punkt, hindernisse: { links: number; rechts: number; oben: number; unten: number }[]): Punkt[] {
    const [x, y] = von, [u, v] = nach;
    const trifft = ([a, b]: Punkt, [c, d]: Punkt) => hindernisse.some(r =>
      a === c ? a > r.links && a < r.rechts && Math.max(b, d) > r.oben && Math.min(b, d) < r.unten
        : b > r.oben && b < r.unten && Math.max(a, c) > r.links && Math.min(a, c) < r.rechts);
    const ohneUmweg = orthogonal(von, nach);
    if (!ohneUmweg.slice(1).some((p, i) => trifft(ohneUmweg[i]!, p))) return [];

    const kandidaten: Punkt[][] = [[[u, y]]];
    const spalten = new Set(hindernisse.flatMap(r => [Math.max(0, r.links), Math.min(820, r.rechts)]));
    const zeilen = new Set(hindernisse.flatMap(r => [Math.max(0, r.oben), Math.min(490, r.unten)]));
    for (const spalte of spalten) kandidaten.push([[spalte, y], [spalte, v]]);
    for (const zeile of zeilen) kandidaten.push([[x, zeile], [u, zeile]]);
    let beste: Punkt[] = [];
    let laenge = Infinity;
    for (const k of kandidaten) {
      const weg = orthogonal(von, nach, k);
      if (weg.slice(1).some((p, i) => trifft(weg[i]!, p))) continue;
      const distanz = linienlaenge(weg);
      if (distanz < laenge) {
        laenge = distanz;
        beste = weg.slice(1, -1);
      }
    }
    return beste;
  }

  function kreuzungen(a: Punkt[], b: Punkt[]): { punkt: Punkt; senkrecht: boolean }[] {
    const ergebnis: { punkt: Punkt; senkrecht: boolean }[] = [];
    const innen = (v: number, x: number, y: number) => v > Math.min(x, y) + 2 && v < Math.max(x, y) - 2;
    for (let i = 1; i < a.length; i++) {
      const x = a[i - 1]!, y = a[i]!;
      const senkrecht = x[0] === y[0];
      for (let j = 1; j < b.length; j++) {
        const u = b[j - 1]!, v = b[j]!;
        if (senkrecht === (u[0] === v[0])) continue;
        const quer = senkrecht ? [x[0], u[1]] : [u[0], x[1]];
        if ((senkrecht ? innen(quer[1]!, x[1], y[1]) && innen(quer[0]!, u[0], v[0])
          : innen(quer[0]!, x[0], y[0]) && innen(quer[1]!, u[1], v[1])))
          ergebnis.push({ punkt: [quer[0]!, quer[1]!], senkrecht });
      }
    }
    return ergebnis;
  }

  type Pruefschritt = { temperatur: number; sekunden: number; stellungen: Record<string, number> };
  type Prueffall = Pruefschritt & { signal: string; aktiv: boolean; name?: string; schritte?: Pruefschritt[]; bruecken?: 'Stern' | 'Dreieck' };
  type Arbeitsauftrag = {
    text: string; muster?: Ader[]; start?: Ader[]; freieBauteile?: string[];
    // Etappe 7, Punkt 37: Kennzeichnungen (bmk), die in der Lernkopie leer sind und die Lernende eintragen.
    ohneBeschriftung?: string[];
    prueffall?: Prueffall; prueffaelle?: Prueffall[]; fehlersuche?: Fehlersuche;
  };
  const faelleVon = (auftrag?: Arbeitsauftrag): Prueffall[] =>
    auftrag?.prueffaelle ?? (auftrag?.prueffall ? [auftrag.prueffall] : []);

  const katalog = {
    drehstromquelle: { name: 'Drehstromquelle 3 × 400/230 V', zeichen: 'drehstromquelle', nr: 'L1 L2 L3 N PE', praefix: 'G', werte: { U: 230 } },
    motorbrett: { name: 'Motorenklemmenbrett', zeichen: 'motor-klemmenbrett', nr: 'U1 V1 W1 W2 U2 V2 PE', praefix: 'M' },
    sicherung: { name: 'Sicherung', zeichen: 'sicherung', nr: '1 2', praefix: 'F', werte: { In: 10 } },
    leitungsschutz: { name: 'Leitungsschutzschalter', zeichen: 'leitungsschutzschalter', nr: '1 2', praefix: 'F', werte: { In: 10 } },
    /* Thermisch verzögert: löst erst aus, wenn der Strom länger als `dauer`
       Sekunden über In liegt. Das Symbol ist der Leitungsschutzschalter. */
    motorschutz: { name: 'Motorschutzschalter', zeichen: 'leitungsschutzschalter', nr: '1 2', praefix: 'Q', werte: { In: 2.5, dauer: 5 } },
    motorschutz3: { name: 'Motorschutzschalter (dreipolig)', zeichen: 'motorschutzschalter', nr: '1 3 5 2 4 6', praefix: 'Q', werte: { In: 4 } },
    fi: { name: 'FI/RCD', zeichen: 'fi-schutzschalter', nr: '1 3 N 2 4 N2', praefix: 'F', werte: { Idn: 0.03 } },
    widerstand: { name: 'Widerstand', zeichen: 'widerstand', nr: '1 2', praefix: 'R', werte: { R: 100 } },
    quelle: { name: 'Wechselspannungsquelle', zeichen: 'wechselspannung', nr: 'L N', praefix: 'G', werte: { U: 24 } },
    trafo: { name: 'Transformator', zeichen: 'transformator', nr: '1U 1V 2U 2V', praefix: 'T', werte: { ue: 230 / 12 } },
    taster: { name: 'Taster', zeichen: 'taster-schliesser', nr: '3 4', praefix: 'S' },
    tasteroeffner: { name: 'Taster (Öffner, AUS)', zeichen: 'taster-oeffner', nr: '1 2', praefix: 'S' },
    schalter: { name: 'Schalter', zeichen: 'ausschalter', nr: '1 2', praefix: 'S' },
    wechsler: { name: 'Wechselschalter', zeichen: 'ch-schema3', nr: '3 1 2', praefix: 'S' },
    wahlschalter: { name: 'Wahlschalter', zeichen: 'wahlschalter', nr: 'C 1 2', praefix: 'S' },
    endschalter: { name: 'Endschalter (Positionsschalter)', zeichen: 'positionsschalter', nr: '13 14', praefix: 'B' },
    fuehler: { name: 'Temperaturkontakt', zeichen: 'temperaturfuehler', nr: '1 2', praefix: 'B', werte: { T: 50 } },
    relais: { name: 'Relais', zeichen: 'spule', nr: 'A1 A2', praefix: 'K', werte: { Un: 24 } },
    zeitrelais: { name: 'Zeitrelais', zeichen: 'spule-anzugsverzoegert', nr: 'A1 A2', praefix: 'K', werte: { Un: 24, dauer: 180 } },
    treppenautomat: { name: 'Treppenhausautomat', zeichen: 'spule-abfallverzoegert', nr: 'A1 A2', praefix: 'K', werte: { Un: 24, dauer: 30 } },
    stromstoss: { name: 'Stromstossrelais', zeichen: 'spule-abfallverzoegert', nr: 'A1 A2', praefix: 'K', werte: { Un: 24 } },
    schuetz: { name: 'Schützspule', zeichen: 'spule', nr: 'A1 A2', praefix: 'Q', werte: { Un: 24 } },
    motor: { name: 'Wechselstrommotor', zeichen: 'motor-wechselstrom', nr: 'U1 U2', praefix: 'M', werte: { Un: 24, R: 66 } },
    reihenklemme: { name: 'Reihenklemme', zeichen: 'klemme', nr: '1 2', praefix: 'X' },
    amperemeter: { name: 'Amperemeter', zeichen: 'amperemeter', nr: '+ −', praefix: 'A' },
    schliesser: { name: 'Relais-Schliesser', zeichen: 'schuetz-schliesser', nr: '13 14', praefix: 'K', kontakt: true },
    oeffner: { name: 'Relais-Öffner', zeichen: 'schuetz-oeffner', nr: '21 22', praefix: 'K', kontakt: true },
    hauptkontakt: { name: 'Schütz-Hauptkontakt', zeichen: 'schuetz-hauptkontakt', nr: '1 2', praefix: 'K', kontakt: true },
    lampe: { name: 'Lampe', zeichen: 'lampe', nr: 'X1 X2', praefix: 'P', werte: { Un: 24 } },
    summer: { name: 'Summer', zeichen: 'klingel', nr: 'X1 X2', praefix: 'P', werte: { Un: 12 }, klang: 'summer' },
    glocke: { name: 'Glocke', zeichen: 'klingel', nr: 'X1 X2', praefix: 'P', werte: { Un: 12 }, klang: 'glocke' },
    horn: { name: 'Horn', zeichen: 'hupe', nr: 'X1 X2', praefix: 'P', werte: { Un: 24 } }
  } satisfies Record<string, { name: string; zeichen: string; nr: string; praefix: string;
    werte?: Record<string, number>; kontakt?: boolean; klang?: Signal['art'] }>;
  type KatalogId = keyof typeof katalog;
  const drehstromMotorschutzKlemmen = ['1', '3', '5', '2', '4', '6'];
  // v1819 verwendet dieselbe Katalogkennung für den dreipoligen Motorschutz.
  const istDrehstromMotorschutz = (t: Teil) => (t.katalog === 'motorschutz' || t.katalog === 'motorschutz3') && t.zeichen === 'motorschutzschalter';
  // Etappe 6, Punkt 17: Grundzuordnung je Katalogteil. Was hier fehlt, ist zunächst 'offen' und wird
  // in `kreisKarte` über direkte Adern an einen Verbraucher oder Schutz zum Hauptstromkreis.
  const kreisGrund: Partial<Record<KatalogId, Kreis>> = {
    quelle: 'beide', drehstromquelle: 'beide', trafo: 'beide',
    motorbrett: 'haupt', motor: 'haupt', sicherung: 'haupt', leitungsschutz: 'haupt', motorschutz: 'haupt', motorschutz3: 'haupt', fi: 'haupt', hauptkontakt: 'haupt',
    relais: 'steuer', schuetz: 'steuer', zeitrelais: 'steuer', treppenautomat: 'steuer', stromstoss: 'steuer'
  };
  const eigenBasis = { schalter: 'Schalter', taster: 'Taster', wechsler: 'Wechselschalter', lampe: 'Lampe', widerstand: 'Widerstand', reihenklemme: 'Durchgang' };
  type EigenBasis = keyof typeof eigenBasis;
  function istEigenesGeraet(v: unknown): v is EigenesGeraet {
    if (!struktur(v) || typeof v.id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(v.id)
      || !istText(v.name, 45) || !v.name.trim() || typeof v.basis !== 'string' || !Object.hasOwn(eigenBasis, v.basis)
      || !istText(v.symbol, 12) || !v.symbol.trim() || !Array.isArray(v.klemmen)
      || v.klemmen.length !== katalog[v.basis as EigenBasis].nr.split(' ').length
      || (v.form !== undefined && !['kasten', 'kreis', 'schaltzeichen'].some(form => form === v.form))
      || !v.klemmen.every(k => istText(k, 12) && k.trim() && !k.includes(':')) || new Set(v.klemmen).size !== v.klemmen.length) return false;
    return (v.widerstand === undefined || (v.basis === 'widerstand' && typeof v.widerstand === 'number'
      && Number.isFinite(v.widerstand) && v.widerstand > 0 && v.widerstand <= 1e9))
      && (v.bild === undefined || istBild(v.bild, 120000));
  }

  function eigenesGeraetEinsetzen(p: Projekt, eigenes: EigenesGeraet, punkt: Punkt): Projekt | null {
    if (!istEigenesGeraet(eigenes)) return null;
    const neu = einfuegen(p, eigenes.basis, null, punkt);
    if (!neu?.entwurf) return null;
    const e = neu.entwurf;
    const t = e.teile.at(-1)!;
    const teil: Teil = { ...t, eigen: structuredClone(eigenes), beschriftungen: Object.fromEntries(t.klemmen.map((k, i) => [k, eigenes.klemmen[i]!])) };
    if (eigenes.widerstand !== undefined) teil.werte = { ...teil.werte, R: eigenes.widerstand };
    return { ...neu, entwurf: { ...e, namen: { ...e.namen, [t.id]: eigenes.name }, teile: [...e.teile.slice(0, -1), teil] } };
  }

  // Gerät austauschen (Etappe 5, Punkt 9): nur Geräte derselben Aufgabe im Stromkreis tauschen sich aus.
  const austauschGruppen: KatalogId[][] = [
    ['schalter', 'wechsler', 'wahlschalter', 'taster'],
    ['lampe', 'motor', 'horn', 'summer', 'glocke'],
    ['relais', 'zeitrelais', 'treppenautomat', 'stromstoss', 'schuetz'],
    ['sicherung', 'leitungsschutz', 'motorschutz']
  ];
  // Die Rolle einer Klemme ist ihr Buchstabenteil: 'C' ist eine andere Rolle als '1', 'A1' eine andere als 'X1'.
  const austauschRolle = (klemme: string): string => klemme.replace(/\d/g, '');
  type AustauschZeile = { alt: string; adern: Ader[]; neu: string | null; uebernommen: boolean; frei: string[] };
  type AustauschPlan = { bmk: string; ziel: string; zeilen: AustauschZeile[]; uebernommen: number; neuZuordnen: number; fehler?: string };

  function austauschErsatz(t: Teil): KatalogId[] {
    const alt = benutzbar(t);
    if (!alt || t.eigen) return [];
    const gruppe = austauschGruppen.find(g => g.includes(alt));
    return gruppe ? gruppe.filter(id => id !== alt) : [];
  }

  // `wahl` ordnet einer Klemme, die nicht automatisch passt, eine freie Klemme des neuen Geräts zu;
  // '' heisst «nicht anschliessen». Ohne Wahl gilt: offen, außer die Ader hat kein zweites Ende.
  function austauschPlan(projekt: Projekt, teilId: string, ziel: string, wahl: Record<string, string> = {}): AustauschPlan {
    const e = projekt.entwurf;
    const t = e?.teile.find(k => k.id === teilId);
    const ergebnis = (zeilen: AustauschZeile[], fehler?: string): AustauschPlan => ({ bmk: t?.bmk ?? '', ziel, zeilen,
      uebernommen: zeilen.filter(z => z.uebernommen).reduce((summe, z) => summe + z.adern.length, 0),
      neuZuordnen: zeilen.filter(z => !z.uebernommen).length, ...(fehler ? { fehler } : {}) });
    if (!e || e.lernkopie || e.auftrag || !t) return ergebnis([], 'Dieses Bauteil lässt sich hier nicht austauschen.');
    if (!istKatalog(ziel) || !austauschErsatz(t).includes(ziel)) return ergebnis([], 'Dieses Gerät lässt sich nicht durch das gewählte ersetzen.');
    if (projekt.adern.some(a => a.von.startsWith(t.id + ':') && !!a.nach?.startsWith(t.id + ':')))
      return ergebnis([], 'Eine Ader verbindet zwei Klemmen dieses Bauteils. Löse sie zuerst.');
    const neuKlemmen = katalog[ziel].nr.split(' ');
    const adernAn = (nr: string) => projekt.adern.filter(a => a.von === t.id + ':' + nr || a.nach === t.id + ':' + nr);
    const belegt = t.klemmen.filter(nr => adernAn(nr).length > 0);
    // Erst gleicher Klemmenname, dann die Reihenfolge innerhalb gleicher Rolle.
    const auto = new Map<string, string>();
    for (const nr of belegt) if (neuKlemmen.includes(nr)) auto.set(nr, nr);
    const frei0 = neuKlemmen.filter(nr => ![...auto.values()].includes(nr));
    const rest = belegt.filter(nr => !auto.has(nr));
    for (const rolle of new Set(rest.map(austauschRolle))) {
      const alte = rest.filter(nr => austauschRolle(nr) === rolle);
      const neue = frei0.filter(nr => austauschRolle(nr) === rolle);
      alte.forEach((nr, i) => { if (neue[i] !== undefined) auto.set(nr, neue[i]!); });
    }
    const verfuegbar = neuKlemmen.filter(nr => ![...auto.values()].includes(nr));
    const zeilen: AustauschZeile[] = belegt.map(nr => ({ alt: nr, adern: adernAn(nr),
      neu: auto.get(nr) ?? null, uebernommen: auto.has(nr), frei: verfuegbar }));
    const genommen = new Set<string>();
    for (const z of zeilen) {
      if (z.uebernommen) continue;
      const offenNichtMoeglich = z.adern.some(a => a.nach === null);
      const gewaehlt = wahl[z.alt];
      if (gewaehlt === undefined) {
        z.neu = offenNichtMoeglich ? verfuegbar.find(nr => !genommen.has(nr)) ?? null : null;
      } else if (gewaehlt === '') {
        if (offenNichtMoeglich) return ergebnis(zeilen, 'Ader ' + z.adern[0]!.id.slice(1) + ' hat kein zweites Ende: sie braucht eine Klemme.');
        z.neu = null;
      } else {
        if (!verfuegbar.includes(gewaehlt) || genommen.has(gewaehlt))
          return ergebnis(zeilen, 'Die Klemme ' + gewaehlt + ' ist am neuen Gerät nicht frei.');
        z.neu = gewaehlt;
      }
      if (z.neu !== null) genommen.add(z.neu);
      if (z.neu === null && offenNichtMoeglich) return ergebnis(zeilen, 'Ader ' + z.adern[0]!.id.slice(1) + ' braucht eine freie Klemme am neuen Gerät.');
    }
    return ergebnis(zeilen);
  }

  // Tauscht das Gerät: Kennung bleibt, wenn der Kennbuchstabe passt. Adern werden an die neuen Klemmen
  // umgehängt; ohne Klemme wird das Ende offen (nach: null), die Ader bleibt erhalten.
  function austauschen(projekt: Projekt, teilId: string, ziel: string, wahl: Record<string, string> = {}): { projekt: Projekt; id: string } | null {
    const plan = austauschPlan(projekt, teilId, ziel, wahl);
    const e = projekt.entwurf;
    const t = e?.teile.find(k => k.id === teilId);
    if (!e || !t || plan.fehler || !istKatalog(ziel)) return null;
    const neu: { name: string; zeichen: string; nr: string; praefix: string; werte?: Record<string, number> } = katalog[ziel];
    const zuNeu = new Map<string, string | null>(plan.zeilen.map(z => [z.alt, z.neu]));
    const behaltBmk = t.bmk.charAt(0) === neu.praefix;
    const bmk = behaltBmk ? t.bmk : nummer(neu.praefix, n => e.teile.some(k => k.id === n || k.bmk === n));
    const id = behaltBmk ? t.id : bmk;
    const pinNeu = (p: string): string | null => {
      if (!p.startsWith(t.id + ':')) return p;
      const ziel2 = zuNeu.get(p.slice(t.id.length + 1));
      return ziel2 ? id + ':' + ziel2 : null;
    };
    const beruehrt = (a: Ader) => a.von.startsWith(t.id + ':') || !!a.nach?.startsWith(t.id + ':');
    const adern = projekt.adern.map((a): Ader => {
      if (!beruehrt(a)) return a;
      let von: string | null = pinNeu(a.von);
      let nach: string | null = a.nach === null ? null : pinNeu(a.nach);
      if (von === null) { von = nach; nach = null; }
      if (von === null) return a;
      return { ...a, von, nach, ziel: pinNeu(a.ziel) ?? von };
    });
    const { eigen: _eigen, leiste: _leiste, klemmennummer: _nummer, werte: altWerte, beschriftungen: altBeschriftungen, ...rest } = t;
    const altDefault = benutzbar(t) ? katalog[benutzbar(t)!].name : undefined;
    const werte = { ...(neu.werte ?? {}), ...Object.fromEntries(Object.entries(altWerte ?? {})
      .filter(([key]) => Object.hasOwn(neu.werte ?? {}, key))) };
    const beschriftungen = Object.fromEntries(Object.entries(altBeschriftungen ?? {}).flatMap(([nr, text]): [string, string][] => {
      const ziel2 = zuNeu.get(nr);
      return ziel2 ? [[ziel2, text]] : [];
    }));
    const neuesTeil: Teil = { ...rest, id, bmk, zeichen: neu.zeichen, klemmen: neu.nr.split(' '), katalog: ziel,
      ...(Object.keys(werte).length ? { werte } : {}), ...(Object.keys(beschriftungen).length ? { beschriftungen } : {}) };
    const namen: Record<string, string> = { ...e.namen };
    const front: Record<string, Punkt> = { ...e.front };
    if (!behaltBmk) {
      const eigenerName = e.namen[t.bmk];
      namen[bmk] = eigenerName !== undefined && eigenerName !== altDefault ? eigenerName : neu.name;
      front[bmk] = front[t.bmk] ?? [t.punkt[0], t.punkt[1]];
      if (!e.teile.some(k => k.id !== t.id && k.bmk === t.bmk)) { delete namen[t.bmk]; delete front[t.bmk]; }
    }
    const orte = { ...projekt.orte };
    if (id !== t.id && Object.hasOwn(orte, t.id)) { orte[id] = orte[t.id]!; delete orte[t.id]; }
    const umbenannt = (p: string): string => pinNeu(p) ?? (p.startsWith(t.id + ':') ? id + p.slice(t.id.length) : p);
    return { id, projekt: { ...projekt,
      adern,
      orte,
      kabel: projekt.kabel.map(k => ({ ...k, von: k.von === t.id ? id : k.von, nach: k.nach === t.id ? id : k.nach })),
      ...(projekt.messungen ? { messungen: projekt.messungen.map(m => ({ ...m, von: umbenannt(m.von), nach: umbenannt(m.nach) })) } : {}),
      entwurf: { ...e, teile: e.teile.map(k => k.id === t.id ? neuesTeil : k), namen, front } } };
  }

  const istKatalog = (id: unknown): id is KatalogId => typeof id === 'string' && Object.hasOwn(katalog, id);
  function benutzbar(t: Teil): KatalogId | undefined {
    if (t.katalog) return t.katalog;
    return (Object.keys(katalog) as KatalogId[]).find(id => katalog[id].zeichen === t.zeichen);
  }

  function bauteiltausch(p: Projekt, id: string) {
    const e = p.entwurf;
    const alt = e?.teile.find(t => t.id === id);
    if (!e || e.lernkopie || !alt) return null;
    const auftrag = e.auftrag;
    const fehler = auftrag?.fehlersuche;
    const inBenutzung = new Set([
      ...[p.adern, auftrag?.muster, auftrag?.start, fehler?.adern].flatMap(adern =>
        (adern ?? []).flatMap(a => [a.von, a.nach, a.ziel])),
      ...(fehler?.schritte ?? []).flatMap(s => [s.von, s.nach]),
      ...(p.messungen ?? []).flatMap(m => [m.von, m.nach])
    ]);
    const anschluesse = alt.klemmen.filter(nr => inBenutzung.has(id + ':' + nr));
    const gruppe = e.teile.filter(t => t.bmk === alt.bmk && t.id !== id);
    const gruppenKlemmen = new Set(gruppe.flatMap(t => t.klemmen));
    const alteArt = benutzbar(alt);
    const kontakt = !!alteArt && 'kontakt' in katalog[alteArt];
    const spule = alt.zeichen.startsWith('spule');
    const ziele = (Object.keys(katalog) as KatalogId[]).filter(code => {
      const k = katalog[code];
      const nr = k.nr.split(' ');
      return (code !== alteArt || !!alt.eigen) && ('kontakt' in k) === kontakt
        && (!gruppe.length || spule === k.zeichen.startsWith('spule'))
        && nr.length >= anschluesse.length && nr.every(n => !gruppenKlemmen.has(n));
    });
    return { alt, e, anschluesse, ziele, gruppe, alteArt };
  }

  function bauteilErsetzen(p: Projekt, id: string, code: KatalogId, zuordnung: ReadonlyMap<string, string>): Projekt | null {
    const tausch = bauteiltausch(p, id);
    if (!tausch?.ziele.includes(code)) return null;
    const { alt, e, anschluesse, gruppe, alteArt } = tausch;
    const ersatz = katalog[code];
    const klemmen = ersatz.nr.split(' ');
    const neuePins = anschluesse.map(nr => zuordnung.get(nr) ?? '');
    if (new Set(neuePins).size !== neuePins.length || neuePins.some(nr => !klemmen.includes(nr))) return null;
    const pins = new Map(anschluesse.map((nr, i) => [id + ':' + nr, id + ':' + neuePins[i]!]));
    const umlegen = (pin: string) => pins.get(pin) ?? pin;
    const enden = <T extends { von: string; nach: string }>(w: T): T =>
      ({ ...w, von: umlegen(w.von), nach: umlegen(w.nach) });
    const adernUmlegen = (adern: Ader[]) => adern.map(a =>
      ({ ...a, von: umlegen(a.von), nach: a.nach === null ? null : umlegen(a.nach), ziel: umlegen(a.ziel) }));
    const aktuellerAuftrag = e.auftrag;
    const fall = aktuellerAuftrag?.fehlersuche;
    const auftrag = aktuellerAuftrag ? { ...aktuellerAuftrag,
      ...(aktuellerAuftrag.muster ? { muster: adernUmlegen(aktuellerAuftrag.muster) } : {}),
      ...(aktuellerAuftrag.start ? { start: adernUmlegen(aktuellerAuftrag.start) } : {}),
      ...(fall ? { fehlersuche: { ...fall, schritte: fall.schritte.map(enden),
        ...(fall.adern ? { adern: adernUmlegen(fall.adern) } : {}) } } : {})
    } : undefined;
    const neu: Teil = { ...teil(id, ersatz.zeichen, ersatz.nr, alt.punkt, alt.bmk,
      'werte' in ersatz ? { ...ersatz.werte } : undefined), katalog: code,
      ...(alt.drehung !== undefined ? { drehung: alt.drehung } : {}), ...(alt.abschnitt ? { abschnitt: alt.abschnitt } : {})
    };
    const altName = alt.eigen?.name ?? (alteArt ? katalog[alteArt].name : undefined);
    const namen = !gruppe.length && e.namen[alt.bmk] === altName ? { ...e.namen, [alt.bmk]: ersatz.name } : e.namen;
    const projekt = { ...p, adern: adernUmlegen(p.adern),
      ...(p.messungen ? { messungen: p.messungen.map(enden) } : {}),
      entwurf: { ...e, teile: e.teile.map(t => t.id === id ? neu : t), namen, ...(auftrag ? { auftrag } : {}) }
    };
    return istProjekt(projekt) ? projekt : null;
  }

  function leer(id: string): Projekt {
    return { id, aufgabe: 'eigen', art: 'fertig', adern: [], orte: {}, kabel: [],
      entwurf: { name: 'Neue Elektroübung', teile: [], namen: {}, knoten: {}, front: {}, raeume: ['Technikraum', 'Arbeitsraum'] } };
  }

  function kopie(id: string, projekt: Projekt, front: Record<string, Punkt>): Projekt {
    const neu = structuredClone(projekt);
    if (neu.entwurf) {
      neu.entwurf.name = neu.entwurf.name.slice(0, 81) + ' · Kopie';
      delete neu.entwurf.lernkopie;
      delete neu.entwurf.diagnoseStand;
      delete neu.entwurf.eingesetzt;
    } else {
      const vorlage = vorlagen[vorlagenCode(projekt)];
      neu.entwurf = {
        name: vorlage.titel + ' · Kopie', namen: { ...vorlage.geraete }, raeume: [...vorlage.raeume],
        front: structuredClone(front), knoten: structuredClone(vorlage.knoten),
        teile: vorlage.teile.map(t => ({
          ...structuredClone(t),
          ...(vorlage.signale.some(s => s.id === t.id && s.art === 'summer') ? { katalog: 'summer' } : {}),
          ...(t.id === 'K2Tk' ? { beschriftungen: { '13': '7', '14': '8' } } : {})
        }))
      };
    }
    return { ...neu, id, aufgabe: 'eigen', art: 'fertig' };
  }

  const nummer = (praefix: string, belegt: (id: string) => boolean): string => {
    let i = 1;
    while (belegt(praefix + i)) i++;
    return praefix + i;
  };
  const kabelName = (kabel: Kabelweg, index: number) => kabel.name ?? kabel.bezeichnung ?? 'Kabel ' + (index + 1);
  const neuesKabelKennzeichen = (projekt: Projekt) => {
    const belegt = new Set(projekt.kabel.map((k, i) => kabelName(k, i).toLowerCase()));
    return nummer('W', id => belegt.has(id.toLowerCase()));
  };

  function einfuegen(projekt: Projekt, code: KatalogId, zuRelais: string | null, punkt: Punkt): Projekt | null {
    const entwurf = projekt.entwurf;
    const k: { name: string; zeichen: string; nr: string; praefix: string; werte?: Record<string, number>; kontakt?: boolean } = katalog[code];
    if (!entwurf || entwurf.lernkopie) return null;
    let id = nummer(k.praefix, name => entwurf.teile.some(t => t.id === name || t.bmk === name));
    let bmk = id;
    if (k.kontakt) {
      if (!zuRelais || !entwurf.teile.some(t => t.bmk === zuRelais && t.zeichen.startsWith('spule'))) return null;
      bmk = zuRelais;
      if (entwurf.teile.some(t => t.bmk === bmk && t.klemmen.some(n => k.nr.split(' ').includes(n)))) return null;
      id = nummer(bmk + 'k', name => entwurf.teile.some(t => t.id === name));
    }
    const bauteil = { ...teil(id, k.zeichen, k.nr, punkt, bmk, k.werte ? { ...k.werte } : undefined), katalog: code };
    const front: Punkt = [Math.min(punkt[0], 595), Math.min(punkt[1], 380)];
    return { ...projekt, orte: k.kontakt ? projekt.orte : { ...projekt.orte, [id]: punkt },
      entwurf: { ...entwurf, teile: [...entwurf.teile, bauteil],
        namen: k.kontakt ? entwurf.namen : { ...entwurf.namen, [id]: k.name },
        front: k.kontakt ? entwurf.front : { ...entwurf.front, [id]: front } } };
  }

  function ausSchaltplan(id: string, plan: WerkstattQuellplan, geometrie: WerkstattQuellplanGeometrie): Projekt {
    const p = leer(id);
    const e = p.entwurf!;
    e.name = 'Schaltplan aus Fachzeichnen';
    const faktor = Math.min(1, 740 / plan.breite, 414 / plan.hoehe);
    const ort = ({ x, y }: { x: number; y: number }): Punkt => [
      Math.round(Math.max(0, Math.min(820, x * faktor + 40))),
      Math.round(Math.max(0, Math.min(490, y * faktor + 38)))
    ];
    const anschluesse = new Map<string, string>();
    const katalogWerte = Object.entries(katalog) as [KatalogId, (typeof katalog)[KatalogId]][];
    for (const t of plan.teile) {
      if (['verbindungspunkt', 'abzweigdose', 'bp-abzweigdose'].includes(t.zeichen)) continue;
      const normal = t.zeichen === 'ch-schema0' ? 'ausschalter' : t.zeichen;
      const bevorzugt = normal === 'klingel' ? 'glocke' : normal === 'spule' && t.bmk.startsWith('Q') ? 'schuetz' : null;
      const eintrag = katalogWerte.find(([code]) => code === bevorzugt) ?? katalogWerte.find(([, k]) => k.zeichen === normal);
      if (!eintrag) throw new Error('Für die Übernahme fehlt das Werkstatt-Bauteil «' + (t.bmk || t.zeichen) + '».');
      const [code, k] = eintrag;
      const bmk = bauteilId(t.bmk) ? t.bmk : nummer(k.praefix, n => Object.hasOwn(e.namen, n));
      const teilId = e.teile.some(t => t.id === bmk) ? nummer(bmk.slice(0, 16) + 'k', n => e.teile.some(t => t.id === n)) : bmk;
      const masse = geometrie.teilMasse(t);
      const punkt = ort({ x: t.x + masse.w / 2, y: t.y + masse.h / 2 });
      const pins = k.nr.split(' ');
      const originalPins = geometrie.anschluesseVon(t);
      const beschriftungen: Record<string, string> = {};
      for (const { nr } of originalPins) {
        const pin = t.zeichen === 'ch-schema0' ? ({ '3': '1', '4': '2' } as Record<string, string>)[nr] : nr;
        if (!pin || !pins.includes(pin)) throw new Error('Die Klemme ' + bmk + ':' + nr + ' hat keine Entsprechung in der Werkstatt.');
        anschluesse.set(`k:${t.id}:${nr}`, teilId + ':' + pin);
        if (t.nummern[nr] || pin !== nr) beschriftungen[pin] = (t.nummern[nr] || nr).slice(0, 12);
      }
      const werte = { ...t.werte };
      if (normal === 'wechselspannung') werte.U ??= Stromfluss.verhalten(normal)?.wert ?? 230;
      e.teile.push({ id: teilId, bmk, zeichen: k.zeichen, klemmen: pins, punkt,
        drehung: t.drehung, katalog: code, werte, beschriftungen });
      if (Object.hasOwn(e.namen, bmk)) continue;
      e.namen[bmk] = (t.beschriftung?.trim() || k.name).slice(0, 45);
      p.orte[bmk] = punkt;
      const i = Object.keys(e.front).length;
      e.front[bmk] = [60 + (i % 4) * 195, 110 + (Math.floor(i / 4) % 3) * 135];
    }
    if (!e.teile.length) throw new Error('Der Schaltplan enthält keine Bauteile für die Werkstatt.');

    // Verwende dieselbe Netzliste wie der Schaltplan. Reine Kreuzungen
    // verbinden sich auch beim Übernehmen nicht.
    const netze = Stromfluss.netze(plan);
    type Ort = { x: number; y: number };
    const zeichnung = new Map<number, Map<string, Ort>>();
    const koordinatenschluessel = ({ x, y }: Ort) => x + ',' + y;
    const ortMerken = (netz: number, punkt: Ort) => {
      if (!zeichnung.has(netz)) zeichnung.set(netz, new Map());
      zeichnung.get(netz)!.set(koordinatenschluessel(punkt), punkt);
    };
    for (const l of plan.leitungen) for (const punkt of l.punkte) ortMerken(netze.leitungNetz[l.id]!, punkt);
    const koordinaten = new Map<string, Ort>();
    const knotenAnOrt = new Map<string, string>();
    const nachbarn = new Map<string, Set<string>>();
    const verbinden = (a: string, b: string) => {
      if (a === b) return;
      if (!nachbarn.has(a)) nachbarn.set(a, new Set());
      if (!nachbarn.has(b)) nachbarn.set(b, new Set());
      nachbarn.get(a)!.add(b);
      nachbarn.get(b)!.add(a);
    };
    const gleichesNetz = new Map<number, string[]>();
    const netzKnoten = (netz: number, punkt: Ort) => {
      const key = netz + ':' + koordinatenschluessel(punkt);
      if (!knotenAnOrt.has(key)) knotenAnOrt.set(key, 'J' + (knotenAnOrt.size + 1));
      const k = knotenAnOrt.get(key)!;
      koordinaten.set(k, punkt);
      return k;
    };
    for (const k of netze.klemmen) {
      const pin = anschluesse.get(k.schluessel);
      const netz = netze.netzVon.get(k.schluessel)!;
      if (!pin || !zeichnung.has(netz)) continue;
      const ortKey = netz + ':' + koordinatenschluessel(k);
      const vorher = knotenAnOrt.get(ortKey);
      if (vorher) verbinden(vorher, pin);
      else knotenAnOrt.set(ortKey, pin);
      koordinaten.set(pin, k);
      ortMerken(netz, k);
      const gruppe = gleichesNetz.get(netz) ?? [];
      gruppe.push(pin);
      gleichesNetz.set(netz, gruppe);
    }
    for (const l of plan.leitungen) {
      const netz = netze.leitungNetz[l.id]!;
      for (let i = 1; i < l.punkte.length; i++) {
        const a = l.punkte[i - 1]!, b = l.punkte[i]!;
        const strecke = [...zeichnung.get(netz)!.values()].filter(p => Stromfluss.aufStrecke(p.x, p.y, a.x, a.y, b.x, b.y))
          .sort((u, v) => Math.hypot(u.x - a.x, u.y - a.y) - Math.hypot(v.x - a.x, v.y - a.y));
        for (let j = 1; j < strecke.length; j++) verbinden(netzKnoten(netz, strecke[j - 1]!), netzKnoten(netz, strecke[j]!));
      }
      for (const [teilId, nr, punkt] of [[l.vonTeil, l.vonNr, l.punkte[0]], [l.nachTeil, l.nachNr, l.punkte.at(-1)]] as const) {
        const key = `k:${teilId}:${nr}`;
        const pin = anschluesse.get(key);
        if (pin && punkt && netze.netzVon.get(key) === netz) verbinden(pin, netzKnoten(netz, punkt));
      }
    }
    for (const pins of gleichesNetz.values()) {
      const verbunden = new Set([pins[0]!]);
      for (const pin of verbunden) for (const ziel of nachbarn.get(pin) ?? []) verbunden.add(ziel);
      if (pins.some(pin => !verbunden.has(pin))) throw new Error('Ein Anschluss des Schaltplans konnte nicht eindeutig übernommen werden.');
    }
    const endpunkte = new Set([...nachbarn].filter(([pin, ziele]) => pin.includes(':') || ziele.size !== 2).map(([pin]) => pin));
    while (nachbarn.size) {
      const von = [...nachbarn.keys()].find(pin => endpunkte.has(pin)) ?? nachbarn.keys().next().value!;
      let nach = nachbarn.get(von)!.values().next().value!;
      let vorher = von;
      const wegpunkte: Punkt[] = [];
      const trennen = (a: string, b: string) => {
        nachbarn.get(a)!.delete(b);
        nachbarn.get(b)!.delete(a);
        if (!nachbarn.get(a)!.size) nachbarn.delete(a);
        if (!nachbarn.get(b)!.size) nachbarn.delete(b);
      };
      while (nach !== von && !endpunkte.has(nach) && wegpunkte.length < 100) {
        const weiter = [...nachbarn.get(nach)!].find(k => k !== vorher)!;
        if (weiter === von) break;
        wegpunkte.push(ort(koordinaten.get(nach)!));
        trennen(vorher, nach);
        vorher = nach;
        nach = weiter;
      }
      trennen(vorher, nach);
      if (von === nach) continue;
      for (const pin of [von, nach]) if (!pin.includes(':')) e.knoten[pin] = ort(koordinaten.get(pin)!);
      p.adern.push({ id: 'a' + (p.adern.length + 1), von, nach, ziel: nach, wegpunkte });
    }
    if (!istProjekt(p)) throw new Error('Der Schaltplan enthält Angaben, die in der Werkstatt nicht übernommen werden können.');
    return p;
  }

  function kennzeichenAendern(projekt: Projekt, vorher: string, neu: string): Projekt | null {
    const e = projekt.entwurf;
    if (!e || e.lernkopie || !Object.hasOwn(e.namen, vorher) || !bauteilId(neu)
      || (vorher !== neu && (Object.hasOwn(e.namen, neu) || e.teile.some(t => t.id === neu)))) return null;
    if (vorher === neu) return projekt;
    const schluessel = <T>(liste: Record<string, T>) =>
      Object.fromEntries(Object.entries(liste).map(([id, wert]) => [id === vorher ? neu : id, wert]));
    const gruppeWechseln = (id: string) => id === vorher ? neu : id;
    const relais = e.teile.some(t => t.bmk === vorher && t.zeichen.startsWith('spule'));
    const prueffall = (fall: Prueffall) => relais ? { ...fall, signal: gruppeWechseln(fall.signal) } : fall;
    const a = e.auftrag;
    const auftrag = a ? { ...a,
      ...(a.freieBauteile ? { freieBauteile: a.freieBauteile.map(gruppeWechseln) } : {}),
      ...(a.prueffall ? { prueffall: prueffall(a.prueffall) } : {}),
      ...(a.prueffaelle ? { prueffaelle: a.prueffaelle.map(prueffall) } : {})
    } : undefined;
    return { ...projekt, orte: schluessel(projekt.orte), kabel: projekt.kabel.map(k =>
      ({ ...k, von: gruppeWechseln(k.von), nach: gruppeWechseln(k.nach) })),
      entwurf: { ...e, teile: e.teile.map(t => t.bmk === vorher ? { ...t, bmk: neu } : t),
        namen: schluessel(e.namen), front: schluessel(e.front), ...(auftrag ? { auftrag } : {}) } };
  }

  const punktVerschieben = ([x, y]: Punkt, [dx, dy]: Punkt): Punkt =>
    [Math.min(820, Math.max(0, x + dx)), Math.min(490, Math.max(0, y + dy))];

  function gruppeKopieren(projekt: Projekt, auswahl: ReadonlySet<string>) {
    const e = projekt.entwurf;
    if (!e || e.lernkopie || !auswahl.size) return null;
    const belegt = new Set(e.teile.flatMap(t => [t.id, t.bmk]));
    const neu = new Map<string, string>();
    const pins = new Map<string, string>();
    // Zwei Rasterfelder (das Raster des Schaltplans ist 20 Einheiten).
    const versatz: Punkt = [40, 40];
    // Klemmen einer Leiste zählen beim Kopieren weiter, damit keine Nummer doppelt steht.
    const klemmeNr = new Map<string, number>();
    for (const t of e.teile) if (t.leiste !== undefined && t.klemmennummer !== undefined)
      klemmeNr.set(t.leiste, Math.max(klemmeNr.get(t.leiste) ?? 0, t.klemmennummer));
    const teile = e.teile.filter(t => auswahl.has(t.bmk)).map(t => {
      let bmk = neu.get(t.bmk);
      if (!bmk) {
        bmk = nummer(t.bmk.match(/^[A-Z]+/)?.[0].slice(0, 12) || 'X', id => belegt.has(id));
        neu.set(t.bmk, bmk);
        belegt.add(bmk);
      }
      const id = t.id === t.bmk ? bmk : nummer(bmk + 'k', n => belegt.has(n));
      belegt.add(id);
      for (const pin of t.klemmen) pins.set(t.id + ':' + pin, id + ':' + pin);
      let klemme: { klemmennummer?: number } = {};
      if (t.leiste !== undefined && t.klemmennummer !== undefined) {
        const nr = (klemmeNr.get(t.leiste) ?? 0) + 1;
        klemmeNr.set(t.leiste, nr);
        if (nr <= 999) klemme = { klemmennummer: nr };
      }
      const { klemmennummer: _alt, ...basis } = t;
      return { ...basis, ...klemme, id, bmk, punkt: punktVerschieben(t.punkt, versatz) };
    });
    if (!teile.length) return null;
    const knoten = { ...e.knoten };
    // Kopiere Abzweige zwischen den ausgewählten Teilen, lasse externe Anschlüsse weg.
    const kanten = new Map<string, string[]>();
    for (const a of projekt.adern) {
      if (!a.nach) continue;
      kanten.set(a.von, (kanten.get(a.von) ?? []).concat(a.nach));
      kanten.set(a.nach, (kanten.get(a.nach) ?? []).concat(a.von));
    }
    const besucht = new Set<string>();
    for (const start of Object.keys(e.knoten)) {
      if (besucht.has(start)) continue;
      const gruppe = new Set([start]);
      const angebunden = new Set<string>();
      for (const id of gruppe) {
        besucht.add(id);
        for (const nach of kanten.get(id) ?? []) {
          if (Object.hasOwn(e.knoten, nach)) gruppe.add(nach);
          if (pins.has(nach)) angebunden.add(nach);
        }
      }
      if (angebunden.size < 2) continue;
      for (const id of gruppe) {
        const kopie = nummer('J', j => belegt.has(j) || Object.hasOwn(knoten, j));
        knoten[kopie] = punktVerschieben(e.knoten[id]!, versatz);
        pins.set(id, kopie);
      }
    }
    const adern = [...projekt.adern];
    let aderNummer = aderHochstand(projekt);
    for (const a of projekt.adern) {
      const von = pins.get(a.von), nach = a.nach ? pins.get(a.nach) : undefined;
      if (!von || !nach) continue;
      const id = 'a' + ++aderNummer;
      adern.push({ id, von, nach, ziel: pins.get(a.ziel) ?? nach,
        ...(a.farbe ? { farbe: a.farbe } : {}), ...(a.kennzeichen === undefined ? {} : { kennzeichen: a.kennzeichen }),
        ...(a.wegpunkte ? { wegpunkte: a.wegpunkte.map(p => punktVerschieben(p, versatz)) } : {}) });
    }
    const namen = { ...e.namen }, front = { ...e.front }, orte = { ...projekt.orte };
    for (const [alt, bmk] of neu) {
      namen[bmk] = e.namen[alt] ?? bmk;
      front[bmk] = e.front[alt] ? punktVerschieben(e.front[alt], versatz) : (teile.find(t => t.bmk === bmk)?.punkt ?? [40, 40]);
      if (projekt.orte[alt]) orte[bmk] = punktVerschieben(projekt.orte[alt], versatz);
    }
    return { projekt: { ...projekt, adern, orte, entwurf: { ...e, namen, front, knoten, teile: e.teile.concat(teile) } },
      auswahl: new Set(neu.values()) };
  }

  const beispiele = {
    treppe: 'Treppenhauslicht mit Zeitabschaltung',
    stoss: 'Licht mit Stromstossrelais',
    motor: 'Wechselstrommotor mit Schütz',
    motorMinuterie: 'Motor mit Minuterie und Betriebsanzeige',
    motorSchutz: 'Motor mit Leitungsschutz und Motorschutz',
    stern: 'Drehstrommotor in Stern',
    dreieck: 'Drehstrommotor in Dreieck',
    verteilung: 'Verteilung mit Sicherung und FI/RCD',
    ausschaltung: 'Lampe mit Ausschalter',
    wechsel: 'Wechselschaltung: Lampe von zwei Stellen',
    selbsthaltung: 'Schütz mit Selbsthaltung',
    motorschutz: 'Drehstrommotor mit Motorschutz'
  };
  type Beispiel = keyof typeof beispiele;
  const istBeispiel = (id: string): id is Beispiel => Object.hasOwn(beispiele, id);
  /* Die Übungsreihe (Plan-Punkt 38): fünf Beispiele in dieser Reihenfolge,
     jedes mit seinem Lernziel. Die Reihe steht hier, nicht im Dialog, damit
     Dialog und Prüfung dieselbe Liste lesen. */
  const uebungsreihe: Array<{ art: Beispiel; lernziel: string }> = [
    { art: 'ausschaltung', lernziel: 'Ausschaltung – eine Lampe mit einem Ausschalter schalten' },
    { art: 'wechsel', lernziel: 'Wechselschaltung – eine Lampe von zwei Stellen schalten' },
    { art: 'selbsthaltung', lernziel: 'Schütz mit Selbsthaltung – Halten über Hilfskontakt 13–14' },
    { art: 'motorMinuterie', lernziel: 'Motor-Minuterie – Schütz, Zeitrelais und Betriebsanzeige' },
    { art: 'motorSchutz', lernziel: 'Motor mit Leitungsschutz und Motorschutz – Auslösen beobachten' }
  ];
  function beispiel(id: string, art: Beispiel): Projekt {
    if (art === 'stern' || art === 'dreieck') return drehstromBeispiel(id, art);
    if (art === 'motorMinuterie') return motorMinuterie(id);
    if (art === 'verteilung') return verteilungBeispiel(id);
    if (art === 'motorSchutz') return motorSchutzBeispiel(id);
    if (art === 'ausschaltung') return ausschaltungBeispiel(id);
    if (art === 'wechsel') return wechselBeispiel(id);
    if (art === 'selbsthaltung') return selbsthaltungBeispiel(id);
    if (art === 'motorschutz') return motorschutzBeispiel(id);
    let projekt = leer(id);
    const motor = art === 'motor';
    const gruppen: [KatalogId, string | null, Punkt][] = [
      ['quelle', null, [100, 250]], [motor ? 'schalter' : 'taster', null, [250, 145]],
      [motor ? 'schuetz' : art === 'stoss' ? 'stromstoss' : 'treppenautomat', null, [400, 145]],
      [motor ? 'hauptkontakt' : 'schliesser', motor ? 'Q1' : 'K1', [570, 265]],
      [motor ? 'motor' : 'lampe', null, [715, 335]]
    ];
    for (const [art, bezug, punkt] of gruppen) projekt = einfuegen(projekt, art, bezug, punkt)!;
    const spule = motor ? 'Q1' : 'K1', kontakt = spule + 'k1', last = motor ? 'M1' : 'P1';
    const zeitPin = motor ? '2' : '4';
    const adern: [string, string, Punkt[]?][] = [
      ['G1:L','J1'], ['J1', motor ? 'S1:1' : 'S1:3', [[100, 82],[250,82]]],
      ['S1:' + zeitPin, spule + ':A1', [[250,192],[365,192],[365,88],[400,88]]],
      [spule + ':A2','J2', [[400,420]]], ['G1:N','J2', [[100,420]]],
      ['J1', kontakt + (motor ? ':1' : ':13'), [[100,66],[570,66]]],
      [kontakt + (motor ? ':2' : ':14'), last + (motor ? ':U1' : ':X1'), [[570,300]]],
      [last + (motor ? ':U2' : ':X2'),'J2', [[715,420]]]
    ];
    const stand = (taste: boolean, sekunden: number) => ({ temperatur: 20, sekunden, stellungen: { S1: Number(taste) } });
    const impuls = [stand(true, 0), stand(false, 0)];
    const prueffaelle: Prueffall[] = [
      { name: 'Ruhelage', signal: last, aktiv: false, ...stand(false, 0) },
      { name: 'Eingeschaltet', signal: last, aktiv: true, ...stand(motor, 0), schritte: motor ? [] : impuls },
      { name: 'Ausgeschaltet', signal: last, aktiv: false, ...stand(false, art === 'treppe' ? 30 : 0),
        schritte: motor ? [stand(true, 0)] : art === 'stoss' ? [...impuls, stand(true, 0)] : impuls }
    ];
    const verdrahtung = adern.map(([von, nach, wegpunkte], i) => ({ id: 'a' + (i + 1), von, nach, ziel: nach, ...(wegpunkte ? { wegpunkte } : {}) }));
    return { ...projekt, adern: verdrahtung, entwurf: { ...projekt.entwurf!, name: beispiele[art],
      knoten: { J1: [100,100], J2: [400,420] },
      auftrag: { text: 'Verdrahte den Steuer- und Lastkreis. Prüfe die drei Zustände.', muster: verdrahtung,
        start: verdrahtung.map(a => ({ ...a, nach: null })), prueffaelle }
    } };
  }

  function beispielAdern(kanten: [string, string, Punkt[]?][]): Ader[] {
    return kanten.map(([von, nach, wegpunkte], i) => ({ id: 'a' + (i + 1), von, nach, ziel: nach,
      ...(wegpunkte ? { wegpunkte } : {}) }));
  }

  function motorMinuterie(id: string): Projekt {
    let p = leer(id);
    const teile: [KatalogId, string | null, Punkt][] = [
      ['quelle', null, [66, 289]], ['sicherung', null, [66, 160]],
      ['taster', null, [175, 160]], ['taster', null, [285, 160]],
      ['treppenautomat', null, [175, 325]], ['schliesser', 'K1', [395, 160]],
      ['schuetz', null, [395, 325]], ['hauptkontakt', 'Q1', [510, 160]],
      ['motor', null, [510, 325]], ['schliesser', 'Q1', [625, 160]],
      ['lampe', null, [625, 325]], ['oeffner', 'Q1', [745, 160]], ['lampe', null, [745, 325]]
    ];
    for (const [code, bezug, punkt] of teile) p = einfuegen(p, code, bezug, punkt)!;
    const knoten: Record<string, Punkt> = {
      J1: [175, 80], J2: [285, 80], J3: [395, 80], J4: [510, 80], J5: [625, 80],
      J6: [175, 235], J7: [175, 420], J8: [395, 420], J9: [510, 420], J10: [625, 420]
    };
    const adern = beispielAdern([
      ['G1:L', 'F1:2'], ['F1:1', 'J1', [[66, 80]]],
      ['J1', 'J2'], ['J2', 'J3'], ['J3', 'J4'], ['J4', 'J5'],
      ['J1', 'S1:3'], ['J2', 'S2:3'], ['S1:4', 'J6'], ['S2:4', 'J6', [[285, 235]]],
      ['J6', 'K1:A1'], ['J3', 'K1k1:13'], ['K1k1:14', 'Q1:A1'],
      ['J4', 'Q1k1:1'], ['Q1k1:2', 'M1:U1'], ['J5', 'Q1k2:13'], ['Q1k2:14', 'P1:X1'],
      ['J5', 'Q1k3:21', [[745, 80]]], ['Q1k3:22', 'P2:X1'],
      ['G1:N', 'J7', [[66, 420]]], ['J7', 'J8'], ['J8', 'J9'], ['J9', 'J10'],
      ['K1:A2', 'J7'], ['Q1:A2', 'J8'], ['M1:U2', 'J9'], ['P1:X2', 'J10'],
      ['P2:X2', 'J10', [[745, 420]]]
    ]);
    const ruhe = { temperatur: 20, sekunden: 0, stellungen: {} };
    const taste = (id: string) => ({ ...ruhe, stellungen: { [id]: 1 } });
    const nachlauf = [taste('S1'), ruhe];
    const prueffaelle: Prueffall[] = [
      { ...ruhe, name: 'Bereitmeldung in Ruhe', signal: 'P2', aktiv: true },
      { ...taste('S1'), name: 'Taster 1 startet Motor', signal: 'M1', aktiv: true },
      { ...taste('S2'), name: 'Taster 2 startet Motor', signal: 'M1', aktiv: true },
      { ...ruhe, sekunden: 15, schritte: nachlauf, name: 'Betrieb im Nachlauf', signal: 'P1', aktiv: true },
      { ...ruhe, sekunden: 30, schritte: nachlauf, name: 'Motor nach 30 s aus', signal: 'M1', aktiv: false },
      { ...ruhe, sekunden: 30, schritte: nachlauf, name: 'Bereitmeldung kehrt zurück', signal: 'P2', aktiv: true }
    ];
    const abschnitte: Record<string, string> = { F1: 'Versorgung', S1: 'Steuerung', Q1k1: 'Motor', Q1k2: 'Meldungen' };
    return { ...p, adern, entwurf: { ...p.entwurf!, name: beispiele.motorMinuterie, knoten,
      teile: p.entwurf!.teile.map(t => abschnitte[t.id] ? { ...t, abschnitt: abschnitte[t.id]! } : t),
      front: { G1:[40,85], F1:[190,85], S1:[340,85], S2:[490,85], K1:[640,85],
        Q1:[42,275], M1:[300,275], P1:[458,275], P2:[625,275] },
      namen: { ...p.entwurf!.namen, K1: 'Minuterie', P1: 'Betrieb', P2: 'Bereit' },
      auftrag: { text: 'Drücke S1 oder S2. Verfolge den Strom über K1 und Q1 zum Motor M1. Beobachte die Betriebslampe P1 und die Bereitlampe P2 beim Loslassen und nach 30 Sekunden.',
        muster: adern, start: adern.filter(a => !['a8', 'a10', 'a13', 'a15', 'a17', 'a19'].includes(a.id)), prueffaelle,
        fehlersuche: { ader: 'a10', text: 'S1 startet den Motor, S2 reagiert nicht. Finde die unterbrochene Ader.',
          schritte: [
            { art: 'messen', von: 'S2:3', nach: 'G1:N', hinweis: 'Prüfe, ob an S2 die Steuerspannung anliegt.' },
            { art: 'durchgang', von: 'S2:4', nach: 'J6', hinweis: 'Schalte die Versorgung aus und prüfe die Verbindung vom Tasterausgang zum Knoten J6.' }
          ] } }
    } };
  }

  function drehstromBeispiel(id: string, art: 'stern' | 'dreieck'): Projekt {
    let p = einfuegen(leer(id), 'drehstromquelle', null, [345, 105])!;
    p = einfuegen(p, 'motorbrett', null, [345, 313])!;
    const zufuhr = beispielAdern([
      ['G1:L1', 'M1:U1', [[291, 175], [285, 175]]],
      ['G1:L2', 'M1:V1', [[318, 194], [330, 194]]],
      ['G1:L3', 'M1:W1', [[345, 215], [375, 215]]],
      ['G1:PE', 'M1:PE', [[399, 160], [455, 160], [455, 405], [285, 405]]],
      ...(art === 'stern' ? [['M1:W2', 'M1:U2'], ['M1:U2', 'M1:V2']] : [
        ['M1:U1', 'M1:W2', [[268, 245], [268, 385], [315, 385]]],
        ['M1:V1', 'M1:U2', [[332, 242], [343, 242], [343, 380], [360, 380]]],
        ['M1:W1', 'M1:V2', [[388, 247], [430, 247], [430, 385], [405, 385]]]
      ]) as [string, string, Punkt[]?][]
    ]);
    const text = art === 'stern' ? 'Verbinde W2, U2 und V2. Miss danach die Spannung an einer Wicklung.'
      : 'Verbinde U1 mit W2, V1 mit U2 und W1 mit V2. Miss danach die Spannung an einer Wicklung.';
    return { ...p, adern: zufuhr, entwurf: { ...p.entwurf!, name: beispiele[art],
      plan: { marken: [] }, auftrag: { text, muster: zufuhr, start: zufuhr.slice(0, 4),
        prueffaelle: [{ name: 'Drei Wicklungen bestromt', signal: 'M1', aktiv: true, temperatur: 20, sekunden: 0, stellungen: {},
          bruecken: art === 'stern' ? 'Stern' : 'Dreieck' }],
        ...(art === 'stern' ? { fehlersuche: { ader: 'a2', text: 'Der Motor erhält nicht alle drei Aussenleiter. Finde die Unterbrechung.', schritte: [
          { art: 'messen', von: 'G1:L1', nach: 'G1:L2', hinweis: 'Prüfe die Versorgung zwischen L1 und L2.' },
          { art: 'durchgang', von: 'G1:L2', nach: 'M1:V1', hinweis: 'Schalte die Versorgung aus und prüfe den Weg von L2 zur Motorklemme V1.' }
        ] } } : {})
      } } };
  }

  // Motor am Netz über Leitungsschutz F1 und Motorschutz Q1 (Etappe 6, Punkt 25): der Fehlerfall braucht beide Geräte.
  function motorSchutzBeispiel(id: string): Projekt {
    let p = einfuegen(leer(id), 'quelle', null, [100, 250])!;
    p = einfuegen(p, 'leitungsschutz', null, [250, 145])!;
    p = einfuegen(p, 'motorschutz', null, [400, 145])!;
    p = einfuegen(p, 'motor', null, [570, 265])!;
    const adern = beispielAdern([
      ['G1:L', 'F1:1'], ['F1:2', 'Q1:1'], ['Q1:2', 'M1:U1'], ['M1:U2', 'G1:N']
    ]);
    return { ...p, adern, entwurf: { ...p.entwurf!, name: beispiele.motorSchutz,
      auftrag: { text: 'Der Motor liegt am Netz über den Leitungsschutz F1 und den Motorschutz Q1. Löse einen Fehlerfall aus, wenn du möchtest, und beobachte, welches Gerät auslöst.', muster: adern,
        start: adern.map(a => ({ ...a, nach: null })),
        prueffaelle: [{ temperatur: 20, sekunden: 0, stellungen: {}, name: 'Motor läuft am Netz', signal: 'M1', aktiv: true }] } } };
  }

  /* Übungsreihe 1 (Plan-Punkt 38): eine Lampe, ein Ausschalter. Der einfachste
     Kreis mit einem Schalter in der Leitung; die Lampe hat keine Schutzleiter-
     klemme im Katalog, deshalb führt kein PE-Draht. */
  function ausschaltungBeispiel(id: string): Projekt {
    let p = einfuegen(leer(id), 'quelle', null, [100, 250])!;
    p = einfuegen(p, 'schalter', null, [250, 145])!;
    p = einfuegen(p, 'lampe', null, [570, 265])!;
    const adern = beispielAdern([
      ['G1:L', 'S1:1'], ['S1:2', 'P1:X1'], ['P1:X2', 'G1:N']
    ]);
    const ruhe = { temperatur: 20, sekunden: 0, stellungen: {} };
    const taste = (id: string) => ({ ...ruhe, stellungen: { [id]: 1 } });
    const prueffaelle: Prueffall[] = [
      { ...ruhe, name: 'Ausschalter aus: Lampe dunkel', signal: 'P1', aktiv: false },
      { ...taste('S1'), name: 'Ausschalter ein: Lampe leuchtet', signal: 'P1', aktiv: true }
    ];
    return { ...p, adern, entwurf: { ...p.entwurf!, name: beispiele.ausschaltung,
      auftrag: { text: 'Verbinde den Ausschalter S1 so in die Zuleitung, dass er die Lampe schaltet. Prüfe die Lampe in beiden Stellungen.',
        muster: adern, start: adern.map(a => ({ ...a, nach: null })), prueffaelle } } };
  }

  /* Übungsreihe 2: zwei Wechselschalter, eine Lampe. Gleiche Stellung auf
     beiden Schaltern lässt die Lampe leuchten, eine verschiedene nicht. */
  function wechselBeispiel(id: string): Projekt {
    let p = einfuegen(leer(id), 'quelle', null, [100, 250])!;
    p = einfuegen(p, 'wechsler', null, [230, 145])!;
    p = einfuegen(p, 'wechsler', null, [420, 145])!;
    p = einfuegen(p, 'lampe', null, [600, 265])!;
    const adern = beispielAdern([
      ['G1:L', 'S1:3'], ['S1:1', 'S2:1'], ['S1:2', 'S2:2'], ['S2:3', 'P1:X1'], ['P1:X2', 'G1:N']
    ]);
    const stand = (s1: number, s2: number) => ({ temperatur: 20, sekunden: 0, stellungen: { S1: s1, S2: s2 } });
    const prueffaelle: Prueffall[] = [
      { ...stand(0, 0), name: 'Beide Schalter in Ausgangslage: Lampe leuchtet', signal: 'P1', aktiv: true },
      { ...stand(1, 0), name: 'Ein Schalter umgelegt: Lampe dunkel', signal: 'P1', aktiv: false },
      { ...stand(0, 1), name: 'Anderer Schalter umgelegt: Lampe dunkel', signal: 'P1', aktiv: false },
      { ...stand(1, 1), name: 'Beide umgelegt: Lampe leuchtet wieder', signal: 'P1', aktiv: true }
    ];
    return { ...p, adern, entwurf: { ...p.entwurf!, name: beispiele.wechsel,
      auftrag: { text: 'Verbinde die beiden Wechselschalter S1 und S2 mit der Lampe. Lege beide Schalter um und prüfe die Lampe nach jedem Schritt.',
        muster: adern, start: adern.map(a => ({ ...a, nach: null })), prueffaelle } } };
  }

  /* Übungsreihe 3: Schütz mit Selbsthaltung. Der Öffner AUS unterbricht den
     Haltestrom, der Schliesser EIN startet. Der Hilfskontakt 13–14 liegt
     parallel zum EIN-Taster, damit das Schütz nach dem Loslassen angezogen
     bleibt. Der Hauptkontakt (1–2) schaltet die Lampe. */
  function selbsthaltungBeispiel(id: string): Projekt {
    let p = einfuegen(leer(id), 'quelle', null, [100, 250])!;
    p = einfuegen(p, 'tasteroeffner', null, [250, 145])!;
    p = einfuegen(p, 'taster', null, [360, 145])!;
    p = einfuegen(p, 'schuetz', null, [360, 330])!;
    p = einfuegen(p, 'schliesser', 'Q1', [480, 145])!;
    p = einfuegen(p, 'hauptkontakt', 'Q1', [600, 145])!;
    p = einfuegen(p, 'lampe', null, [600, 330])!;
    const adern = beispielAdern([
      ['G1:L', 'J1'], ['J1', 'S1:1'], ['J1', 'Q1k2:1'],
      ['S1:2', 'J2'], ['J2', 'S2:3'], ['J2', 'Q1k1:13'],
      ['S2:4', 'J3'], ['Q1k1:14', 'J3'], ['J3', 'Q1:A1'],
      ['Q1:A2', 'G1:N'], ['Q1k2:2', 'P1:X1'], ['P1:X2', 'G1:N']
    ]);
    const knoten: Record<string, Punkt> = { J1: [90, 120], J2: [250, 210], J3: [360, 230] };
    const ruhe = { temperatur: 20, sekunden: 0, stellungen: {} };
    const taste = (id: string) => ({ ...ruhe, stellungen: { [id]: 1 } });
    const prueffaelle: Prueffall[] = [
      { ...ruhe, name: 'Ruhelage: Schütz aus, Lampe dunkel', signal: 'P1', aktiv: false },
      { ...taste('S2'), name: 'EIN gedrückt: Schütz zieht an', signal: 'Q1', aktiv: true },
      { ...ruhe, name: 'EIN losgelassen: Schütz hält sich', signal: 'Q1', aktiv: true, schritte: [taste('S2'), ruhe] },
      { ...ruhe, name: 'EIN losgelassen: Lampe leuchtet', signal: 'P1', aktiv: true, schritte: [taste('S2'), ruhe] },
      { ...taste('S1'), name: 'AUS gedrückt: Schütz fällt ab', signal: 'Q1', aktiv: false, schritte: [taste('S2'), ruhe] },
      { ...taste('S1'), name: 'AUS gedrückt: Lampe dunkel', signal: 'P1', aktiv: false, schritte: [taste('S2'), ruhe] }
    ];
    return { ...p, adern, entwurf: { ...p.entwurf!, name: beispiele.selbsthaltung, knoten,
      namen: { ...p.entwurf!.namen, S1: 'AUS', S2: 'EIN', Q1: 'Schütz', P1: 'Lampe' },
      auftrag: { text: 'Verdrahte EIN (Schliesser) und AUS (Öffner) so, dass das Schütz nach dem Loslassen von EIN angezogen bleibt. Der Hilfskontakt 13–14 liegt parallel zu EIN. Prüfe Halten und Abfallen über AUS.',
        muster: adern, start: adern.map(a => ({ ...a, nach: null })), prueffaelle } } };
  }

  function motorschutzBeispiel(id: string): Projekt {
    const basis = drehstromBeispiel(id, 'stern');
    const p = einfuegen(basis, 'motorschutz3', null, [318, 207])!;
    const adern = beispielAdern([
      ['G1:L1', 'Q1:1'], ['G1:L2', 'Q1:3'], ['G1:L3', 'Q1:5'],
      ['Q1:2', 'M1:U1'], ['Q1:4', 'M1:V1'], ['Q1:6', 'M1:W1'],
      ['G1:PE', 'M1:PE', [[399, 160], [455, 160], [455, 405], [285, 405]]],
      ['M1:W2', 'M1:U2'], ['M1:U2', 'M1:V2']
    ]);
    return { ...p, adern, entwurf: { ...p.entwurf!, name: beispiele.motorschutz,
      auftrag: {
        text: 'Miss den Strom in L1, L2 und L3. Stelle am simulierten Motorschutzschalter Q1 eine tiefere Schwelle ein und beobachte, welche Leiter abgeschaltet werden. Stelle danach wieder 4 A ein und setze Q1 zurück.',
        muster: adern, start: adern.filter(a => !['a4', 'a5', 'a6'].includes(a.id)),
        prueffaelle: [{ name: 'Motor läuft nach Rückstellung im Stern', temperatur: 20,
          sekunden: 0, stellungen: {}, signal: 'M1', aktiv: true, bruecken: 'Stern' }]
      }
    } };
  }

  function verteilungBeispiel(id: string): Projekt {
    let p = leer(id);
    const teile: [KatalogId, Punkt][] = [
      ['drehstromquelle', [100, 112]], ['fi', [255, 150]], ['sicherung', [390, 140]],
      ['lampe', [590, 196]], ['schalter', [500, 251]], ['schalter', [675, 251]],
      ['widerstand', [500, 365]], ['widerstand', [675, 365]]
    ];
    for (const [art, punkt] of teile) p = einfuegen(p, art, null, punkt)!;
    const e = p.entwurf!;
    const knoten: Record<string, Punkt> = { J1: [425, 203], J2: [425, 337], J3: [590, 434], J4: [295, 434] };
    const adern = beispielAdern([
      ['G1:L1','F1:1',[[46,72],[210,72]]], ['G1:N','F1:N',[[127,60],[285,60]]],
      ['F1:2','F2:1',[[225,204],[356,204],[356,83],[390,83]]],
      ['F2:2','J1'], ['J1','P1:X1',[[425,166]]], ['J1','J2'], ['J2','S1:1',[[453,337],[453,214],[500,214]]],
      ['J2','S2:1',[[462,337],[462,228],[675,228]]],
      ['S1:2','R1:1'], ['S2:2','R2:1'], ['R1:2','J3',[[500,434]]], ['P1:X2','J3'],
      ['J3','J4'], ['J4','F1:N2'], ['R2:2','G1:PE',[[675,455],[154,455]]]
    ]);
    return { ...p, adern, entwurf: { ...e, knoten, name: beispiele.verteilung,
      namen: { ...e.namen, S1: 'Überlast zuschalten', S2: 'Fehlerstrom zuschalten', R1: 'Überlastzweig', R2: 'Ableitpfad zu PE' },
      teile: e.teile.map(t => t.id === 'R1' ? { ...t, werte: { R: 12 } }
        : t.id === 'R2' ? { ...t, werte: { R: 3300 } } : t.id === 'P1' ? { ...t, werte: { Un: 230 } } : t) } };
  }

  const fehlerAktiv = (p: Projekt) => p.entwurf?.lernkopie ? p.entwurf.auftrag?.fehlersuche : undefined;
  const fehlendeBauteile = (p: Projekt) => p.entwurf?.lernkopie && !fehlerAktiv(p)
    ? (p.entwurf.auftrag?.freieBauteile ?? []).filter(id => !p.entwurf!.eingesetzt?.includes(id)) : [];
  // Die Fehlerstelle wirkt nur in der Simulation; die gezeichneten Adern bleiben unverändert.
  const fehlerAdern = (adern: Ader[], fehler: Fehlersuche): Ader[] => {
    const art = fehler.art ?? 'unterbrochen';
    // Ein Kontakt schliesst nie, wenn die Ader an seiner Klemme keinen Strom führt.
    if (art === 'kontakt') return adern.filter(a => a.von !== fehler.kontakt && a.nach !== fehler.kontakt);
    if (art === 'vertauscht' && fehler.tausch) {
      const [ersteId, zweiteId] = fehler.tausch;
      const erste = adern.find(a => a.id === ersteId), zweite = adern.find(a => a.id === zweiteId);
      const nachErste = erste?.nach, nachZweite = zweite?.nach;
      if (!nachErste || !nachZweite) return adern;
      return adern.map(a => a.id === ersteId ? { ...a, nach: nachZweite, ziel: nachZweite }
        : a.id === zweiteId ? { ...a, nach: nachErste, ziel: nachErste } : a);
    }
    return adern.filter(a => a.id !== fehler.ader);
  };
  const fehlerStellen = (fall: Fehlersuche | undefined): string[] => !fall ? []
    : fall.art === 'vertauscht' ? [...(fall.tausch ?? [])]
      : fall.art === 'kontakt' ? (fall.kontakt ? [fall.kontakt] : []) : [fall.ader];
  // Klemmen von Geräten, die einen Kontakt schalten. Vorlage für die Auswahl bei 'kontakt'.
  const kontaktPins = (p: Projekt): string[] => (p.entwurf?.teile ?? [])
    .flatMap(t => Stromfluss.stellungenVon(t.zeichen).length ? t.klemmen.map(nr => t.id + ':' + nr) : []);
  const wirksameAdern = (p: Projekt): Ader[] => {
    const fehler = fehlerAktiv(p);
    if (fehler) return fehlerAdern(p.adern, fehler);
    const fehlend = new Set(fehlendeBauteile(p));
    if (!fehlend.size) return p.adern;
    const pins = new Set(p.entwurf!.teile.filter(t => fehlend.has(t.bmk)).flatMap(t => t.klemmen.map(nr => t.id + ':' + nr)));
    return p.adern.filter(a => !pins.has(a.von) && !(a.nach && pins.has(a.nach)));
  };

  function amperemeterEinsetzen(projekt: Projekt, ader: Ader, punkt: Punkt): Projekt | null {
    if (!ader.nach) return null;
    const neu = einfuegen(projekt, 'amperemeter', null, punkt);
    if (!neu) return null;
    const id = neu.entwurf!.teile.at(-1)!.id;
    return { ...neu, adern: neu.adern.map(a => a.id === ader.id
      ? { ...a, nach: id + ':+', ziel: id + ':+', wegpunkte: [] } : a)
      .concat({ id: naechsteAder(projekt), von: id + ':−', nach: ader.nach, ziel: ader.nach,
        ...(ader.farbe ? { farbe: ader.farbe } : {}), ...(ader.kennzeichen === undefined ? {} : { kennzeichen: ader.kennzeichen }) }) };
  }

  const aderHochstand = (p: Projekt): number =>
    p.adern.reduce((maximum, a) => Math.max(maximum, Number(a.id.slice(1))), p.letzteAdernummer ?? 0);
  const naechsteAder = (projekt: Projekt): string => 'a' + (aderHochstand(projekt) + 1);

  // Klemmenleisten: Reihenklemmen mit gleichem Leistennamen bilden eine Leiste (ohne Feld: die BMK).
  // Die Klemmennummer bestimmt die Reihenfolge; Pin-IDs (<teil>:<anschluss>) bleiben unverändert.
  const leistenName = (t: Teil): string => t.leiste ?? t.bmk;
  function klemmenLeisten(projekt: Projekt): { name: string; klemmen: Teil[] }[] {
    const gruppen = new Map<string, Teil[]>();
    for (const t of projekt.entwurf?.teile ?? []) {
      if (t.katalog !== 'reihenklemme') continue;
      gruppen.set(leistenName(t), [...(gruppen.get(leistenName(t)) ?? []), t]);
    }
    const reihe = (t: Teil) => t.klemmennummer ?? Number.MAX_SAFE_INTEGER;
    return [...gruppen].map(([name, klemmen]) => ({ name,
      klemmen: klemmen.map((t, i) => ({ t, i })).sort((a, b) => reihe(a.t) - reihe(b.t) || a.i - b.i).map(({ t }) => t) }));
  }
  function klemmenNummern(projekt: Projekt, reihe: string[]): Projekt | null {
    const e = projekt.entwurf;
    if (!e || e.lernkopie) return null;
    const nummer = new Map(reihe.map((id, i) => [id, i + 1]));
    return { ...projekt, entwurf: { ...e, teile: e.teile.map(t => nummer.has(t.id) ? { ...t, klemmennummer: nummer.get(t.id)! } : t) } };
  }
  // Nummeriert alle Klemmen einer Leiste fortlaufend 1, 2, 3 … in der aktuellen Reihenfolge.
  function klemmenNummerieren(projekt: Projekt, leiste: string): Projekt | null {
    const gruppe = klemmenLeisten(projekt).find(g => g.name === leiste);
    return gruppe ? klemmenNummern(projekt, gruppe.klemmen.map(t => t.id)) : null;
  }
  // Tauscht die Klemme mit ihrer Nachbarin; die Nummern folgen der neuen Reihenfolge.
  function klemmeVerschieben(projekt: Projekt, id: string, richtung: -1 | 1): Projekt | null {
    const gruppe = klemmenLeisten(projekt).find(g => g.klemmen.some(t => t.id === id));
    if (!gruppe) return null;
    const reihe = gruppe.klemmen.map(t => t.id);
    const i = reihe.indexOf(id), j = i + richtung;
    if (j < 0 || j >= reihe.length) return null;
    [reihe[i], reihe[j]] = [reihe[j]!, reihe[i]!];
    return klemmenNummern(projekt, reihe);
  }
  function klemmeLeisteSetzen(projekt: Projekt, id: string, name: string): Projekt | null {
    const e = projekt.entwurf;
    const t = e?.teile.find(k => k.id === id);
    const neu = name.trim();
    if (!e || e.lernkopie || !t || t.katalog !== 'reihenklemme' || !neu || neu.length > 12) return null;
    return { ...projekt, entwurf: { ...e, teile: e.teile.map(k => k.id !== id ? k : neu === k.bmk ? (({ leiste: _alt, ...rest }) => rest)(k) : { ...k, leiste: neu }) } };
  }
  // Eine Brücke verbindet Anschluss 1 mit Anschluss 1 der nächsten Klemme derselben Leiste. Sie ist eine
  // normale Ader mit bruecke: true, daher rechnet die Simulation sie als Verbindung. Ein zweiter Aufruf löst sie.
  function klemmeBruecke(projekt: Projekt, id: string): Projekt | null {
    const gruppe = klemmenLeisten(projekt).find(g => g.klemmen.some(t => t.id === id));
    if (!gruppe) return null;
    const pin = id + ':1';
    const vorhanden = projekt.adern.find(a => a.bruecke && (a.von === pin || a.nach === pin));
    if (vorhanden) return { ...projekt, adern: projekt.adern.filter(a => a !== vorhanden) };
    const naechste = gruppe.klemmen[gruppe.klemmen.findIndex(t => t.id === id) + 1];
    if (!naechste) return null;
    const ziel = naechste.id + ':1';
    if (projekt.adern.some(a => (a.von === pin && a.nach === ziel) || (a.von === ziel && a.nach === pin))) return null;
    return { ...projekt, adern: projekt.adern.concat({ id: naechsteAder(projekt), von: pin, nach: ziel, ziel, bruecke: true }) };
  }

  function abzweigen(projekt: Projekt, punkt: Punkt, aderId: string | null): { projekt: Projekt; id: string } | null {
    const entwurf = projekt.entwurf;
    if (!entwurf || entwurf.lernkopie) return null;
    const id = nummer('J', name => Object.hasOwn(entwurf.knoten, name));
    const a = projekt.adern.find(w => w.id === aderId);
    const adern = a?.nach
      ? projekt.adern.map(w => w.id === a.id ? { ...w, nach: id, ziel: id, wegpunkte: [] } : w)
        .concat({ id: naechsteAder(projekt), von: id, nach: a.nach, ziel: a.nach,
          ...(a.farbe ? { farbe: a.farbe } : {}), ...(a.kennzeichen === undefined ? {} : { kennzeichen: a.kennzeichen }) })
      : projekt.adern;
    return { id, projekt: { ...projekt, adern, entwurf: { ...entwurf, knoten: { ...entwurf.knoten, [id]: punkt } } } };
  }

  function entfernen(projekt: Projekt, id: string, istKnoten: boolean): Projekt | null {
    const e = projekt.entwurf;
    if (!e || e.lernkopie) return null;
    const gruppe = e.teile.find(t => t.id === id)?.bmk;
    const spule = e.teile.some(t => t.id === id && t.zeichen.startsWith('spule'));
    const teilIds = new Set(e.teile.filter(t => t.id === id || (spule && t.bmk === gruppe)).map(t => t.id));
    const teile = istKnoten ? e.teile : e.teile.filter(t => !teilIds.has(t.id));
    const gruppen = new Set(teile.map(t => t.bmk));
    const ausGruppe = gruppe != null && !gruppen.has(gruppe);
    const bleibt = (pin: string) => istKnoten ? pin !== id : !teilIds.has(pin.split(':')[0]!);
    const adernFiltern = (adern: Ader[]) => adern.filter(a => bleibt(a.von) && bleibt(a.ziel) && (!a.nach || bleibt(a.nach)));
    const ortFiltern = (o: Record<string, Punkt>) => Object.fromEntries(Object.entries(o).filter(([key]) => gruppen.has(key)));
    const knoten = Object.fromEntries(Object.entries(e.knoten).filter(([key]) => !istKnoten || key !== id));
    const gueltigeFaelle = faelleVon(e.auftrag).filter(fall => !(ausGruppe && fall.signal === gruppe)
      && !teilIds.has(fall.signal) && [...(fall.schritte ?? []), fall]
        .every(schritt => Object.keys(schritt.stellungen).every(key => !teilIds.has(key))));
    const diagnose = e.auftrag?.fehlersuche;
    const fehlerAdernNeu = diagnose ? adernFiltern(diagnose.adern ?? e.auftrag?.muster ?? projekt.adern) : [];
    const fehlerBleibt = !!diagnose && fehlerAdernNeu.some(a => a.id === diagnose.ader)
      && diagnose.schritte.every(s => bleibt(s.von) && bleibt(s.nach))
      && (diagnose.art !== 'vertauscht' || (diagnose.tausch ?? []).every(id => fehlerAdernNeu.some(a => a.id === id && a.nach)))
      && (diagnose.art !== 'kontakt' || (!!diagnose.kontakt && bleibt(diagnose.kontakt)));
    const auftrag = e.auftrag ? { text: e.auftrag.text,
      ...(fehlerBleibt && diagnose ? { fehlersuche: { ...diagnose, adern: fehlerAdernNeu } } : {}),
      ...(e.auftrag.muster ? { muster: adernFiltern(e.auftrag.muster) } : {}),
      ...(e.auftrag.start ? { start: adernFiltern(e.auftrag.start) } : {}),
      ...(e.auftrag.freieBauteile ? { freieBauteile: e.auftrag.freieBauteile.filter(id => gruppen.has(id)) } : {}),
      ...(e.auftrag.ohneBeschriftung ? { ohneBeschriftung: e.auftrag.ohneBeschriftung.filter(id => gruppen.has(id)) } : {}),
      ...(gueltigeFaelle.length ? { prueffaelle: gueltigeFaelle } : {})
    } : undefined;
    return { ...projekt, adern: adernFiltern(projekt.adern), orte: ortFiltern(projekt.orte),
      kabel: projekt.kabel.filter(k => gruppen.has(k.von) && gruppen.has(k.nach)),
      entwurf: { ...e, teile, knoten, front: ortFiltern(e.front),
        namen: Object.fromEntries(Object.entries(e.namen).filter(([key]) => gruppen.has(key))),
        ...(auftrag ? { auftrag } : {}) } };
  }

  function lernBeschriftungSetzen(p: Projekt, id: string, antwort: string): Projekt | null {
    const e = p.entwurf;
    if (!e?.lernkopie || e.diagnoseStand || !e.auftrag?.ohneBeschriftung?.includes(id)
      || typeof antwort !== 'string' || antwort.length > 45) return null;
    const werte = { ...(e.lernBeschriftungen ?? {}) };
    const text = antwort.trim();
    if (text) werte[id] = text;
    else delete werte[id];
    return { ...p, entwurf: { ...e, lernBeschriftungen: werte } };
  }

  function sichtbarerName(e: Entwurf, bmk: string): string {
    return e.lernkopie && e.auftrag?.ohneBeschriftung?.includes(bmk)
      ? e.lernBeschriftungen?.[bmk] ?? '' : e.namen[bmk] ?? bmk;
  }

  function entwurfsvorlage(projekt: Projekt): Vorlage {
    const e = projekt.entwurf!;
    const bedienung: Bedienung[] = [];
    const signale: Signal[] = [];
    const zeitRelais: Record<string, number> = {};
    for (const t of e.teile) {
      const name = sichtbarerName(e, t.bmk);
      if (t.zeichen === 'taster-schliesser' || t.zeichen === 'taster-oeffner') bedienung.push(aus(t.id, t.bmk + ' · ' + name));
      if (t.zeichen === 'ausschalter' || t.zeichen === 'positionsschalter') bedienung.push(aus(t.id, t.bmk + ' · ' + name, 'schalter'));
      if (t.zeichen === 'ch-schema3') bedienung.push(aus(t.id, t.bmk + ' · ' + name, 'wahl'));
      if (t.zeichen === 'wahlschalter') bedienung.push({ ...aus(t.id, t.bmk + ' · ' + name, 'wahl'), stufen: 3 });
      if (t.zeichen.startsWith('spule')) signale.push(melder(t.bmk, t.bmk + ' · ' + name, 'relais'));
      if (t.zeichen === 'spule-anzugsverzoegert') zeitRelais[t.bmk] = t.werte?.dauer ?? 180;
      if (t.katalog === 'treppenautomat') zeitRelais[t.bmk] = t.werte?.dauer ?? 30;
      if (t.katalog === 'motor' || t.katalog === 'motorbrett') signale.push(melder(t.id, t.bmk + ' · ' + name, 'motor'));
      if (t.zeichen === 'lampe' || t.zeichen === 'hupe') signale.push(melder(t.id, t.bmk + ' · ' + name, t.zeichen));
      if (t.zeichen === 'klingel') signale.push(melder(t.id, t.bmk + ' · ' + name, t.katalog === 'summer' ? 'summer' : 'glocke'));
    }
    return {
      titel: e.name, kapitel: e.lernkopie ? 'Lernkopie' : 'Eigene Übung',
      beschreibung: e.lernkopie ? e.auftrag?.text ?? '' : '',
      spannungen: e.teile.some(t => t.katalog === 'drehstromquelle') ? 'Drehstrom · 3 × 400/230 V' : 'Schaltung · Wechselspannung', temperatur: e.teile.some(t => t.zeichen === 'temperaturfuehler'), zeitRelais,
      // Nur die Lernantwort, nie den verborgenen Sollnamen in die Ansicht geben.
      geraete: Object.fromEntries(Object.keys(e.namen).map(bmk => [bmk, sichtbarerName(e, bmk)])),
      teile: e.teile, knoten: e.knoten, orte: projekt.orte, kabel: projekt.kabel,
      adern: [], muster: e.lernkopie ? e.auftrag?.muster ?? [] : [],
      raeume: e.raeume, bedienung, signale, fehler: ''
    };
  }

  const vorlagen = { zeit, alarm, besuch, ruf };
  const codes = Object.keys(vorlagen) as Aufgabe[];
  const istAufgabe = (code: unknown): code is Aufgabe => typeof code === 'string' && Object.hasOwn(vorlagen, code);
  const vorlagenCode = (p: Projekt): Aufgabe => istAufgabe(p.aufgabe) ? p.aufgabe : 'alarm';
  const aufgabeVon = (projekt: Projekt): VorlageCode => projekt.aufgabe ?? 'alarm';
  const istModus = (code: unknown): code is VorlageCode => code === 'eigen' || istAufgabe(code);

  function fuer(aufgabe: VorlageCode, vorlage: Vorlage) {
    const { geraete, teile, knoten } = vorlage;
    const fabrik = (id: string, art: Projekt['art']): Projekt => ({
      id, aufgabe, art,
      adern: vorlage.adern.map(([von, ziel], i) => {
        const fehler = art === 'fehler' && ziel === vorlage.fehler;
        return { id: 'a' + (i + 1), von, nach: art === 'uebung' || fehler ? null : ziel, ziel, ...(fehler ? { abgezogen: true } : {}) };
      }),
      orte: structuredClone(vorlage.orte), kabel: art !== 'uebung' ? structuredClone(vorlage.kabel) : []
    });
    const pinTeile = new Map(teile.flatMap(teil =>
      teil.klemmen.map(nr => [teil.id + ':' + nr, teil] as const)));
    // Etappe 6, Punkt 17: Stromkreis je Teil. `Teil.kreis` überschreibt die Automatik. Eine Ader gehört
    // zum Hauptstromkreis, wenn alle Teile an ihr dazu gehören (ohne Teil, etwa am Knoten, zählt sie als beides).
    const kreisKarte = (adernListe: Ader[]): Map<string, Kreis> => {
      const karte = new Map<string, Kreis | 'offen'>();
      for (const t of teile) {
        const art = benutzbar(t);
        karte.set(t.id, t.kreis ?? (art === undefined ? 'steuer' : kreisGrund[art] ?? 'offen'));
      }
      let geaendert = true;
      while (geaendert) {
        geaendert = false;
        for (const a of adernListe) {
          if (!a.nach) continue;
          const x = pinTeile.get(a.von), y = pinTeile.get(a.nach);
          if (!x || !y || x.id === y.id) continue;
          for (const [offen, anker] of [[x, y], [y, x]] as const) {
            if (karte.get(offen.id) === 'offen' && karte.get(anker.id) === 'haupt') {
              karte.set(offen.id, 'haupt');
              geaendert = true;
            }
          }
        }
      }
      return new Map([...karte].map(([id, k]) => [id, k === 'offen' ? 'steuer' : k] as const));
    };
    const kreisVonAder = (a: Ader, karte: Map<string, Kreis>): Kreis => {
      const kreise = [a.von, a.nach].flatMap(pin => {
        const t = pin ? pinTeile.get(pin) : undefined;
        return t ? [karte.get(t.id) ?? 'steuer'] : [];
      });
      if (kreise.length && kreise.every(k => k === 'haupt')) return 'haupt';
      if (kreise.length && kreise.every(k => k === 'steuer')) return 'steuer';
      return 'beide';
    };
    const kreisZeigt = (kreis: Kreis, filter: 'alles' | 'haupt' | 'steuer'): boolean =>
      filter === 'alles' || kreis === 'beide' || kreis === filter;
    const pinNamen = (pin: string): string => {
      const teil = pinTeile.get(pin);
      if (!teil) return 'Knoten ' + pin.slice(1);
      let nr = pin.split(':')[1];
      if (teil.zeichen === 'temperaturfuehler') nr = nr === '1' ? '3' : '4';
      if (teil.id === 'K2Tk') nr = nr === '13' ? '7' : '8';
      if (teil.zeichen === 'wechselspannung' && teil.id === quelle) nr = nr === 'L' ? teil.werte?.U + ' V~' : '0 V';
      return teil.bmk + ':' + (teil.beschriftungen?.[pin.split(':')[1]!] ?? nr);
    };
    const pinKoordinaten = (pin: string): Punkt => {
      const teil = pinTeile.get(pin);
      if (!teil) return knoten[pin]!;
      const [x, y] = teil.punkt;
      const nr = pin.split(':')[1];
      let dx = 0;
      let dy = nr === teil.klemmen[0] ? -30 : 30;
      if (teil.zeichen === 'transformator') {
        dx = nr?.startsWith('1') ? -15 : 15;
        dy = nr?.endsWith('U') ? -35 : 35;
      }
      if (teil.zeichen === 'ch-schema3') {
        dx = nr === '3' ? 0 : nr === '1' ? -20 : 20;
        dy = nr === '3' ? 30 : -30;
      }
      if (teil.katalog === 'drehstromquelle') {
        dx = (teil.klemmen.indexOf(nr!) - 2) * 27;
        dy = 38;
      }
      if (teil.katalog === 'motorbrett') {
        const xWerte = [-60, -15, 30, -30, 15, 60, -60];
        const i = teil.klemmen.indexOf(nr!);
        dx = xWerte[i] ?? 0;
        dy = i < 3 ? -47 : 47;
      }
      if (teil.zeichen === 'wahlschalter') {
        dx = nr === 'C' ? 0 : nr === '1' ? -20 : 20;
        dy = nr === 'C' ? 30 : -30;
      }
      if (teil.katalog === 'fi' || istDrehstromMotorschutz(teil)) {
        const i = teil.klemmen.indexOf(nr!);
        dx = ((i % 3) - 1) * 30;
        dy = i < 3 ? -33 : 33;
      }
      const winkel = (teil.drehung ?? 0) * Math.PI / 180;
      return [x + Math.round(dx * Math.cos(winkel) - dy * Math.sin(winkel)),
        y + Math.round(dx * Math.sin(winkel) + dy * Math.cos(winkel))];
    };
    const ende = (pin: string): [string, string] => {
      const [id, nr] = pin.split(':');
      return [id!, nr ?? '1'];
    };
    const stromPlan = (projekt: Projekt, versorgt = true) => ({
      teile: [
        ...teile.map(t => ({ ...t, x: t.punkt[0], y: t.punkt[1], drehung: t.drehung ?? 0, gespiegelt: false, nummern: {},
          werte: !versorgt && ['wechselspannung', 'drehstromquelle'].includes(t.zeichen) ? { ...t.werte, U: 0 } : t.werte })),
        ...Object.entries(knoten).map(([id, [x, y]]) => ({ id, x, y, zeichen: 'abzweigdose', drehung: 0, nummern: {} }))
      ],
      // Binding only. Display geometry belongs to its view and cannot make accidental junctions.
      leitungen: wirksameAdern(projekt).filter(a => a.nach !== null).map(a => {
        const [vonTeil, vonNr] = ende(a.von);
        const [nachTeil, nachNr] = ende(a.nach!);
        return { id: a.id, vonTeil, vonNr, nachTeil, nachNr, punkte: [] };
      })
    });

    const rechneStand = (projekt: Projekt, temperatur: number, stellungen: Record<string, number>,
      spulen: Record<string, boolean>, zeitAusgaenge?: Record<string, boolean>, versorgt = true) =>
      Stromfluss.rechne(stromPlan(projekt, versorgt), { ...stellungen,
        ...Object.fromEntries(teile.filter(t => t.zeichen === 'temperaturfuehler')
          .map(t => [t.id, Number(temperatur >= (t.werte?.T ?? grenze))]))
      }, spulen, zeitAusgaenge);
    const rechnen = (projekt: Projekt, temperatur: number, taste: boolean, spulen: Record<string, boolean>) =>
      rechneStand(projekt, temperatur, { S1: Number(taste) }, spulen);
    type Ergebnis = ReturnType<typeof rechneStand>;

    const zeitRelais = vorlage.zeitRelais ?? (vorlage.zeit ? { [vorlage.zeit.bmk]: vorlage.zeit.dauer } : {});
    const zeitAngaben = Object.entries(zeitRelais);
    const steuerungen = [
      ...zeitAngaben.map(([id, dauer]) => ({ id, dauer,
        art: teile.some(t => t.bmk === id && t.katalog === 'treppenautomat') ? 'treppe' : 'anzug' })),
      ...teile.filter(t => t.katalog === 'stromstoss').map(t => ({ id: t.bmk, dauer: 1, art: 'stoss' }))
    ];
    const zeitLaeuft = (id: string, ergebnis: Ergebnis, uhren: Record<string, number>) => {
      const steuerung = steuerungen.find(s => s.id === id);
      if (!steuerung || !ergebnis.ok || ergebnis.konvergiert === false) return false;
      const stand = uhren[id] ?? 0;
      return steuerung.art === 'treppe' ? stand > 0 && !ergebnis.spulen[id]
        : steuerung.art === 'anzug' && !!ergebnis.spulen[id] && stand < steuerung.dauer;
    };
    const ausgaenge = (werte: Record<string, number>): Record<string, boolean> => Object.fromEntries(
      steuerungen.map(({ id, dauer, art }) => [id, art === 'treppe' ? (werte[id] ?? 0) > 0 : (werte[id] ?? 0) >= dauer]));

    function zeitTakt(projekt: Projekt, temperatur: number, stellungen: Record<string, number>,
      spulen: Record<string, boolean>, uhren: Record<string, number>, delta = 0, versorgt = true) {
      const rechne = (vorher: Record<string, boolean>, werte: Record<string, number>) =>
        rechneStand(projekt, temperatur, stellungen, vorher, steuerungen.length ? ausgaenge(werte) : undefined, versorgt);
      let ergebnis = rechne(versorgt ? spulen : {}, versorgt ? uhren : {});
      if (!steuerungen.length || !versorgt || !ergebnis.ok || ergebnis.konvergiert === false)
        return { ergebnis, uhren: {} };

      const naechste: Record<string, number> = {};
      for (const { id, dauer, art } of steuerungen) {
        const an = !!ergebnis.spulen[id];
        const alt = uhren[id] ?? 0;
        if (art === 'stoss') naechste[id] = an && !spulen[id] ? 1 - alt : alt;
        else if (art === 'treppe') naechste[id] = an ? dauer : Math.max(0, alt - Math.max(0, delta));
        else naechste[id] = an ? Math.min(dauer, alt + Math.max(0, delta)) : 0;
      }
      const alt = ausgaenge(uhren), neu = ausgaenge(naechste);
      if (steuerungen.some(({ id }) => alt[id] !== neu[id])) {
        for (let runde = 0; runde <= steuerungen.length; runde++) {
          ergebnis = rechne(ergebnis.spulen, naechste);
          const abgefallen = steuerungen.filter(({ id, art }) => art === 'anzug' && !ergebnis.spulen[id] && (naechste[id] ?? 0) > 0);
          if (!abgefallen.length) break;
          for (const { id } of abgefallen) naechste[id] = 0;
        }
      }
      return { ergebnis, uhren: naechste };
    }

    const schutzteile = teile.filter(t => t.katalog === 'fi' || t.katalog === 'sicherung' || t.katalog === 'leitungsschutz' || t.katalog === 'motorschutz' || t.katalog === 'motorschutz3');
    /* Der Motorschutzschalter erwärmt sich. Seine Zeit steht in `uhren` unter
       diesem Schlüssel und läuft nur, solange der Strom über In liegt. */
    const erwaermungSchluessel = (id: string) => 'schutz:' + id;
    function takt(projekt: Projekt, temperatur: number, stellungen: Record<string, number>,
      spulen: Record<string, boolean>, uhren: Record<string, number>, delta = 0, versorgt = true, vorher: Schutzstand = {},
      ueberlast: readonly string[] = []) {
      const schutz: Schutzstand = Object.fromEntries(schutzteile.flatMap(t => vorher[t.id] ? [[t.id, vorher[t.id]!]] : []));
      const positionen = () => ({ ...stellungen, ...Object.fromEntries(Object.keys(schutz).map(id => [id, 1])) });
      const erwaermung: Record<string, number> = {};
      let stand = zeitTakt(projekt, temperatur, positionen(), spulen, uhren, delta, versorgt);
      for (let i = 0; versorgt && stand.ergebnis.ok && stand.ergebnis.konvergiert !== false && i < schutzteile.length; i++) {
        let neu = false;
        for (const t of schutzteile) {
          if (schutz[t.id]) continue;
          const werte = Object.values(stand.ergebnis.teilwerte[t.id] ?? {});
          if (!werte.length) continue;
          const fi = t.katalog === 'fi';
          const ampere = fi ? Math.hypot(werte.reduce((s, v) => s + v.Ire, 0), werte.reduce((s, v) => s + v.Iim, 0))
            : Math.max(...werte.map(v => v.Ibetrag));
          if (t.katalog === 'motorschutz' || t.katalog === 'motorschutz3') {
            // Ein Fehlerfall „Überlast“ zählt jeden Strom als Überlast, solange der Motor läuft (Punkt 25).
            const dreipolig = istDrehstromMotorschutz(t);
            const inenn = t.werte?.In ?? (dreipolig ? 4 : 2.5);
            const verzoegerung = t.werte?.dauer ?? (dreipolig ? 0 : 5);
            const ueber = ampere > inenn || (ueberlast.includes(t.id) && ampere > schwelle);
            const zeit = ueber ? (uhren[erwaermungSchluessel(t.id)] ?? 0) + delta : 0;
            erwaermung[erwaermungSchluessel(t.id)] = zeit;
            if (ueber && zeit >= verzoegerung) {
              schutz[t.id] = { art: 'Überstrom', ampere };
              neu = true;
            }
            continue;
          }
          if (ampere > (fi ? t.werte?.Idn ?? 0.03 : t.werte?.In ?? 10)) {
            schutz[t.id] = { art: fi ? 'Fehlerstrom' : 'Überstrom', ampere };
            neu = true;
          }
        }
        if (!neu) break;
        stand = zeitTakt(projekt, temperatur, positionen(), stand.ergebnis.spulen, stand.uhren, 0, versorgt);
      }
      return { ...stand, uhren: { ...stand.uhren, ...erwaermung }, schutz };
    }

    function motorwerte(projekt: Projekt, e: Ergebnis, t: Teil) {
      const kanten = [...wirksameAdern(projekt), ...kontakte(e).filter(k => k.zu)];
      const pin = (nr: string) => t.id + ':' + nr;
      const klemmenNetze = new Map(['U1', 'V1', 'W1'].map(nr => [nr, erreichbar(pin(nr), kanten)]));
      const quellen = teile.filter(q => q.katalog === 'drehstromquelle');
      // A phase must be traceable to exactly one terminal and one source.
      // Merely detecting current in three windings is insufficient to infer direction.
      const phasen = ['L1', 'L2', 'L3'];
      const treffer = quellen.flatMap(q => phasen.flatMap(phase =>
        [...klemmenNetze].filter(([, netz]) => netz.has(q.id + ':' + phase))
          .map(([nr]) => ({ quelle: q.id, phase, nr }))));
      const einspeisung = phasen.map(phase => {
        const passend = treffer.filter(v => v.phase === phase);
        return { phase, nr: passend.length === 1 ? passend[0]!.nr : undefined };
      });
      const wicklungen = ['U', 'V', 'W'].map(nr => {
        const w = e.teilwerte[t.id]?.[nr + '1–' + nr + '2'];
        return { nr, volt: w?.Ubetrag, ampere: w?.Ibetrag };
      });
      const verbunden = (a: string, b: string) => erreichbar(pin(a), kanten).has(pin(b));
      const art = verbunden('W2','U2') && verbunden('U2','V2') ? 'Stern'
        : verbunden('U1','W2') && verbunden('V1','U2') && verbunden('W1','V2') ? 'Dreieck' : 'Offene oder andere Brücken';
      const ordnung = einspeisung.map(v => v.nr);
      const eindeutig = treffer.length === 3 && new Set(treffer.map(v => v.quelle)).size === 1
        && ordnung.every(Boolean) && new Set(ordnung).size === 3;
      const bestromt = e.ok && e.konvergiert !== false && wicklungen.every(w => (w.ampere ?? 0) > schwelle);
      // Cyclic permutations preserve direction; an odd permutation reverses it.
      // This is an instructional phase-sequence model, not a mechanical motor model.
      const phasefolge: 'rechts' | 'links' | null = eindeutig && bestromt
        ? (['U1,V1,W1', 'V1,W1,U1', 'W1,U1,V1'].includes(ordnung.join(',')) ? 'rechts' : 'links')
        : null;
      return { art, einspeisung, wicklungen, fehlt: einspeisung.find(ein => !ein.nr), phasefolge };
    }

    const signalAn = (signal: Signal, ergebnis: Ergebnis, uhren: Record<string, number>) =>
      signal.art !== 'relais' ? !!ergebnis.werte[signal.id]?.fliesst
        : steuerungen.some(s => s.id === signal.id && s.art !== 'anzug')
          ? !!ausgaenge(uhren)[signal.id] : !!ergebnis.spulen[signal.id];
    function motorBestromt(p: Projekt, e: Ergebnis, t: Teil): boolean {
      const m = motorwerte(p, e, t);
      return m.phasefolge !== null;
    }

    function schritt(projekt: Projekt, temperatur: number, stellungen: Record<string, number>,
      spulen: Record<string, boolean>, sekunden: number, delta = 0) {
      const zeitId = vorlage.zeit?.bmk;
      const stand = takt(projekt, temperatur, stellungen, spulen, zeitId ? { [zeitId]: sekunden } : {}, delta);
      return { ergebnis: stand.ergebnis, sekunden: zeitId ? stand.uhren[zeitId] ?? 0 : 0 };
    }

    function potentialLeser(projekt: Projekt, ergebnis: Ergebnis) {
      const gueltig = ergebnis.ok && ergebnis.konvergiert !== false;
      const netzVon = gueltig ? Stromfluss.netze(stromPlan(projekt)).netzVon : new Map<string, number>();
      return (pin: string) => {
        const [id, nr] = ende(pin);
        const netz = netzVon.get('k:' + id + ':' + nr);
        if (netz === undefined) return null;
        const betrag = ergebnis.spannung[netz];
        if (betrag === undefined) return null;
        return { betrag, winkel: (ergebnis.spannungWinkel[netz] ?? 0) * Math.PI / 180 };
      };
    }

    const spannung = (projekt: Projekt, ergebnis: Ergebnis, a: string, b: string): number | null => {
      const potential = potentialLeser(projekt, ergebnis);
      const v = potential(a);
      const w = potential(b);
      if (!v || !w) return null;
      return Math.hypot(v.betrag * Math.cos(v.winkel) - w.betrag * Math.cos(w.winkel),
        v.betrag * Math.sin(v.winkel) - w.betrag * Math.sin(w.winkel));
    };

    function adernMitPotential(projekt: Projekt, ergebnis: Ergebnis): Set<string> {
      const potential = potentialLeser(projekt, ergebnis);
      return new Set(projekt.adern.filter(a =>
        [a.von, a.nach].some(pin => pin && (potential(pin)?.betrag ?? 0) > schwelle)).map(a => a.id));
    }

    function kontakte(ergebnis: Ergebnis): { von: string; nach: string; zu: boolean }[] {
      return teile.flatMap(t => {
        const verhalten = Stromfluss.verhalten(t.zeichen);
        const paar = (von: string, nach: string, zu: boolean) =>
          ({ von: t.id + ':' + von, nach: t.id + ':' + nach, zu });
        if (verhalten?.art === 'leiter' && verhalten.von && verhalten.nach)
          return [paar(verhalten.von, verhalten.nach, true)];
        const stellungen = Stromfluss.stellungenVon(t.zeichen);
        const aktuelle = stellungen[ergebnis.stellungen[t.id] ?? 0]?.zu ?? [];
        const alle = new Map(stellungen.flatMap(s => s.zu).map(p => [p.join(':'), p]));
        return [...alle.values()].map(([von, nach]) => paar(von, nach,
          aktuelle.some(([a, b]) => a === von && b === nach)));
      });
    }

    const erreichbar = (start: string, kanten: { von: string; nach: string | null }[]): Set<string> => {
      const besucht = new Set([start]);
      for (const pin of besucht) {
        for (const { von, nach } of kanten) {
          if (!nach) continue;
          if (von === pin) besucht.add(nach);
          if (nach === pin) besucht.add(von);
        }
      }
      return besucht;
    };

    const durchgang = (projekt: Projekt, ergebnis: Ergebnis, a: string, b: string): boolean =>
      erreichbar(a, [...wirksameAdern(projekt), ...kontakte(ergebnis).filter(k => k.zu)]).has(b);

    // Lernprüfung der PE-Topologie, ausdrücklich keine Niederohmigkeitsmessung.
    // Schaltkontakte, Verbraucher und Quellen werden nicht als PE-Brücken verwendet.
    function schutzleiterPruefung(projekt: Projekt, ziel: string, versorgt: boolean) {
      if (versorgt) return { status: 'versorgung' as const, quellen: [] as string[] };
      const teil = pinTeile.get(ziel);
      const fehlend = new Set(fehlendeBauteile(projekt));
      if (!teil || teil.katalog !== 'motorbrett' || ziel !== teil.id + ':PE' || fehlend.has(teil.bmk))
        return { status: 'unbekannt' as const, quellen: [] as string[] };
      const quellen = teile.filter(t => (t.katalog === 'quelle' || t.katalog === 'drehstromquelle') && !fehlend.has(t.bmk));
      const pe = quellen.filter(t => t.klemmen.includes('PE')).map(t => t.id + ':PE');
      if (!pe.length) return { status: 'unbekannt' as const, quellen: [] as string[] };
      const bruecken = teile.filter(t => t.katalog === 'reihenklemme' && !fehlend.has(t.bmk))
        .map(t => ({ von: t.id + ':1', nach: t.id + ':2' }));
      const netz = erreichbar(ziel, [...wirksameAdern(projekt), ...bruecken]);
      const gefunden = pe.filter(pin => netz.has(pin));
      const fremd = [...quellen, teil].some(t => t.klemmen.some(nr => nr !== 'PE' && netz.has(t.id + ':' + nr)));
      return { status: fremd ? 'fehlverbindung' as const : gefunden.length === 1 ? 'verbunden' as const
        : gefunden.length > 1 ? 'mehrdeutig' as const : 'unterbrochen' as const, quellen: gefunden };
    }

    // Fehlerfall (Etappe 6, Punkt 25). Die Topologie fragt nach Verbindungen, nicht nach der Schalterstellung:
    // ein Schutzgerät liegt zwischen Quelle und Verbraucher, wenn der Verbraucher ohne es von der Quelle abgeschnitten ist.
    type FehlerArt = 'kurzschluss' | 'koerper' | 'ueberlast';
    type FehlerZiel = { art: FehlerArt; ziel: Geraet; schutz: string; name: string };
    type Kante = { von: string; nach: string; id?: string };
    const verbraucherArten = ['lampe', 'motor', 'horn', 'summer', 'glocke', 'widerstand'];
    const quellPins = (): string[] => teile.filter(t => ['wechselspannung', 'drehstromquelle'].includes(t.zeichen))
      .flatMap(t => t.klemmen.map(nr => t.id + ':' + nr));
    // Alle Verbindungen des Plans: Adern mit Kennung, Kontakte ohne Rücksicht auf ihre Stellung. `ohne` lässt ein Gerät weg.
    const verbindungen = (projekt: Projekt, ergebnis: Ergebnis, ohne: string | null): Kante[] => [
      ...projekt.adern.filter(a => a.nach).map(a => ({ von: a.von, nach: a.nach!, id: a.id })),
      ...kontakte(ergebnis).filter(k => k.von.split(':')[0] !== ohne).map(k => ({ von: k.von, nach: k.nach })),
    ];
    // Alle Pins, die von `starts` aus über die Kanten erreichbar sind.
    const netzVon = (starts: string[], kanten: Kante[]): Set<string> => {
      const besucht = new Set(starts);
      for (const pin of besucht) for (const k of kanten) {
        if (k.von === pin) besucht.add(k.nach);
        if (k.nach === pin) besucht.add(k.von);
      }
      return besucht;
    };
    // Die Adern auf dem kürzesten Weg von einem der Pins zu einem der Ziele.
    const wegAdern = (starts: string[], ziele: Set<string>, kanten: Kante[]): string[] => {
      const vorher = new Map<string, { pin: string; id: string | undefined }>();
      const besucht = new Set(starts);
      const schlange = [...starts];
      let ende: string | undefined = starts.find(s => ziele.has(s));
      for (let i = 0; ende === undefined && i < schlange.length; i++) {
        const pin = schlange[i]!;
        for (const k of kanten) {
          const paare: [string, string][] = [[k.von, k.nach], [k.nach, k.von]];
          for (const [von, nach] of paare) {
            if (von !== pin || besucht.has(nach)) continue;
            besucht.add(nach);
            vorher.set(nach, { pin, id: k.id });
            schlange.push(nach);
            if (ziele.has(nach)) { ende = nach; break; }
          }
          if (ende !== undefined) break;
        }
      }
      const ids: string[] = [];
      for (let p: string | undefined = ende; p !== undefined && vorher.has(p);) {
        const v = vorher.get(p)!;
        if (v.id) ids.push(v.id);
        p = v.pin;
      }
      return ids;
    };
    // Die möglichen Fehlerfälle des Plans. Nur Verbraucher, die am Netz liegen, und nur Schutzgeräte davor.
    function fehlerZiele(projekt: Projekt, ergebnis: Ergebnis): FehlerZiel[] {
      const quellen = quellPins();
      const ganz = netzVon(quellen, verbindungen(projekt, ergebnis, null));
      const vorgaben: { art: FehlerArt; katalog: string[] }[] = [
        { art: 'kurzschluss', katalog: ['sicherung', 'leitungsschutz'] },
        { art: 'koerper', katalog: ['fi'] },
        { art: 'ueberlast', katalog: ['motorschutz', 'motorschutz3'] },
      ];
      const ziele: FehlerZiel[] = [];
      for (const v of teile.filter(t => verbraucherArten.includes(benutzbar(t) ?? ''))) {
        const pins = v.klemmen.map(nr => v.id + ':' + nr);
        if (!pins.some(pin => ganz.has(pin))) continue;
        for (const { art, katalog } of vorgaben) {
          if (art === 'ueberlast' && benutzbar(v) !== 'motor') continue;
          // Das Schutzgerät, das am nächsten am Verbraucher liegt: ohne es bleibt am meisten am Netz.
          let bestes: { id: string; groesse: number } | null = null;
          for (const s of schutzteile.filter(t => katalog.includes(benutzbar(t) ?? ''))) {
            // Vor dem Gerät liegt der Verbraucher, wenn mindestens ein Anschluss ohne es vom Netz abgeschnitten ist.
            // (Der andere Anschluss kann über den Neutralleiter ohnehin am Netz liegen.)
            const ohne = netzVon(quellen, verbindungen(projekt, ergebnis, s.id));
            if (!pins.some(pin => ganz.has(pin) && !ohne.has(pin))) continue;
            if (!bestes || ohne.size > bestes.groesse) bestes = { id: s.id, groesse: ohne.size };
          }
          if (!bestes) continue;
          const name = art === 'kurzschluss' ? 'Kurzschluss an ' + v.bmk
            : art === 'koerper' ? 'Isolationsfehler (Körperschluss) an ' + v.bmk : 'Überlast an ' + v.bmk;
          ziele.push({ art, ziel: v.bmk, schutz: bestes.id, name });
        }
      }
      return ziele;
    }
    // Der betroffene Stromkreis: die Adern vom Schutzgerät zum Verbraucher und vom Verbraucher zurück zur Quelle.
    function fehlerStromkreis(projekt: Projekt, ergebnis: Ergebnis, fall: { schutz: string; ziel: Geraet }): Set<string> {
      const schutz = teile.find(t => t.id === fall.schutz);
      const ziel = teile.find(t => t.bmk === fall.ziel);
      if (!schutz || !ziel) return new Set();
      const kanten = verbindungen(projekt, ergebnis, schutz.id);
      const zielPins = new Set(ziel.klemmen.map(nr => ziel.id + ':' + nr));
      const hin = wegAdern(schutz.klemmen.map(nr => schutz.id + ':' + nr), zielPins, kanten);
      const zurueck = wegAdern([...zielPins], new Set(quellPins()), kanten);
      return new Set([...hin, ...zurueck]);
    }
    // Ein Gerät rastet an der nächsten Wand ein, wenn der Abstand höchstens 12 Einheiten beträgt.
    function anWandRasten(punkt: Punkt, wande: [Punkt, Punkt][]): Punkt | null {
      let bestes: { abstand: number; punkt: Punkt } | null = null;
      for (const [[x1, y1], [x2, y2]] of wande) {
        const dx = x2 - x1, dy = y2 - y1;
        const laenge = dx * dx + dy * dy;
        const t = laenge === 0 ? 0 : Math.max(0, Math.min(1, ((punkt[0] - x1) * dx + (punkt[1] - y1) * dy) / laenge));
        const nah: Punkt = [Math.round(x1 + t * dx), Math.round(y1 + t * dy)];
        const abstand = Math.hypot(nah[0] - punkt[0], nah[1] - punkt[1]);
        if (abstand <= 12 && (!bestes || abstand < bestes.abstand)) bestes = { abstand, punkt: nah };
      }
      return bestes?.punkt ?? null;
    }
    // Fläche eines Raums in Quadratmetern; null, solange der Grundriss nicht kalibriert ist.
    const raumFlaeche = (p: Projekt, marke: { von: Punkt; nach: Punkt }): number | null => {
      const faktor = meterProEinheit(p);
      if (faktor === null) return null;
      return Math.abs(marke.nach[0] - marke.von[0]) * Math.abs(marke.nach[1] - marke.von[1]) * faktor * faktor;
    };

    function offenerVersorgungskontakt(projekt: Projekt, ergebnis: Ergebnis, bmk: string) {
      if (!ergebnis.ok || ergebnis.konvergiert === false) return null;
      const kont = kontakte(ergebnis);
      const kanten = [...wirksameAdern(projekt), ...kont.filter(k => k.zu)];
      const anschluesse = (t: Teil) => t.klemmen.filter(nr => nr !== 'PE').map(nr => t.id + ':' + nr);
      const quellen = teile.filter(t => ['wechselspannung', 'drehstromquelle'].includes(t.zeichen)).flatMap(anschluesse);
      const vonQuelle = new Set(quellen.flatMap(pin => [...erreichbar(pin, kanten)]));
      const lastKlemmen = teile.filter(t => t.bmk === bmk).flatMap(anschluesse);
      const vonLast = new Set(lastKlemmen.flatMap(pin => [...erreichbar(pin, kanten)]));
      const unterbrochen = (last: string, quelle: string) =>
        vonLast.has(last) && !vonQuelle.has(last) && vonQuelle.has(quelle);
      return kont.find(k => !k.zu && (unterbrochen(k.von, k.nach) || unterbrochen(k.nach, k.von))) ?? null;
    }

    function diagnose(projekt: Projekt, ergebnis: Ergebnis, last: Teil) {
      if (!['spule', 'widerstand'].includes(Stromfluss.verhalten(last.zeichen)?.art ?? '')) return null;
      const pins = last.klemmen.map(nr => last.id + ':' + nr);
      if (pins.length !== 2) return null;
      const [a, b] = pins as [string, string];
      const kont = kontakte(ergebnis);
      const kanten = [...projekt.adern, ...kont.filter(k => k.zu)];
      const anLast = new Set([...erreichbar(a, kanten), ...erreichbar(b, kanten)]);
      const offen = projekt.adern.find(k => !k.nach && (anLast.has(k.ziel) || anLast.has(k.von)));
      const kontakt = kont.find(k => !k.zu && anLast.has(k.von) !== anLast.has(k.nach));
      return { pins: [a, b] as [string, string], offen, kontakt, versorgt: !!ergebnis.werte[last.id]?.fliesst };
    }

    // „Warum läuft X nicht?" (E-Etappe 4, Punkt 23): vom Verbraucher aus der erste Schaden auf dem Weg
    // zur Quelle. Reihenfolge: ausgelöstes Schutzgerät, unbelegte Klemme, lose Ader, offener Kontakt.
    // Die Kennungen in `ziele` sind Pins, Adern oder Bauteil-Kennzeichen; die Oberfläche zeigt sie.
    // Hat nichts ein Loch, kommt null zurück — dann gibt es keine Stelle zu zeigen.
    function warumOhne(projekt: Projekt, ergebnis: Ergebnis, bmk: string, ausgeloest: readonly string[]):
      { satz: string; ziele: string[] } | null {
      const verbraucher = teile.find(t => t.bmk === bmk && t.klemmen.length >= 2);
      if (!verbraucher) return null;
      const pins = verbraucher.klemmen.map(nr => verbraucher.id + ':' + nr);
      const quellen = new Set(teile.filter(t => ['wechselspannung', 'drehstromquelle'].includes(t.zeichen))
        .flatMap(t => t.klemmen.map(nr => t.id + ':' + nr)));
      const kont = kontakte(ergebnis);
      const aktiv = wirksameAdern(projekt);
      const geschlossen = [...aktiv, ...kont.filter(k => k.zu)];
      const erreicht = new Set(pins.flatMap(p => [...erreichbar(p, geschlossen)]));
      for (const id of ausgeloest) {
        const schutz = teile.find(t => t.id === id);
        if (schutz && schutz.klemmen.some(nr => erreicht.has(schutz.id + ':' + nr)))
          return { satz: schutz.bmk + ' ist ausgelöst. Setze es zurück, dann bekommt ' + bmk + ' wieder Strom.', ziele: [schutz.bmk] };
      }
      type Kante = { von: string; nach: string; zu: boolean };
      const kanten: Kante[] = [...aktiv.flatMap(a => a.nach ? [{ von: a.von, nach: a.nach, zu: true }] : []), ...kont];
      for (const p of pins) {
        const weg = erreichbar(p, geschlossen);
        if ([...weg].some(q => quellen.has(q))) continue;
        if (!projekt.adern.some(a => a.von === p || a.nach === p) && !kont.some(k => k.von === p || k.nach === p))
          return { satz: pinNamen(p) + ' ist unbelegt: an dieser Klemme hängt keine Ader.', ziele: [p] };
        const lose = projekt.adern.find(a => !a.nach && (weg.has(a.von) || weg.has(a.ziel)));
        if (lose) return { satz: 'Ader ' + lose.id.slice(1) + ' ist nicht angeschlossen: ihr loses Ende liegt bei ' + pinNamen(lose.von) + '.', ziele: [lose.id] };
        // Breitensuche mit offenen Kontakten: der Weg dorthin zeigt, wo der Strom abreisst.
        const davor = new Map<string, Kante>();
        const gesehen = new Set([p]);
        const schlange = [p];
        let treffer: string | null = null;
        for (let i = 0; i < schlange.length && treffer === null; i++) {
          const pin = schlange[i]!;
          if (quellen.has(pin)) { treffer = pin; break; }
          for (const k of kanten) {
            const weiter = k.von === pin ? k.nach : k.nach === pin ? k.von : null;
            if (!weiter || gesehen.has(weiter)) continue;
            gesehen.add(weiter);
            davor.set(weiter, k);
            schlange.push(weiter);
          }
        }
        if (treffer === null) continue;
        const weg2: Kante[] = [];
        for (let pin = treffer; pin !== p; ) {
          const k = davor.get(pin)!;
          weg2.unshift(k);
          pin = k.von === pin ? k.nach : k.von;
        }
        const offen = weg2.find(k => !k.zu);
        if (offen) {
          const bmkVon = (pin: string) => teile.find(t => t.id === pin.split(':')[0])?.bmk ?? pin.split(':')[0];
          return { satz: pinNamen(offen.von) + '–' + pinNamen(offen.nach) + ' ist offen: Kontakt von ' + bmkVon(offen.von) + ' nicht geschlossen.',
            ziele: [offen.von] };
        }
      }
      return null;
    }

    const aderstroeme = (projekt: Projekt, ergebnis: Ergebnis): Map<string, number | null> => {
      const strom = new Map<string, number | null>();
      const last = new Map<string, Punkt>();
      const addiere = (pin: string, re: number, im: number) => {
        const alt = last.get(pin) ?? [0, 0];
        last.set(pin, [alt[0] + re, alt[1] + im]);
      };
      for (const werte of Object.values(ergebnis.teilwerte)) {
        for (const w of Object.values(werte)) {
          addiere(w.teil + ':' + w.vonKlemme, w.Ire, w.Iim);
          addiere(w.teil + ':' + w.nachKlemme, -w.Ire, -w.Iim);
        }
      }
      const durchfuehrungen = kontakte(ergebnis).filter(k => k.zu
        && Stromfluss.verhalten(pinTeile.get(k.von)?.zeichen ?? '')?.art === 'leiter');
      const aktiv = wirksameAdern(projekt);
      const verbunden = [...aktiv.filter(a => a.nach !== null), ...durchfuehrungen];
      // Removing a bridge isolates one side. Its terminal currents determine the wire current.
      // An alternative ideal wire path leaves individual currents indeterminate.
      for (const a of projekt.adern) {
        if (!a.nach || !aktiv.includes(a)) { strom.set(a.id, 0); continue; }
        if (!ergebnis.ok || ergebnis.konvergiert === false) { strom.set(a.id, null); continue; }
        const seite = new Set([a.von]);
        for (const pin of seite) {
          for (const andere of verbunden) {
            if (andere === a) continue;
            if (andere.von === pin) seite.add(andere.nach!);
            if (andere.nach === pin) seite.add(andere.von);
          }
        }
        if (seite.has(a.nach)) { strom.set(a.id, null); continue; }
        let re = 0, im = 0;
        for (const pin of seite) {
          const beitrag = last.get(pin);
          if (beitrag) { re += beitrag[0]; im += beitrag[1]; }
        }
        const betrag = Math.hypot(re, im);
        strom.set(a.id, betrag < schwelle ? 0 : betrag);
      }
      return strom;
    };

    function stromweg(projekt: Projekt, ergebnis: Ergebnis, geraet: string,
      stroeme: ReadonlyMap<string, number | null>, teilId: string | null = null): Set<string> {
      if (!ergebnis.ok || ergebnis.konvergiert === false) return new Set();
      const quellen = new Set(teile.filter(t => ['wechselspannung', 'drehstromquelle'].includes(t.zeichen))
        .flatMap(t => t.klemmen.map(nr => t.id + ':' + nr)));
      type Anschluss = { pin: string; ader: string | undefined };
      const kanten = new Map<string, Anschluss[]>();
      const verbinden = (von: string, nach: string, ader?: string) => {
        const hin = kanten.get(von) ?? [];
        const her = kanten.get(nach) ?? [];
        hin.push({ pin: nach, ader });
        her.push({ pin: von, ader });
        kanten.set(von, hin);
        kanten.set(nach, her);
      };
      for (const a of projekt.adern) {
        if (a.nach && (stroeme.get(a.id) ?? 0) > schwelle) verbinden(a.von, a.nach, a.id);
      }
      kontakte(ergebnis).forEach(k => { if (k.zu) verbinden(k.von, k.nach); });

      const vonQuellen = () => {
        const besucht = new Map<string, Anschluss | null>();
        for (const pin of quellen) besucht.set(pin, null);
        for (const [pin] of besucht) {
          for (const k of kanten.get(pin) ?? []) {
            if (!besucht.has(k.pin)) besucht.set(k.pin, { pin, ader: k.ader });
          }
        }
        return besucht;
      };
      // In einer Reihenschaltung führt ein Stromweg auch durch andere Verbraucher.
      // Dazu werden nur tatsächlich stromführende Zweige des Rechenergebnisses ergänzt.
      const direkt = vonQuellen();
      for (const zweige of Object.values(ergebnis.teilwerte)) {
        for (const z of Object.values(zweige)) {
          if (Math.hypot(z.Ire, z.Iim) > schwelle) verbinden(z.teil + ':' + z.vonKlemme, z.teil + ':' + z.nachKlemme);
        }
      }
      const ueberVerbraucher = vonQuellen();
      const weg = new Set<string>();
      for (const t of teile.filter(t => t.bmk === geraet && (!teilId || t.id === teilId))) {
        for (const nr of t.klemmen) {
          const pin = t.id + ':' + nr;
          for (const k of kanten.get(pin) ?? []) if (k.ader) weg.add(k.ader);
          const route = direkt.has(pin) ? direkt : ueberVerbraucher;
          for (let schritt = route.get(pin); schritt; schritt = route.get(schritt.pin)) {
            if (schritt.ader) weg.add(schritt.ader);
          }
        }
      }
      return weg;
    }

    const istPin = (v: unknown): v is string => typeof v === 'string' && (pinTeile.has(v) || Object.hasOwn(knoten, v));
    const istGeraet = (v: unknown): v is Geraet => typeof v === 'string' && Object.hasOwn(geraete, v);
    function leiterKennzeichen(projekt: Projekt): Map<string, Kennzeichen> {
      const nachbarn = new Map<string, string[]>();
      const verbinden = (a: string, b: string) => {
        const von = nachbarn.get(a) ?? [];
        const nach = nachbarn.get(b) ?? [];
        von.push(b);
        nach.push(a);
        nachbarn.set(a, von);
        nachbarn.set(b, nach);
      };
      // Kennzeichnung folgt der sichtbaren Verdrahtung. Schaltzustände und
      // absichtlich verdeckte Fehler einer Lernaufgabe bleiben davon getrennt.
      for (const a of projekt.adern) if (a.nach) verbinden(a.von, a.nach);
      const quellen = new Map<string, Kennzeichen>();
      for (const t of teile) {
        if (t.zeichen === 'wechselspannung' || t.zeichen === 'drehstromquelle') {
          for (const nr of t.klemmen) if (istKennzeichen(nr)) quellen.set(t.id + ':' + nr, nr);
        }
        const verhalten = Stromfluss.verhalten(t.zeichen);
        if (verhalten?.art === 'leiter' && verhalten.von && verhalten.nach)
          verbinden(t.id + ':' + verhalten.von, t.id + ':' + verhalten.nach);
      }
      const gesehen = new Set<string>();
      const amPin = new Map<string, Kennzeichen>();
      for (const start of quellen.keys()) {
        if (gesehen.has(start)) continue;
        const zusammen = new Set([start]);
        const kennungen = new Set<Kennzeichen>();
        for (const pin of zusammen) {
          gesehen.add(pin);
          const art = quellen.get(pin);
          if (art) kennungen.add(art);
          for (const nach of nachbarn.get(pin) ?? []) zusammen.add(nach);
        }
        if (kennungen.size !== 1) continue;
        const [art] = kennungen;
        for (const pin of zusammen) amPin.set(pin, art!);
      }
      const ergebnis = new Map<string, Kennzeichen>();
      for (const a of projekt.adern) {
        const art = amPin.get(a.von);
        if (art) ergebnis.set(a.id, art);
      }
      return ergebnis;
    }

    const istPunkt = (v: unknown): v is Punkt => Array.isArray(v) && v.length === 2
      && v.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 820);
    const istProjekt = (v: unknown): v is Projekt => {
      if (typeof v !== 'object' || !v) return false;
      const p = v as Projekt;
      return typeof p.id === 'string' && /^[a-z0-9-]{1,60}$/.test(p.id)
        && (p.art === 'fertig' || p.art === 'uebung' || p.art === 'fehler') && aufgabeVon(p) === aufgabe
        && !!p.orte && Object.keys(geraete).every(g => istPunkt(p.orte[g as Geraet]))
        && (p.letzteAdernummer === undefined || (Number.isInteger(p.letzteAdernummer) && p.letzteAdernummer >= 0 && p.letzteAdernummer < 1e9))
        && (p.messungen === undefined || (Array.isArray(p.messungen) && p.messungen.length <= 50
          && p.messungen.every(m => m && typeof m.von === 'string' && m.von.length <= 60
            && typeof m.nach === 'string' && m.nach.length <= 60 && m.von !== m.nach
            && (m.zustand === undefined || istText(m.zustand, 120))
            && (m.zeit === undefined || istText(m.zeit, 40))
            && (m.art === 'messen' ? typeof m.wert === 'number' && Number.isFinite(m.wert) && m.wert >= 0
              : m.art === 'durchgang' && typeof m.wert === 'boolean'))))
        && Array.isArray(p.kabel) && p.kabel.every(k => !!k && istGeraet(k.von) && istGeraet(k.nach)
          && Array.isArray(k.punkte) && k.punkte.every(istPunkt)
          && (k.bezeichnung === undefined || (istText(k.bezeichnung, 24) && !!k.bezeichnung.trim()))
          && (k.typ === undefined || istText(k.typ, 45))
          && (k.name === undefined || istText(k.name, 40))
          && (k.adern === undefined || (Array.isArray(k.adern) && k.adern.every(a => /^a[1-9]\d{0,8}$/.test(a))))
          && (k.leitungsweg === undefined || /^l[1-9]\d{0,5}$/.test(k.leitungsweg)))
        && (p.leitungswege === undefined || (Array.isArray(p.leitungswege) && p.leitungswege.length <= 40
          && p.leitungswege.every(w => !!w && typeof w.id === 'string' && /^l[1-9]\d{0,5}$/.test(w.id)
            && (w.name === undefined || istText(w.name, 40))
            && Array.isArray(w.punkte) && w.punkte.length >= 2 && w.punkte.length <= 60 && w.punkte.every(istPunkt))
          && new Set(p.leitungswege.map(w => w.id)).size === p.leitungswege.length))
        && Array.isArray(p.adern) && p.adern.every(a => !!a && /^a[0-9]+$/.test(a.id) && istPin(a.von)
          && istPin(a.ziel) && (a.nach === null || istPin(a.nach))
          && (a.abgezogen === undefined || typeof a.abgezogen === 'boolean')
          && (a.farbe === undefined || istAderfarbe(a.farbe))
          && (a.bruecke === undefined || (a.bruecke === true && typeof a.nach === 'string'))
        && (a.kennzeichen == null || istKennzeichen(a.kennzeichen)))
        && new Set(p.adern.map(a => a.id)).size === p.adern.length;
    };
    const vorlagenZiel = (ader: Ader): string | null => {
      if (aufgabe === 'eigen') return vorlage.muster?.find(a => a.id === ader.id && a.von === ader.von)?.nach ?? null;
      const soll = vorlage.adern[Number(ader.id.slice(1)) - 1];
      return soll && soll[0] === ader.von ? soll[1] : null;
    };
    return { ...vorlage, kreisKarte, kreisVonAder, kreisZeigt, zeitAngaben, zeitLaeuft, takt, fehlerZiele, fehlerStromkreis, anWandRasten, raumFlaeche, signalAn, kontakte, schutzteile, motorwerte, motorBestromt, durchgang, schutzleiterPruefung, offenerVersorgungskontakt, diagnose, warumOhne, grenze, vorlagenZiel, fabrik, pinTeile, pinNamen, pinKoordinaten, rechnen, schritt, spannung, aderstroeme, adernMitPotential, stromweg, leiterKennzeichen, istProjekt, istPin, istGeraet };
  }
  const bauteilId = (id: unknown) => typeof id === 'string' && /^[A-Z][A-Za-z0-9]{0,20}$/.test(id);
  const istText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
  const struktur = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' &&
    !Array.isArray(v) && Object.prototype.toString.call(v) === '[object Object]';
  const istBild = (v: unknown, max: number): v is string => typeof v === 'string'
    && v.length <= max && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);
  const punktGueltig = (v: unknown): v is Punkt => Array.isArray(v) && v.length === 2
    && v.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 820);

  function eigenerEntwurf(p: Projekt): boolean {
    const e = p.entwurf;
    if (!e || p.aufgabe !== 'eigen' || !istText(e.name, 90) || !e.name.trim()
      || !Array.isArray(e.teile) || !struktur(e.namen) || !struktur(e.front) || !struktur(e.knoten)
      || !Array.isArray(e.raeume) || !e.raeume.length || e.raeume.length > 3
      || !e.raeume.every(raum => istText(raum, 32))
      || (e.lernkopie !== undefined && typeof e.lernkopie !== 'boolean')) return false;
    if (!e.teile.every(t => {
      if (!t || !bauteilId(t.id) || !bauteilId(t.bmk) || !punktGueltig(t.punkt)
        || (t.abschnitt !== undefined && !istText(t.abschnitt, 35))
        || (t.drehung !== undefined && ![0, 90, 180, 270].includes(t.drehung))
        || (t.katalog !== undefined && !istKatalog(t.katalog))
        || (t.leiste !== undefined && (!istText(t.leiste, 12) || !t.leiste.trim()))
        || (t.klemmennummer !== undefined && !(Number.isInteger(t.klemmennummer) && t.klemmennummer >= 1 && t.klemmennummer <= 999))
        || (t.kreis !== undefined && t.kreis !== 'haupt' && t.kreis !== 'steuer')) return false;
      const art = benutzbar(t);
      if (!art || !Array.isArray(t.klemmen)) return false;
      const dreipolig = istDrehstromMotorschutz(t);
      const klemmen = dreipolig ? drehstromMotorschutzKlemmen : katalog[art].nr.split(' ');
      if ((!dreipolig && katalog[art].zeichen !== t.zeichen) || t.klemmen.length !== klemmen.length
        || !klemmen.every((nr, i) => t.klemmen[i] === nr)) return false;
      if (t.eigen !== undefined && (!istEigenesGeraet(t.eigen) || t.eigen.basis !== art)) return false;
      if (t.werte !== undefined && (!struktur(t.werte) || !Object.entries(t.werte).every(([eigenschaft, v]) =>
        typeof v === 'number' && Number.isFinite(v) &&
        (eigenschaft === 'T' ? v >= 0 && v <= 100 : eigenschaft === 'P' ? v >= 0.1 && v <= 100000 : v > 0 && v <= 1e9)))) return false;
      return t.beschriftungen === undefined || (struktur(t.beschriftungen) &&
        Object.entries(t.beschriftungen).every(([nr, text]) => t.klemmen.includes(nr) && istText(text, 12)));
    })) return false;
    const teile = new Set(e.teile.map(t => t.id));
    if (teile.size !== e.teile.length) return false;
    const gruppen = new Set(e.teile.map(t => t.bmk));
    if (Object.keys(e.namen).length !== gruppen.size || Object.keys(e.front).length !== gruppen.size
      || ![...gruppen].every(id => Object.hasOwn(e.namen, id) && istText(e.namen[id], 45)
        && Object.hasOwn(e.front, id) && punktGueltig(e.front[id]))) return false;
    if (!Object.entries(e.knoten).every(([id, p]) => /^J[1-9]\d{0,6}$/.test(id) && !teile.has(id) && punktGueltig(p))) return false;
    const pins = new Set([...Object.keys(e.knoten), ...e.teile.flatMap(t => t.klemmen.map(nr => t.id + ':' + nr))]);
    const adernGueltig = (adern: unknown) => Array.isArray(adern)
      && adern.every(a => !!a && typeof a.id === 'string' && /^a[1-9]\d{0,8}$/.test(a.id) &&
        pins.has(a.von) && pins.has(a.ziel) && (a.nach === null || (a.nach !== a.von && pins.has(a.nach))) &&
        (a.abgezogen === undefined || typeof a.abgezogen === 'boolean')
        && (a.farbe === undefined || istAderfarbe(a.farbe))
        && (a.kennzeichen == null || istKennzeichen(a.kennzeichen))
        && (a.bruecke === undefined || (a.bruecke === true && typeof a.nach === 'string'))
        && (a.wegpunkte === undefined || (Array.isArray(a.wegpunkte) && a.wegpunkte.length <= 100 && a.wegpunkte.every(punktGueltig))))
      && new Set(adern.map(a => a.id)).size === adern.length;
    if (!adernGueltig(p.adern)) return false;
    if (e.plan !== undefined) {
      if (!struktur(e.plan) || !Array.isArray(e.plan.marken)
        || !e.plan.marken.every(m => !!m && /^z[1-9][0-9]{0,8}$/.test(m.id)
          && ['wand','tuer','mass','schiene','kanal','raum'].includes(m.art)
          && punktGueltig(m.von) && punktGueltig(m.nach) && (m.text === undefined || istText(m.text, 40))
          && (m.automatisch === undefined || (m.art === 'mass' && typeof m.automatisch === 'boolean')))
        || new Set(e.plan.marken.map(m => m.id)).size !== e.plan.marken.length
        || (e.plan.hintergrund !== undefined && !istBild(e.plan.hintergrund, 1500000))) return false;
      const k = e.plan.kalibrierung;
      if (k !== undefined && (!struktur(k) || !punktGueltig(k.von) || !punktGueltig(k.nach)
        || linienlaenge([k.von, k.nach]) < 1 || !Number.isFinite(k.meter) || k.meter <= 0 || k.meter > 100000)) return false;
    }
    const auftrag = e.auftrag;
    if (!auftrag) return e.lernkopie !== true && e.diagnoseStand === undefined && e.eingesetzt === undefined && e.lernBeschriftungen === undefined;
    if (!istText(auftrag.text, 3000) || (auftrag.muster !== undefined && !adernGueltig(auftrag.muster))
      || (auftrag.start !== undefined && !adernGueltig(auftrag.start))) return false;
    if (auftrag.freieBauteile !== undefined && (!Array.isArray(auftrag.freieBauteile)
      || new Set(auftrag.freieBauteile).size !== auftrag.freieBauteile.length
      || !auftrag.freieBauteile.every(id => gruppen.has(id)))) return false;
    if (auftrag.ohneBeschriftung !== undefined && (!Array.isArray(auftrag.ohneBeschriftung)
      || auftrag.ohneBeschriftung.length > 40
      || new Set(auftrag.ohneBeschriftung).size !== auftrag.ohneBeschriftung.length
      || !auftrag.ohneBeschriftung.every(id => gruppen.has(id)))) return false;
    if (e.lernBeschriftungen !== undefined && (!e.lernkopie || e.diagnoseStand !== undefined
      || !struktur(e.lernBeschriftungen)
      || Object.entries(e.lernBeschriftungen).some(([id, text]) =>
        !auftrag.ohneBeschriftung?.includes(id) || !istText(text, 45) || !text.trim()))) return false;
    if (e.eingesetzt !== undefined && (!e.lernkopie || !Array.isArray(e.eingesetzt) ||
      new Set(e.eingesetzt).size !== e.eingesetzt.length ||
      !e.eingesetzt.every(id => auftrag.freieBauteile?.includes(id)))) return false;
    const fall = auftrag.fehlersuche;
    if (fall !== undefined && fall.art !== undefined && !(fehlerarten as readonly string[]).includes(fall.art)) return false;
    if (fall !== undefined && (fall.art === 'vertauscht') !== (fall.tausch !== undefined)) return false;
    if (fall !== undefined && fall.art === 'vertauscht' && (!Array.isArray(fall.tausch) || fall.tausch.length !== 2
      || fall.tausch[0] === fall.tausch[1] || !fall.tausch.every(id => (fall.adern ?? auftrag.muster ?? p.adern)
        .some(a => a.id === id && a.nach)))) return false;
    if (fall !== undefined && (fall.art === 'kontakt') !== (fall.kontakt !== undefined)) return false;
    if (fall !== undefined && fall.art === 'kontakt' && (typeof fall.kontakt !== 'string' || !pins.has(fall.kontakt)
      || !e.teile.some(t => fall.kontakt!.startsWith(t.id + ':') && Stromfluss.stellungenVon(t.zeichen).length > 0))) return false;
    if (fall !== undefined && fall.art === 'kontakt' && !(fall.adern ?? auftrag.muster ?? p.adern)
      .some(a => a.id === fall.ader && (a.von === fall.kontakt || a.nach === fall.kontakt))) return false;
    if (fall !== undefined && (!struktur(fall) || typeof fall.ader !== 'string'
      || (fall.text !== undefined && !istText(fall.text, 1000))
      || (fall.adern !== undefined && !adernGueltig(fall.adern))
      || !(fall.adern ?? auftrag.muster ?? p.adern).some(a => a.id === fall.ader && a.nach)
      || !Array.isArray(fall.schritte) || !fall.schritte.length || fall.schritte.length > 10
      || !fall.schritte.every(s => s && (s.art === 'messen' || s.art === 'durchgang') && pins.has(s.von)
        && pins.has(s.nach) && s.von !== s.nach && istText(s.hinweis, 150)))) return false;
    const d = e.diagnoseStand;
    if (d !== undefined && (!e.lernkopie || !fall || !struktur(d) || !Array.isArray(d.messungen)
      || d.messungen.length > fall.schritte.length || !d.messungen.every((m, i) => fall.schritte[i]!.art === 'durchgang'
        ? typeof m === 'boolean' : typeof m === 'number' && Number.isFinite(m) && m >= 0)
      || (d.vermutung !== undefined && !p.adern.some(a => a.id === d.vermutung)
        && !(fall.art === 'kontakt' && d.vermutung === fall.kontakt)))) return false;
    const faelle = faelleVon(auftrag);
    if (!Array.isArray(faelle) || faelle.length > 20 || (e.lernkopie && (fall ? !d : !auftrag.muster || !auftrag.start || !faelle.length))) return false;
    const vorlage = entwurfsvorlage(p);
    const schrittGueltig = (s: Pruefschritt) => !!s && Number.isFinite(s.temperatur) && s.temperatur >= 0 && s.temperatur <= 100
      && Number.isFinite(s.sekunden) && s.sekunden >= 0 && s.sekunden <= 3600 && struktur(s.stellungen)
      && Object.entries(s.stellungen).every(([id, stellung]) =>
        (stellung === 0 || stellung === 1) && vorlage.bedienung.some(b => b.id === id));
    return faelle.every(f => schrittGueltig(f) && typeof f.aktiv === 'boolean'
      && (f.bruecken === undefined || ((f.bruecken === 'Stern' || f.bruecken === 'Dreieck')
        && e.teile.some(t => t.id === f.signal && t.katalog === 'motorbrett')))
      && (f.name === undefined || istText(f.name, 64)) && vorlage.signale.some(s => s.id === f.signal)
      && (f.schritte === undefined || (Array.isArray(f.schritte) && f.schritte.length <= 20 && f.schritte.every(schrittGueltig))));

  }

  const dateiArt = 'redion-elektro-uebung';
  // Etappe 8, Punkt 44: Die Projektdatei trägt Zeichnung, Verdrahtung, Werte, Messungen und Übungsdaten.
  // Die eigenen Geräte, die das Projekt nutzt, stehen zusätzlich als `eigeneGeraete` darin. Das Feld ist
  // optional: Version 1 bleibt, und alte Dateien ohne das Feld laden unverändert.
  // Etappe 10: Die gespeicherten Stände eines Projekts (Etappe 8, Punkt 42) reisen als optionales Feld `staende`
  // mit. Ein Stand hat ein Projekt-Abbild; dessen eigene Geräte gehören ebenfalls zur Datei.
  const STAENDE_MAX = 20;
  const STAND_NAME_MAX = 60;
  type Stand = { id: string; name: string; zeit: string; projekt: Projekt };
  const gueltigeZeit = (z: unknown): z is string => typeof z === 'string' && !Number.isNaN(Date.parse(z));
  const istStand = (s: unknown): s is Stand => {
    if (!struktur(s)) return false;
    return typeof s.id === 'string' && s.id.length > 0 && s.id.length <= 80
      && typeof s.name === 'string' && s.name.trim().length > 0 && s.name.length <= STAND_NAME_MAX
      && gueltigeZeit(s.zeit) && istProjekt(s.projekt);
  };
  // Liest das optionale Feld `staende`. Ungültige Einträge und Doppel werden verworfen und in den Meldungen
  // genannt; war das Feld selbst keine Liste, bleibt es leer. Zu viele: die jüngsten STAENDE_MAX bleiben.
  function staendeAusDatei(roh: unknown, meldungen: string[]): Stand[] {
    if (roh === undefined) return [];
    if (!Array.isArray(roh)) {
      meldungen.push('Die gespeicherten Stände in der Datei sind nicht lesbar und wurden nicht übernommen.');
      return [];
    }
    const ids = new Set<string>();
    const gut: Stand[] = [];
    for (const s of roh) {
      if (!istStand(s) || ids.has(s.id)) continue;
      ids.add(s.id);
      gut.push(s);
    }
    const verworfen = roh.length - gut.length;
    if (verworfen) meldungen.push(`${verworfen} von ${roh.length} gespeicherten Ständen waren ungültig oder doppelt und wurden nicht übernommen.`);
    if (gut.length > STAENDE_MAX) {
      meldungen.push(`Es wurden nur die jüngsten ${STAENDE_MAX} von ${gut.length} gespeicherten Ständen übernommen.`);
      return gut.slice(-STAENDE_MAX);
    }
    return gut;
  }
  function eigeneGeraeteVon(p: Projekt, staende: Stand[] = []): EigenesGeraet[] {
    const gefunden = new Map<string, EigenesGeraet>();
    for (const q of [p, ...staende.map(s => s.projekt)]) {
      for (const t of q.entwurf?.teile ?? []) if (t.eigen && !gefunden.has(t.eigen.id)) gefunden.set(t.eigen.id, structuredClone(t.eigen));
    }
    return [...gefunden.values()];
  }
  // Grosse Anhänge: der Grundriss ist als Bild im Projekt (plan.hintergrund, höchstens 1,5 MB, Prüfung in istProjekt);
  // die Datei selbst ist durch die 16-MB-Grenze der Oberfläche begrenzt. Keine neue Anhangsform.
  const exportieren = (p: Projekt, staende: Stand[] = []): string => {
    const geraete = eigeneGeraeteVon(p, staende);
    const liste = staende.filter(istStand);
    return JSON.stringify({ format: dateiArt, version: 1, projekt: p, ...(geraete.length ? { eigeneGeraete: geraete } : {}),
      ...(liste.length ? { staende: liste } : {}) }, null, 2);
  };
  function importieren(text: string, id: string): Projekt | null {
    try {
      const datei: unknown = JSON.parse(text);
      if (!struktur(datei) || datei.format !== dateiArt || datei.version !== 1 || !istProjekt(datei.projekt)) return null;
      return { ...datei.projekt, id };
    } catch {
      return null;
    }
  }
  // Schlüssel sortiert, damit zwei gleiche Geräte auch dann gleich aussehen, wenn ihre Felder in anderer Reihenfolge stehen.
  const kanonisch = (wert: unknown): string => JSON.stringify(wert, (_schluessel, v: unknown) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v);
  type PaketVorhanden = { geraete: EigenesGeraet[]; projektIds: string[]; neueId: () => string };
  type Paket = { projekt: Projekt; staende: Stand[]; neueGeraete: EigenesGeraet[]; meldungen: string[] };
  // Liest eine Projektdatei ein. Vorhandene Geräte werden nie überschrieben: ein Gerät mit gleicher Kennung und
  // anderem Inhalt wird unter neuer Kennung angelegt und im Projekt umgebogen. Eine belegte Projektkennung wird
  // nie ersetzt: das Projekt kommt unter `id` als Kopie an (mit Meldung), die bestehende Kennung bleibt.
  function importierePaket(text: string, id: string, vorhanden: PaketVorhanden): Paket | null {
    try {
      const datei: unknown = JSON.parse(text);
      if (!struktur(datei) || datei.format !== dateiArt || datei.version !== 1 || !istProjekt(datei.projekt)) return null;
      if (datei.eigeneGeraete !== undefined && (!Array.isArray(datei.eigeneGeraete) || !datei.eigeneGeraete.every(istEigenesGeraet))) return null;
      if (vorhanden.projektIds.includes(id)) return null;
      const meldungen: string[] = [];
      const projekt: Projekt = { ...datei.projekt, id };
      // Etappe 10: Stände bekommen die neue Projekt-Kennung, damit «Als Kopie öffnen» am neuen Projekt hängt.
      const staende = staendeAusDatei(datei.staende, meldungen).map(s => ({ ...s, projekt: { ...s.projekt, id } }));
      if (vorhanden.projektIds.includes(datei.projekt.id))
        meldungen.push('Die Kennung des Projekts ist schon vergeben. Es wurde als Kopie mit neuer Kennung importiert.');
      const alleGeraete = eigeneGeraeteVon(projekt, staende);
      const belegt = new Set([...vorhanden.geraete.map(g => g.id), ...alleGeraete.map(g => g.id)]);
      const neueGeraete: EigenesGeraet[] = [];
      const umbiegen = new Map<string, string>();
      for (const g of alleGeraete) {
        const bisher = vorhanden.geraete.find(v => v.id === g.id);
        if (bisher && kanonisch(bisher) === kanonisch(g)) continue;
        if (!bisher) { neueGeraete.push(g); continue; }
        let neu = vorhanden.neueId();
        while (belegt.has(neu)) neu = vorhanden.neueId();
        belegt.add(neu);
        umbiegen.set(g.id, neu);
        neueGeraete.push({ ...g, id: neu });
        meldungen.push(`Das eigene Gerät «${g.name}» gibt es schon mit anderem Inhalt. Es wurde als neues Gerät angelegt.`);
      }
      // Dieselbe Umbiegung für das Projekt und für die Stände, sonst zeigt ein Stand auf ein fremdes Gerät.
      const umbiegeProjekt = (q: Projekt): Projekt => umbiegen.size && q.entwurf
        ? { ...q, entwurf: { ...q.entwurf, teile: q.entwurf.teile.map(t =>
          t.eigen && umbiegen.has(t.eigen.id) ? { ...t, eigen: { ...t.eigen, id: umbiegen.get(t.eigen.id)! } } : t) } }
        : q;
      return {
        projekt: umbiegeProjekt(projekt),
        staende: staende.map(s => ({ ...s, projekt: umbiegeProjekt(s.projekt) })),
        neueGeraete,
        meldungen,
      };
    } catch {
      return null;
    }
  }

  // Etappe 8, Punkt 45: Stückliste, Klemmenliste und Aderliste als reine Funktionen. CSV: Semikolon, UTF-8 mit BOM.
  // Ein Wert, der mit = + - @ (oder Leerraum davor) beginnt, bekommt ein Hochkomma davor (CSV-Einschleusung).
  type Listenart = 'stueckliste' | 'klemmen' | 'adern';
  const listenNamen: Record<Listenart, string> = { stueckliste: 'Stueckliste', klemmen: 'Klemmenliste', adern: 'Aderliste' };
  const csvFeld = (wert: string | number | null | undefined): string => {
    const text = wert === null || wert === undefined ? '' : String(wert);
    return '"' + (/^\s*[=+@\-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"';
  };
  function listeZeilen(p: Projekt, art: Listenart): { kopf: string[]; zeilen: (string | number)[][] } {
    const modell = fuerProjekt(p);
    if (art === 'stueckliste') {
      const gruppen = new Map<string, { name: string; katalog: string; anzahl: number; kennzeichen: string[] }>();
      for (const t of modell.teile) {
        const id = benutzbar(t);
        const name = t.eigen?.name ?? (id ? katalog[id].name : t.zeichen);
        const katalogText = t.eigen ? 'Eigenes Gerät' : (id ?? '');
        const schluessel = name + '|' + katalogText;
        const g = gruppen.get(schluessel) ?? { name, katalog: katalogText, anzahl: 0, kennzeichen: [] };
        g.anzahl += 1;
        if (!g.kennzeichen.includes(t.bmk)) g.kennzeichen.push(t.bmk);
        gruppen.set(schluessel, g);
      }
      return { kopf: ['Menge', 'Bezeichnung', 'Kennzeichen', 'Katalog'],
        zeilen: [...gruppen.values()].map(g => [g.anzahl, g.name, g.kennzeichen.join(', '), g.katalog]) };
    }
    if (art === 'klemmen') {
      const anAnschluss = (pin: string) => p.adern.filter(a => !a.bruecke && (a.von === pin || a.nach === pin))
        .map(a => 'Ader ' + a.id.slice(1) + ' zu ' + (a.von === pin ? (a.nach ? modell.pinNamen(a.nach) : 'Offen') : modell.pinNamen(a.von)))
        .join(' | ');
      const zeilen: (string | number)[][] = [];
      for (const leiste of klemmenLeisten(p)) {
        for (const t of leiste.klemmen) {
          const br = p.adern.find(a => a.bruecke && (a.von === t.id + ':1' || a.nach === t.id + ':1'));
          const partnerId = br ? (br.von === t.id + ':1' ? br.nach : br.von)?.split(':')[0] : undefined;
          const partner = (p.entwurf?.teile ?? []).find(k => k.id === partnerId);
          const partnerText = partner ? (partner.klemmennummer === undefined ? partner.id : 'Klemme ' + partner.klemmennummer) : '';
          zeilen.push([leiste.name, t.id, t.klemmennummer ?? '', anAnschluss(t.id + ':1'), anAnschluss(t.id + ':2'), partnerText]);
        }
      }
      return { kopf: ['Leiste', 'Klemme', 'Nummer', 'Ader(n) von', 'Ader(n) nach', 'Brücke'], zeilen };
    }
    const abgeleitet = modell.leiterKennzeichen(p);
    return { kopf: ['Ader', 'Von', 'Nach', 'Farbe', 'Kennzeichen', 'Kabel', 'Querschnitt'],
      zeilen: p.adern.map(a => {
        const k = p.kabel.find(kab => kab.adern?.includes(a.id));
        const kabel = k ? ([k.name ?? k.bezeichnung, k.typ].filter(Boolean).join(' · ') || k.von + ' – ' + k.nach) : '';
        const querschnitt = k?.typ?.match(/\d+(?:[.,]\d+)?\s*mm²/)?.[0] ?? '';
        const kennzeichen = a.kennzeichen !== undefined ? (a.kennzeichen ?? '') : (abgeleitet.get(a.id) ?? '');
        return [a.id.slice(1), modell.pinNamen(a.von), a.nach ? modell.pinNamen(a.nach) : 'Offen', a.farbe ?? '', kennzeichen, kabel, querschnitt];
      }) };
  }
  function listeCsv(p: Projekt, art: Listenart): string {
    const { kopf, zeilen } = listeZeilen(p, art);
    return '﻿' + [kopf, ...zeilen].map(z => z.map(csvFeld).join(';')).join('\r\n');
  }

  function lernkopie(id: string, projekt: Projekt): Projekt | null {
    const e = projekt.entwurf;
    const auftrag = e?.auftrag;
    if (!e || e.lernkopie || !auftrag?.muster || !auftrag.start || !faelleVon(auftrag).length || !auftrag.text.trim()) return null;
    if (!pruefen({ ...projekt, adern: auftrag.muster }).bestanden) return null;
    const kopie = structuredClone(projekt);
    const { fehlersuche: _fehler, ...normalerAuftrag } = kopie.entwurf!.auftrag!;
    const fehlend = new Set(auftrag.freieBauteile ?? []);
    const pins = new Set(e.teile.filter(t => fehlend.has(t.bmk)).flatMap(t => t.klemmen.map(nr => t.id + ':' + nr)));
    const adern = auftrag.start.filter(a => !pins.has(a.von) && !pins.has(a.nach ?? a.ziel));
    return { ...kopie, id, art: 'uebung', adern: structuredClone(adern),
      entwurf: { ...kopie.entwurf!, lernkopie: true, auftrag: normalerAuftrag } };
  }

  function diagnoseKopie(id: string, p: Projekt): Projekt | null {
    const e = p.entwurf;
    const a = e?.auftrag;
    const adern = a?.fehlersuche?.adern ?? a?.muster;
    if (!e || e.lernkopie || !a?.fehlersuche || !adern) return null;
    const kopie = structuredClone(p);
    return { ...kopie, id, art: 'fehler', adern: structuredClone(adern),
      entwurf: { ...kopie.entwurf!, lernkopie: true, diagnoseStand: { messungen: [] } } };
  }

  function diagnoseMessung(p: Projekt, art: Messauftrag['art'], von: string, nach: string, wert: number | boolean): Projekt | null {
    const e = p.entwurf;
    const d = e?.diagnoseStand;
    const soll = fehlerAktiv(p)?.schritte[d?.messungen.length ?? 0];
    if (!d || !soll || soll.art !== art || !((soll.von === von && soll.nach === nach) || (soll.von === nach && soll.nach === von))) return null;
    return { ...p, entwurf: { ...e!, diagnoseStand: { ...d, messungen: d.messungen.concat(wert) } } };
  }

  // Netze (Etappe 7, Punkt 39): welche Stellen über Adern elektrisch verbunden sind. Die Adern selbst
  // (Kennung, Richtung, Wegpunkte, Führung) gehen nicht ein. Knoten (J1) und Klemmen einer Reihenklemme
  // leiten nur durch; gemeldet werden nur Anschlüsse von Geräten.
  function netzeVon(adern: Ader[]): (stelle: string) => string {
    const vater = new Map<string, string>();
    const suche = (x: string): string => {
      const v = vater.get(x);
      if (v === undefined || v === x) return x;
      const wurzel = suche(v);
      vater.set(x, wurzel);
      return wurzel;
    };
    for (const a of adern) {
      if (!a.nach) continue;
      const q = suche(a.von), r = suche(a.nach);
      if (q !== r) vater.set(q, r);
    }
    return suche;
  }
  function verbindungenPruefen(projekt: Projekt): string[] {
    const e = projekt.entwurf;
    const muster = e?.auftrag?.muster;
    if (!e || !muster) return [];
    const reihen = new Set(e.teile.filter(t => t.katalog === 'reihenklemme').flatMap(t => t.klemmen.map(nr => t.id + ':' + nr)));
    const melde = (s: string) => s.includes(':') && !reihen.has(s);
    const stellen = (adern: Ader[]) => [...new Set(adern.filter(a => a.nach).flatMap(a => [a.von, a.nach!]))].filter(melde).sort();
    const gruppen = (liste: string[], netz: (s: string) => string) => {
      const gruppe = new Map<string, string[]>();
      for (const s of liste) gruppe.set(netz(s), [...(gruppe.get(netz(s)) ?? []), s]);
      return [...gruppe.values()];
    };
    const soll = netzeVon(muster), ist = netzeVon(projekt.adern);
    const fehlt = gruppen(stellen(muster), soll).flatMap(g => g.slice(1)
      .filter(s => ist(s) !== ist(g[0]!)).map(s => 'Verbindung fehlt: ' + g[0] + ' – ' + s));
    const zusatz = gruppen(stellen(projekt.adern), ist).flatMap(g => g.slice(1)
      .filter(s => soll(s) !== soll(g[0]!)).map(s => 'Zusätzliche Verbindung: ' + g[0] + ' – ' + s));
    return [...fehlt, ...zusatz];
  }
  // Die Wirkung eines Melders in Worten, für den Prüfbericht (Etappe 7, Punkt 39).
  const wirkung = (art: Signal['art'], aktiv: boolean): string => aktiv
    ? { motor: 'laufen', lampe: 'leuchten', hupe: 'ertönen', summer: 'ertönen', glocke: 'ertönen', relais: 'anziehen' }[art]
    : { motor: 'stillstehen', lampe: 'dunkel bleiben', hupe: 'still bleiben', summer: 'still bleiben', glocke: 'still bleiben', relais: 'abfallen' }[art];

  function pruefen(projekt: Projekt) {
    const faelle = faelleVon(projekt.entwurf?.auftrag);
    const modell = fuerProjekt(projekt);
    const verbindungen = fehlendeBauteile(projekt).length ? [] : verbindungenPruefen(projekt);
    const ergebnisse = faelle.map((fall, index) => {
      const name = fall.name || 'Prüffall ' + (index + 1);
      const signal = modell.signale.find(s => s.id === fall.signal);
      if (!signal) return { name, bestanden: false, meldung: 'Der Melder des Soll-Zustands fehlt.' };
      const offen = fehlendeBauteile(projekt);
      if (offen.length) return { name, bestanden: false, meldung: 'Setze zuerst die fehlenden Bauteile ein: ' + offen.join(', ') + '.' };
      const gruppe = modell.teile.find(t => t.id === signal.id || t.bmk === signal.id);
      const direkt = new Set(gruppe?.klemmen.map(nr => gruppe.id + ':' + nr) ?? []);
      const erwartet = projekt.entwurf?.auftrag?.muster?.find(a => a.nach
        && (direkt.has(a.von) || direkt.has(a.nach)) && !projekt.adern.some(b =>
          (b.von === a.von && b.nach === a.nach) || (b.von === a.nach && b.nach === a.von)));
      const erwarteteKlemme = erwartet ? direkt.has(erwartet.nach ?? '') ? erwartet.nach! : erwartet.von : undefined;
      const klemmenHinweis = erwarteteKlemme ? { hinweisPin: erwarteteKlemme } : {};
      let stand = modell.takt(projekt, 20, {}, {}, {});
      for (const schritt of [...(fall.schritte ?? []), fall]) {
        stand = modell.takt(projekt, schritt.temperatur, schritt.stellungen, stand.ergebnis.spulen, stand.uhren, schritt.sekunden, true, stand.schutz);
        if (!stand.ergebnis.ok || stand.ergebnis.konvergiert === false)
          return { name, bestanden: false, meldung: stand.ergebnis.fehler || 'Die Schaltung hat keinen stabilen Zustand erreicht.',
            ...klemmenHinweis };
      }
      const motor = modell.teile.find(t => t.id === signal.id && t.katalog === 'motorbrett');
      if (motor && fall.bruecken && modell.motorwerte(projekt, stand.ergebnis, motor).art !== fall.bruecken)
        return { name, bestanden: false, meldung: 'Für diesen Prüffall sind die Brücken in ' + fall.bruecken + ' zu setzen.',
          ...klemmenHinweis };
      const ist = motor ? modell.motorBestromt(projekt, stand.ergebnis, motor) : modell.signalAn(signal, stand.ergebnis, stand.uhren);
      const bestanden = ist === fall.aktiv;
      const diagnose = gruppe ? modell.diagnose(projekt, stand.ergebnis, gruppe) : null;
      const hinweisPin = bestanden || fehlerAktiv(projekt) ? undefined : diagnose?.offen?.ziel ?? diagnose?.kontakt?.von
        ?? erwarteteKlemme;
      const bedingung = Object.entries(fall.stellungen)
        .map(([id, s]) => (projekt.entwurf!.teile.find(t => t.id === id)?.bmk ?? id) + (s ? ' gedrückt' : ' losgelassen')).join(' und ');
      const melder = signal.name.split(' · ')[0];
      return { name, bestanden, meldung: 'Verhalten: ' + (bedingung ? 'Bei ' + bedingung : 'Ohne Bedienung')
        + ' sollte ' + melder + ' ' + wirkung(signal.art, fall.aktiv)
        + (bestanden ? '. Der Soll-Zustand ist erfüllt.'
          : '. Ist: ' + (ist ? 'aktiv' : 'inaktiv') + '.' + (hinweisPin ? ' Kontrolliere den Anschluss an ' + modell.pinNamen(hinweisPin) : '')),
        ...(hinweisPin ? { hinweisPin } : {}) };
    });
    const anzahl = ergebnisse.filter(f => f.bestanden).length;
    const e = projekt.entwurf;
    const normalisieren = (text: string) => text.trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('de-CH');
    const beschriftungen = e?.lernkopie && !e.diagnoseStand
      ? (e.auftrag?.ohneBeschriftung ?? []).map(id => {
        const antwort = e.lernBeschriftungen?.[id] ?? '';
        const bestanden = !!antwort.trim() && normalisieren(antwort) === normalisieren(e.namen[id] ?? '');
        return { id, bestanden, meldung: bestanden ? 'Richtig' : antwort.trim() ? 'Noch nicht richtig' : 'Beschriftung fehlt' };
      }) : [];
    const offen = beschriftungen.filter(b => !b.bestanden).length;
    const bestanden = !!faelle.length && anzahl === faelle.length && !verbindungen.length && offen === 0;
    return { bestanden, ergebnisse, verbindungen, beschriftungen,
      meldung: !faelle.length ? 'Lege zuerst einen Soll-Zustand fest.'
        : ergebnisse.length === 1 && !ergebnisse[0]!.bestanden ? ergebnisse[0]!.meldung
        : anzahl !== faelle.length ? anzahl + ' von ' + faelle.length + ' Prüffällen erfüllt.'
        : verbindungen.length ? verbindungen.length + ' Verbindung' + (verbindungen.length === 1 ? ' weicht' : 'en weichen') + ' von der Musterlösung ab.'
        : offen ? offen + ' von ' + beschriftungen.length + ' Beschriftungen sind noch offen.'
        : ergebnisse.length === 1 ? ergebnisse[0]!.meldung : anzahl + ' von ' + faelle.length + ' Prüffällen erfüllt.' };
  }

  const modelle = Object.fromEntries(codes.map(code => [code, fuer(code, vorlagen[code])])) as Record<Aufgabe, ReturnType<typeof fuer>>;
  const istProjekt = (p: unknown): p is Projekt => {
    if (typeof p !== 'object' || !p) return false;
    const code = aufgabeVon(p as Projekt);
    if (code === 'eigen') {
      const projekt = p as Projekt;
      return eigenerEntwurf(projekt) && fuerProjekt(projekt).istProjekt(projekt);
    }
    return istAufgabe(code) && !(p as Projekt).entwurf && modelle[code].istProjekt(p);
  };
  const fuerProjekt = (p: Projekt) => p.entwurf ? fuer('eigen', entwurfsvorlage(p)) : modelle[vorlagenCode(p)];
  return { ...modelle.alarm, modelle, codes, aufgabeVon, istAufgabe, istModus, istProjekt, fuerProjekt, klemmenLeisten, klemmenNummerieren, klemmeVerschieben, klemmeLeisteSetzen, klemmeBruecke,
    katalog, istKatalog, benutzbar, istDrehstromMotorschutz, bauteiltausch, bauteilErsetzen, kabelName, neuesKabelKennzeichen, eigenBasis, istEigenesGeraet, eigenesGeraetEinsetzen, meterProEinheit, kabellaenge, materialliste, fehlerAktiv, fehlendeBauteile, diagnoseKopie, diagnoseMessung, beispiele, istBeispiel, beispiel, uebungsreihe, amperemeterEinsetzen, fehlerarten, fehlerStellen, kontaktPins, orthogonal, leitungsKnicke, kreuzungen, leer, kopie, einfuegen, ausSchaltplan, kennzeichenAendern, gruppeKopieren, punktVerschieben, aderHochstand, naechsteAder, abzweigen, entfernen, exportieren, importieren, importierePaket, eigeneGeraeteVon, STAENDE_MAX, STAND_NAME_MAX, istStand, listenNamen, listeZeilen, listeCsv, lernkopie, lernBeschriftungSetzen, faelleVon, pruefen, leiter, aderfarben, istAderfarbe, istKennzeichen, austauschErsatz, austauschPlan, austauschen };
})();
