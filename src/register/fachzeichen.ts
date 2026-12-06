/*! ERZEUGT — NICHT VON HAND ÄNDERN. Quelle: src/register/fachzeichen.ts (npm run bauen:ts). */
/* ============================================================================
 * register/fachzeichen.js — die elektrotechnischen Symbole an einer Stelle
 * ----------------------------------------------------------------------------
 * ERZEUGT — NICHT VON HAND ÄNDERN.
 * Die Quelle ist `src/register/fachzeichen.ts`. `npm run bauen:ts` schreibt
 * daraus `quell/register/fachzeichen.js`. Wer das .js bearbeitet, verliert die
 * Änderung beim nächsten Bauen; `pruefungen/lauf/test105.mts` meldet es vorher.
 * ----------------------------------------------------------------------------
 * WAS HIER STEHT UND WAS NICHT
 *
 * Hier stehen die Fachzeichen: Form, Name, Gruppe, Anschlüsse. Ein Register
 * beschreibt, es rechnet nicht — der Schaltplan-Editor zeichnet damit, die
 * Lernmodi fragen damit ab, die Aufgaben bauen damit. Keiner von ihnen hat
 * eine eigene Symbolliste, und genau das ist der Zweck (L34: ein Wert an
 * zwei Stellen ist einer zu viel).
 *
 * EHRLICH ZUR NORM. Diese Zeichen sind an IEC 60617 / EN 60617 angelehnt und
 * für die AUSBILDUNG gedacht. Sie sind keine geprüfte Normbibliothek, und
 * Redion trifft keine normativen Entscheidungen (E128). Was die Bibliothek
 * zusagt, ist etwas Kleineres und Nachprüfbares: INNERHALB dieser Bibliothek
 * sind die Grössen einheitlich — jedes Zeichen sitzt im selben Raster, und
 * gleiche Bauteilfamilien haben gleiche Kästen. Ein Plan sieht dadurch
 * ruhig aus, ohne dass jemand etwas verspricht, das er nicht halten kann.
 *
 * DAS RASTER. Alles rechnet in Vielfachen von `RASTER` (10). Ein Zeichen hat
 * eine Breite und Höhe in Pixeln, und jeder Anschluss liegt auf einem
 * Rasterpunkt am Rand. Nur dadurch können Leitungen später magnetisch
 * einrasten, ohne dass jemand Koordinaten von Hand nachmisst.
 *
 * DIE ANSCHLUSSNUMMERN sind die üblichen aus der Ausbildung: 1/2 am Öffner,
 * 3/4 am Schliesser, A1/A2 an der Spule, L/N am Netz. Sie sind ein VORSCHLAG
 * je Zeichen; im Plan lassen sie sich überschreiben (Punkt 18), denn ein
 * Klemmenplan kennt andere Nummern als eine Übung.
 * ==========================================================================*/

const ElektroFachzeichen = (() => {

  /** Feinraster in Pixeln. Alle Zeichen und Anschlüsse liegen darauf. */
  const RASTER = 10;

  /** Ein Anschluss: Nummer wie im Plan, Lage am Rand des Zeichens. */
  type Anschluss = { nr: string; x: number; y: number };

  /** Ein Fachzeichen. `pfad` sind SVG-Pfade im eigenen Kasten (0,0)–(w,h). */
  type Zeichen = {
    id: string;
    name: string;
    gruppe: string;
    /** Vorschlag für das Betriebsmittelkennzeichen: S, K, F, M, … */
    kennbuchstabe: string;
    w: number;
    h: number;
    pfad: string[];
    anschluesse: Anschluss[];
    /** Beschriftung IM Zeichen (z. B. „M" im Motorkreis). */
    beschriftung?: Array<{ x: number; y: number; t: string; gross?: boolean }>;
    /** Kreise, die sich als Pfad schlecht schreiben lassen. */
    kreise?: Array<{ cx: number; cy: number; r: number; voll?: boolean }>;
    /** Gefüllte Flächen (E789): der halbe Kreis des AP-Schalters, das
        Dreieck der Unterverteilung. Pfade, die nicht nur Strich sind. */
    flaechen?: string[];
    /** Ein Satz für den Lernmodus — was das Bauteil tut. */
    erklaerung: string;
    /**
     * Klemmen, die FRÜHER anders hiessen oder anders lagen (E738, L252).
     * Alter Name → wo er lag (im ungedrehten Zeichen) und wie die Klemme
     * dort heute heisst. Nur für Zeichen, deren Klemmen sich geändert haben,
     * nachdem schon Pläne damit gespeichert sein konnten. Gelesen wird es
     * ausschliesslich von `klemmeFuer`; gespeichert wird nichts um.
     */
    frueher?: Record<string, Array<{ x: number; y: number; heute: string }>>;
  };

  const GRUPPEN: Array<[string, string, string]> = [
    /* Kennung        Name                 Zeichen */
    ['schalter',      'Schalter',          '⎔'],
    ['kontakte',      'Kontakte',          '⌇'],
    ['relais',        'Relais und Schütze', '▭'],
    ['schutz',        'Schutzgeräte',      '⏻'],
    ['motoren',       'Motoren',           'Ⓜ'],
    ['messen',        'Messgeräte',        'Ⓥ'],
    ['sensoren',      'Sensoren',          '◈'],
    ['quellen',       'Quellen und Erde',  '⏦'],
    ['passiv',        'Passive Bauteile',  '▬'],
    ['halbleiter',    'Halbleiter',        '▷'],
    ['melder',        'Lampen und Melder', '⊗'],
    ['stecker',       'Steckvorrichtungen', '⊃'],
    ['leitungen',     'Leitungen',         '┼'],
    /* Die Schweizer Schalterschemas und Bauplansymbole. Sie sind eine eigene
       Gruppe und nicht unter „Schalter" gemischt, weil sie eine andere
       DARSTELLUNG derselben Sache sind: im Bauplan zeichnet man den Schalter
       als Kreis am Ort, im Stromlaufschema als Kontakt im Kreis. Wer beides
       durcheinanderwirft, zeichnet einen Plan, den niemand liest. */
    ['ch-schema',     'Schalterschemas CH', '⓪'],
    ['ch-bauplan',    'Bauplan CH',        '⌂']
  ];

  /* Kurzschreibweisen, damit die Liste unten lesbar bleibt. */
  const senkrecht = (x: number, von: number, bis: number) => `M${x},${von} V${bis}`;
  const waagrecht = (y: number, von: number, bis: number) => `M${von},${y} H${bis}`;

  /* Ein Schalterarm im Bauplan (E789): vom Rand des Kreises um (cx, cy, r)
     unter dem Winkel `grad` (0 = rechts, −45 = rechts oben, SVG-y nach
     unten) `lang` hinaus, am Ende die Fahne quer dazu. Die Fahne steht im
     Uhrzeigersinn; `gegen` legt sie auf die andere Seite — so werden die
     beiden Arme von Sch 1 spiegelgleich und die von Sch 3 punktgleich, wie
     im Lehrmittel (Fachzeichnen Teil 1, 14.1). */
  const auf1 = (n: number): number => Math.round(n * 10) / 10;
  const arm = (cx: number, cy: number, r: number, grad: number,
               lang = 10, fahne = 5, gegen = false): string => {
    const a = grad * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    const x1 = cx + dx * r, y1 = cy + dy * r;
    const x2 = cx + dx * (r + lang), y2 = cy + dy * (r + lang);
    const fx = gegen ? dy : -dy, fy = gegen ? -dx : dx;
    return `M${auf1(x1)},${auf1(y1)} L${auf1(x2)},${auf1(y2)}` +
      (fahne ? ` l${auf1(fx * fahne)},${auf1(fy * fahne)}` : '');
  };

  const EINGEBAUT: Zeichen[] = [

    /* ---- Schalter -------------------------------------------------------- */
    {
      id: 'schliesser', name: 'Schliesser', gruppe: 'kontakte', kennbuchstabe: 'S',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 12, 28), senkrecht(20, 44, 60),
             'M20,44 L32,14'],
      anschluesse: [{ nr: '3', x: 20, y: 0 }, { nr: '4', x: 20, y: 60 }],
      erklaerung: 'Offen in Ruhe. Schliesst, wenn betätigt wird.'
    },
    {
      id: 'oeffner', name: 'Öffner', gruppe: 'kontakte', kennbuchstabe: 'S',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), senkrecht(20, 44, 60),
             'M20,44 L32,14', waagrecht(16, 26, 38)],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Geschlossen in Ruhe. Öffnet, wenn betätigt wird.'
    },
    {
      id: 'wechsler', name: 'Wechsler', gruppe: 'kontakte', kennbuchstabe: 'S',
      w: 60, h: 60,
      pfad: [senkrecht(10, 0, 16), senkrecht(50, 0, 16),
             waagrecht(16, 4, 18), waagrecht(16, 44, 58),
             senkrecht(30, 44, 60), 'M30,44 L14,16'],
      anschluesse: [{ nr: '11', x: 30, y: 60 }, { nr: '12', x: 10, y: 0 },
                    { nr: '14', x: 50, y: 0 }],
      erklaerung: 'Ein gemeinsamer Anschluss, der zwischen zwei Wegen umschaltet.'
    },
    {
      id: 'taster-schliesser', name: 'Taster (Schliesser)', gruppe: 'schalter', kennbuchstabe: 'S',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 12, 28), senkrecht(20, 44, 60),
             'M20,44 L32,14', senkrecht(32, 6, 14), waagrecht(6, 26, 38)],
      anschluesse: [{ nr: '3', x: 20, y: 0 }, { nr: '4', x: 20, y: 60 }],
      erklaerung: 'Schliesst nur, solange gedrückt wird. Fällt danach zurück.'
    },
    {
      id: 'taster-oeffner', name: 'Taster (Öffner)', gruppe: 'schalter', kennbuchstabe: 'S',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), senkrecht(20, 44, 60),
             'M20,44 L32,14', waagrecht(16, 26, 38), senkrecht(32, 6, 14),
             waagrecht(6, 26, 38)],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Öffnet nur, solange gedrückt wird — zum Beispiel ein Stopp-Taster.'
    },
    {
      id: 'ausschalter', name: 'Ausschalter', gruppe: 'schalter', kennbuchstabe: 'S',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), senkrecht(20, 44, 60), 'M20,44 L32,14',
             waagrecht(16, 12, 28)],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Schaltet eine Leuchte von einer Stelle aus ein und aus.'
    },
    {
      id: 'wechselschalter', name: 'Wechselschalter', gruppe: 'schalter', kennbuchstabe: 'S',
      w: 60, h: 60,
      pfad: [senkrecht(10, 0, 16), senkrecht(50, 0, 16),
             senkrecht(30, 44, 60), 'M30,44 L14,16',
             waagrecht(16, 4, 18), waagrecht(16, 44, 58)],
      anschluesse: [{ nr: 'L', x: 30, y: 60 }, { nr: '1', x: 10, y: 0 },
                    { nr: '2', x: 50, y: 0 }],
      erklaerung: 'Eine Leuchte von zwei Stellen aus schalten — immer zu zweit verbaut.'
    },
    {
      id: 'kreuzschalter', name: 'Kreuzschalter', gruppe: 'schalter', kennbuchstabe: 'S',
      w: 60, h: 60,
      pfad: [senkrecht(10, 0, 18), senkrecht(50, 0, 18),
             senkrecht(10, 42, 60), senkrecht(50, 42, 60),
             'M10,42 L50,18', 'M50,42 L10,18'],
      anschluesse: [{ nr: '1', x: 10, y: 0 }, { nr: '2', x: 50, y: 0 },
                    { nr: '3', x: 10, y: 60 }, { nr: '4', x: 50, y: 60 }],
      erklaerung: 'Kommt zwischen zwei Wechselschalter, damit von drei und mehr Stellen geschaltet wird.'
    },
    {
      id: 'serienschalter', name: 'Serienschalter', gruppe: 'schalter', kennbuchstabe: 'S',
      w: 60, h: 60,
      pfad: [senkrecht(30, 44, 60), senkrecht(10, 0, 16), senkrecht(50, 0, 16),
             'M30,44 L14,16', 'M30,44 L46,16',
             waagrecht(16, 4, 18), waagrecht(16, 44, 58)],
      anschluesse: [{ nr: 'L', x: 30, y: 60 }, { nr: '1', x: 10, y: 0 },
                    { nr: '2', x: 50, y: 0 }],
      erklaerung: 'Zwei Leuchten getrennt schalten, zum Beispiel Bad und Spiegel.'
    },
    {
      id: 'hauptschalter', name: 'Hauptschalter', gruppe: 'schalter', kennbuchstabe: 'Q',
      w: 60, h: 60,
      pfad: [senkrecht(10, 0, 16), senkrecht(30, 0, 16), senkrecht(50, 0, 16),
             senkrecht(10, 44, 60), senkrecht(30, 44, 60), senkrecht(50, 44, 60),
             'M10,44 L20,14', 'M30,44 L40,14', 'M50,44 L60,14',
             'M18,20 L54,32'],
      anschluesse: [{ nr: '1', x: 10, y: 0 }, { nr: '3', x: 30, y: 0 }, { nr: '5', x: 50, y: 0 },
                    { nr: '2', x: 10, y: 60 }, { nr: '4', x: 30, y: 60 }, { nr: '6', x: 50, y: 60 }],
      erklaerung: 'Trennt alle Aussenleiter gemeinsam vom Netz.'
    },
    {
      id: 'notaus', name: 'Not-Halt', gruppe: 'schalter', kennbuchstabe: 'S',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), senkrecht(20, 44, 60),
             'M20,44 L32,14', waagrecht(16, 26, 38), senkrecht(32, 8, 14)],
      kreise: [{ cx: 32, cy: 6, r: 5 }],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Öffner mit Rastung: bleibt gedrückt, bis er entriegelt wird.'
    },
    {
      id: 'endschalter', name: 'Positionsschalter', gruppe: 'schalter', kennbuchstabe: 'S',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 12, 28), senkrecht(20, 44, 60),
             'M20,44 L32,14', senkrecht(32, 4, 14), waagrecht(4, 27, 37)],
      anschluesse: [{ nr: '3', x: 20, y: 0 }, { nr: '4', x: 20, y: 60 }],
      erklaerung: 'Wird von einem Maschinenteil betätigt, das eine Endlage erreicht.'
    },
    {
      id: 'positionsschalter', name: 'Positionsschalter (Schliesser 13–14)', gruppe: 'schalter', kennbuchstabe: 'B',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 12, 28), senkrecht(20, 44, 60),
             'M20,44 L32,14', senkrecht(32, 4, 14), waagrecht(4, 27, 37)],
      anschluesse: [{ nr: '13', x: 20, y: 0 }, { nr: '14', x: 20, y: 60 }],
      erklaerung: 'Schliesser, den ein Maschinenteil in der Endlage betätigt. Er bleibt in seiner Stellung stehen.'
    },
    {
      id: 'wahlschalter', name: 'Wahlschalter (C 1 2)', gruppe: 'schalter', kennbuchstabe: 'S',
      w: 60, h: 60,
      pfad: [senkrecht(10, 0, 16), senkrecht(50, 0, 16),
             senkrecht(30, 44, 60), 'M30,44 L14,16',
             waagrecht(16, 4, 18), waagrecht(16, 44, 58)],
      anschluesse: [{ nr: 'C', x: 30, y: 60 }, { nr: '1', x: 10, y: 0 }, { nr: '2', x: 50, y: 0 }],
      erklaerung: 'Drei Stellungen: in Stellung 1 verbindet C mit 1, in Stellung 2 mit 2, in 0 mit nichts.'
    },

    /* ---- Relais und Schütze ---------------------------------------------- */
    {
      id: 'spule', name: 'Relaisspule', gruppe: 'relais', kennbuchstabe: 'K',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 18), senkrecht(20, 42, 60),
             'M6,18 H34 V42 H6 Z'],
      anschluesse: [{ nr: 'A1', x: 20, y: 0 }, { nr: 'A2', x: 20, y: 60 }],
      erklaerung: 'Wird sie bestromt, ziehen alle Kontakte desselben Kennzeichens an.'
    },
    {
      id: 'spule-anzugsverzoegert', name: 'Zeitrelais, anzugsverzögert', gruppe: 'relais', kennbuchstabe: 'K',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 18), senkrecht(20, 42, 60),
             'M6,18 H34 V42 H6 Z', 'M12,24 L12,36 L22,36'],
      anschluesse: [{ nr: 'A1', x: 20, y: 0 }, { nr: 'A2', x: 20, y: 60 }],
      erklaerung: 'Zieht erst nach der eingestellten Zeit an. Fällt sofort ab.'
    },
    {
      id: 'spule-abfallverzoegert', name: 'Zeitrelais, abfallverzögert', gruppe: 'relais', kennbuchstabe: 'K',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 18), senkrecht(20, 42, 60),
             'M6,18 H34 V42 H6 Z', 'M28,24 L28,36 L18,36'],
      anschluesse: [{ nr: 'A1', x: 20, y: 0 }, { nr: 'A2', x: 20, y: 60 }],
      erklaerung: 'Zieht sofort an. Fällt erst nach der eingestellten Zeit ab.'
    },
    {
      id: 'schuetz-hauptkontakt', name: 'Schütz-Hauptkontakt', gruppe: 'relais', kennbuchstabe: 'K',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 12, 28), senkrecht(20, 44, 60),
             'M20,44 L32,14', 'M26,26 L34,22'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Trägt den Motorstrom. Der Bogen zeigt die Löschkammer.'
    },
    {
      id: 'schuetz-schliesser', name: 'Schütz-Schliesser (Hilfskontakt)', gruppe: 'relais', kennbuchstabe: 'K',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 12, 28), senkrecht(20, 44, 60),
             'M20,44 L32,14'],
      anschluesse: [{ nr: '13', x: 20, y: 0 }, { nr: '14', x: 20, y: 60 }],
      erklaerung: 'Schliesst, wenn das Schütz anzieht — der Kontakt der Selbsthaltung.'
    },
    {
      id: 'schuetz-oeffner', name: 'Schütz-Öffner (Hilfskontakt)', gruppe: 'relais', kennbuchstabe: 'K',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), senkrecht(20, 44, 60),
             'M20,44 L32,14', waagrecht(16, 26, 38)],
      anschluesse: [{ nr: '21', x: 20, y: 0 }, { nr: '22', x: 20, y: 60 }],
      erklaerung: 'Öffnet, wenn das Schütz anzieht — für die gegenseitige Verriegelung.'
    },

    /* ---- Schutzgeräte ---------------------------------------------------- */
    {
      id: 'sicherung', name: 'Sicherung', gruppe: 'schutz', kennbuchstabe: 'F',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 18), senkrecht(20, 42, 60),
             'M12,18 H28 V42 H12 Z', senkrecht(20, 18, 42)],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Schmilzt bei zu hohem Strom und trennt den Kreis dauerhaft.'
    },
    {
      id: 'leitungsschutzschalter', name: 'Leitungsschutzschalter', gruppe: 'schutz', kennbuchstabe: 'F',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 12, 28), senkrecht(20, 44, 60),
             'M20,44 L32,14', 'M27,22 a5,5 0 1,1 7,3'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Schaltet bei Überlast und Kurzschluss ab. Lässt sich wieder einschalten.'
    },
    {
      id: 'fi-schutzschalter', name: 'Fehlerstrom-Schutzschalter', gruppe: 'schutz', kennbuchstabe: 'F',
      w: 60, h: 70,
      pfad: ['M4,10 H56 V60 H4 Z',
             senkrecht(10, 0, 10), senkrecht(30, 0, 10), senkrecht(50, 0, 10),
             senkrecht(10, 60, 70), senkrecht(30, 60, 70), senkrecht(50, 60, 70),
             'M12,44 a18,18 0 0,1 36,0'],
      beschriftung: [{ x: 30, y: 30, t: 'I∆n' }],
      /* ZWEIMAL „N" GING NICHT.
         Auf dem echten Gerät sind Eingang und Ausgang des Neutralleiters
         beide mit N beschriftet, und genau so stand es hier. In der
         Netzliste heisst eine Klemme aber `k:teil:nr` — zwei Klemmen mit
         demselben `nr` sind damit DASSELBE Netz, und der Neutralleiter war
         im FI dauerhaft durchverbunden. Er konnte gar nicht abschalten.
         Der Ausgang heisst deshalb `N2`. */
      anschluesse: [{ nr: '1', x: 10, y: 0 }, { nr: '3', x: 30, y: 0 }, { nr: 'N', x: 50, y: 0 },
                    { nr: '2', x: 10, y: 70 }, { nr: '4', x: 30, y: 70 }, { nr: 'N2', x: 50, y: 70 }],
      /* Ein Plan von vor E735 trägt am unteren Neutralleiter `N` — und `N`
         ist heute der OBERE. Unterscheiden lässt sich das nur am Ort: was
         unten bei (50,70) als `N` gespeichert ist, ist N2 (E738). */
      frueher: { N: [{ x: 50, y: 70, heute: 'N2' }] },
      erklaerung: 'Vergleicht hin- und rückfliessenden Strom und schaltet bei Differenz ab. Oben N, unten N2 — auf dem Gerät steht beide Male N.'
    },
    {
      id: 'motorschutzschalter', name: 'Motorschutzschalter', gruppe: 'schutz', kennbuchstabe: 'Q',
      w: 60, h: 60,
      pfad: [senkrecht(10, 0, 16), senkrecht(30, 0, 16), senkrecht(50, 0, 16),
             senkrecht(10, 44, 60), senkrecht(30, 44, 60), senkrecht(50, 44, 60),
             'M10,44 L20,14', 'M30,44 L40,14', 'M50,44 L60,14',
             'M18,20 L54,32', 'M6,50 H14 M6,46 V54'],
      anschluesse: [{ nr: '1', x: 10, y: 0 }, { nr: '3', x: 30, y: 0 }, { nr: '5', x: 50, y: 0 },
                    { nr: '2', x: 10, y: 60 }, { nr: '4', x: 30, y: 60 }, { nr: '6', x: 50, y: 60 }],
      erklaerung: 'Schützt den Motor gegen Überlast und Kurzschluss, dreipolig.'
    },
    {
      id: 'thermorelais', name: 'Thermisches Überlastrelais', gruppe: 'schutz', kennbuchstabe: 'F',
      w: 60, h: 60,
      pfad: ['M6,14 H54 V46 H6 Z',
             senkrecht(10, 0, 14), senkrecht(30, 0, 14), senkrecht(50, 0, 14),
             senkrecht(10, 46, 60), senkrecht(30, 46, 60), senkrecht(50, 46, 60),
             'M14,36 h10 v-12 h12 v12 h10'],
      anschluesse: [{ nr: '1', x: 10, y: 0 }, { nr: '3', x: 30, y: 0 }, { nr: '5', x: 50, y: 0 },
                    { nr: '2', x: 10, y: 60 }, { nr: '4', x: 30, y: 60 }, { nr: '6', x: 50, y: 60 }],
      erklaerung: 'Ein Bimetall biegt sich bei Überlast und löst über den Hilfskontakt 95/96 aus.'
    },
    {
      id: 'ueberspannungsableiter', name: 'Überspannungsableiter', gruppe: 'schutz', kennbuchstabe: 'F',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), senkrecht(20, 44, 60),
             'M10,16 H30 V44 H10 Z', 'M14,24 L26,30 L14,36'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: 'PE', x: 20, y: 60 }],
      erklaerung: 'Leitet Überspannungen aus Blitz oder Schalthandlungen zur Erde ab.'
    },

    /* ---- Motoren --------------------------------------------------------- */
    {
      id: 'motor-drehstrom', name: 'Drehstrommotor', gruppe: 'motoren', kennbuchstabe: 'M',
      w: 60, h: 70,
      kreise: [{ cx: 30, cy: 35, r: 25 }],
      pfad: [senkrecht(10, 0, 16), senkrecht(30, 0, 10), senkrecht(50, 0, 16)],
      beschriftung: [{ x: 30, y: 32, t: 'M', gross: true }, { x: 30, y: 48, t: '3 ~' }],
      anschluesse: [{ nr: 'U1', x: 10, y: 0 }, { nr: 'V1', x: 30, y: 0 }, { nr: 'W1', x: 50, y: 0 }],
      erklaerung: 'Der übliche Antrieb im Betrieb: drei Wicklungen, Drehfeld, kein Anlaufhelfer nötig. Mit drei Anschlüssen gezeichnet heisst: die Brücken sitzen schon.'
    },
    {
      /* Das Klemmenbrett ist im Unterricht ein eigenes Zeichen und nicht nur
         eine Innenansicht des Motors: gezeichnet wird, wo die BRÜCKEN sitzen.
         Erst sie entscheiden, ob am Strang 230 V oder 400 V liegen — und das
         ist die Aufgabe, nicht der Motor. Deshalb sechs Klemmen in zwei
         Reihen, so wie sie auf dem Brett wirklich liegen: oben U1 V1 W1,
         unten W2 U2 V2. Die untere Reihe ist gegen die obere versetzt, und
         das ist kein Schönheitsfehler — genau dadurch wird die Dreieckbrücke
         zu drei geraden Stegen statt zu drei gekreuzten Drähten. */
      id: 'motor-klemmenbrett', name: 'Klemmenbrett Motor', gruppe: 'motoren', kennbuchstabe: 'M',
      w: 140, h: 90,
      pfad: ['M10,20 H130 V70 H10 Z',
             senkrecht(10, 0, 20), senkrecht(50, 0, 20), senkrecht(90, 0, 20),
             senkrecht(50, 70, 90), senkrecht(90, 70, 90), senkrecht(130, 70, 90),
             senkrecht(10, 70, 90)],
      kreise: [{ cx: 10, cy: 20, r: 3 }, { cx: 50, cy: 20, r: 3 }, { cx: 90, cy: 20, r: 3 },
               { cx: 50, cy: 70, r: 3 }, { cx: 90, cy: 70, r: 3 }, { cx: 130, cy: 70, r: 3 },
               { cx: 10, cy: 70, r: 3 }],
      beschriftung: [{ x: 10, y: 34, t: 'U1' }, { x: 50, y: 34, t: 'V1' }, { x: 90, y: 34, t: 'W1' },
                     { x: 50, y: 62, t: 'W2' }, { x: 90, y: 62, t: 'U2' }, { x: 130, y: 62, t: 'V2' },
                     { x: 14, y: 62, t: 'PE' }],
      /* Die siebte Klemme ist der Erdungsbolzen. Er gehört auf das Bild,
         weil er auf dem Brett ist — und weil ein Klemmenbrett ohne ihn
         zeichnen liesse, was man nicht anschliessen darf: einen Motor der
         Schutzklasse I ohne Schutzleiter. */
      anschluesse: [{ nr: 'U1', x: 10, y: 0 }, { nr: 'V1', x: 50, y: 0 }, { nr: 'W1', x: 90, y: 0 },
                    { nr: 'W2', x: 50, y: 90 }, { nr: 'U2', x: 90, y: 90 }, { nr: 'V2', x: 130, y: 90 },
                    { nr: 'PE', x: 10, y: 90 }],
      erklaerung: 'Die sechs Wicklungsenden des Drehstrommotors und der Erdungsbolzen. Die Brücken machen daraus Stern (230 V am Strang) oder Dreieck (400 V am Strang).'
    },
    {
      id: 'motor-wechselstrom', name: 'Wechselstrommotor', gruppe: 'motoren', kennbuchstabe: 'M',
      w: 60, h: 70,
      kreise: [{ cx: 30, cy: 35, r: 25 }],
      pfad: [senkrecht(20, 0, 12), senkrecht(40, 0, 12)],
      beschriftung: [{ x: 30, y: 32, t: 'M', gross: true }, { x: 30, y: 48, t: '1 ~' }],
      anschluesse: [{ nr: 'U1', x: 20, y: 0 }, { nr: 'U2', x: 40, y: 0 }],
      erklaerung: 'Einphasig, meist mit Kondensator als Hilfswicklung.'
    },
    {
      id: 'motor-gleichstrom', name: 'Gleichstrommotor', gruppe: 'motoren', kennbuchstabe: 'M',
      w: 60, h: 70,
      kreise: [{ cx: 30, cy: 35, r: 25 }],
      pfad: [senkrecht(20, 0, 12), senkrecht(40, 0, 12)],
      beschriftung: [{ x: 30, y: 32, t: 'M', gross: true }, { x: 30, y: 48, t: '=' }],
      anschluesse: [{ nr: 'A1', x: 20, y: 0 }, { nr: 'A2', x: 40, y: 0 }],
      erklaerung: 'Drehzahl über die Spannung, Drehrichtung über die Polung.'
    },
    {
      id: 'generator', name: 'Generator', gruppe: 'motoren', kennbuchstabe: 'G',
      w: 60, h: 70,
      kreise: [{ cx: 30, cy: 35, r: 25 }],
      pfad: [senkrecht(20, 0, 12), senkrecht(40, 0, 12)],
      beschriftung: [{ x: 30, y: 40, t: 'G', gross: true }],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 40, y: 0 }],
      erklaerung: 'Wandelt mechanische Energie in elektrische — der Motor rückwärts.'
    },

    /* ---- Messgeräte ------------------------------------------------------ */
    {
      id: 'voltmeter', name: 'Voltmeter', gruppe: 'messen', kennbuchstabe: 'P',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 22 }],
      pfad: [waagrecht(30, 0, 8), waagrecht(30, 52, 60)],
      beschriftung: [{ x: 30, y: 36, t: 'V', gross: true }],
      anschluesse: [{ nr: '+', x: 0, y: 30 }, { nr: '−', x: 60, y: 30 }],
      erklaerung: 'Misst die Spannung. Wird PARALLEL zum Bauteil geschaltet.'
    },
    {
      id: 'amperemeter', name: 'Amperemeter', gruppe: 'messen', kennbuchstabe: 'P',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 22 }],
      pfad: [waagrecht(30, 0, 8), waagrecht(30, 52, 60)],
      beschriftung: [{ x: 30, y: 36, t: 'A', gross: true }],
      anschluesse: [{ nr: '+', x: 0, y: 30 }, { nr: '−', x: 60, y: 30 }],
      erklaerung: 'Misst den Strom. Wird IN REIHE in den Kreis geschaltet.'
    },
    {
      id: 'ohmmeter', name: 'Ohmmeter', gruppe: 'messen', kennbuchstabe: 'P',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 22 }],
      pfad: [waagrecht(30, 0, 8), waagrecht(30, 52, 60)],
      beschriftung: [{ x: 30, y: 36, t: 'Ω', gross: true }],
      anschluesse: [{ nr: '1', x: 0, y: 30 }, { nr: '2', x: 60, y: 30 }],
      erklaerung: 'Misst den Widerstand — nur am spannungsfreien Bauteil.'
    },
    {
      id: 'wattmeter', name: 'Wattmeter', gruppe: 'messen', kennbuchstabe: 'P',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 22 }],
      pfad: [waagrecht(30, 0, 8), waagrecht(30, 52, 60)],
      beschriftung: [{ x: 30, y: 36, t: 'W', gross: true }],
      anschluesse: [{ nr: '1', x: 0, y: 30 }, { nr: '2', x: 60, y: 30 }],
      erklaerung: 'Misst die Wirkleistung — braucht Strom- und Spannungspfad.'
    },
    {
      id: 'zaehler', name: 'Energiezähler', gruppe: 'messen', kennbuchstabe: 'P',
      w: 60, h: 60,
      pfad: ['M6,12 H54 V48 H6 Z', waagrecht(30, 0, 6), waagrecht(30, 54, 60)],
      beschriftung: [{ x: 30, y: 36, t: 'kWh', gross: true }],
      anschluesse: [{ nr: '1', x: 0, y: 30 }, { nr: '2', x: 60, y: 30 }],
      erklaerung: 'Zählt die verbrauchte Energie über die Zeit.'
    },
    {
      id: 'frequenzmesser', name: 'Frequenzmesser', gruppe: 'messen', kennbuchstabe: 'P',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 22 }],
      pfad: [waagrecht(30, 0, 8), waagrecht(30, 52, 60)],
      beschriftung: [{ x: 30, y: 36, t: 'Hz', gross: true }],
      anschluesse: [{ nr: '1', x: 0, y: 30 }, { nr: '2', x: 60, y: 30 }],
      erklaerung: 'Misst, wie oft die Wechselspannung je Sekunde die Richtung wechselt.'
    },

    /* ---- Sensoren -------------------------------------------------------- */
    {
      id: 'naeherungsschalter', name: 'Näherungsschalter', gruppe: 'sensoren', kennbuchstabe: 'B',
      w: 60, h: 60,
      pfad: [senkrecht(30, 0, 12), senkrecht(30, 48, 60),
             'M30,12 L52,30 L30,48 L8,30 Z'],
      anschluesse: [{ nr: '1', x: 30, y: 0 }, { nr: '4', x: 30, y: 60 }],
      erklaerung: 'Schaltet berührungslos, wenn ein Gegenstand nahe genug kommt.'
    },
    {
      id: 'temperaturfuehler', name: 'Temperaturfühler', gruppe: 'sensoren', kennbuchstabe: 'B',
      w: 60, h: 60,
      pfad: [senkrecht(30, 0, 14), senkrecht(30, 46, 60),
             'M14,14 H46 V46 H14 Z', 'M20,40 L40,20', waagrecht(20, 34, 40)],
      beschriftung: [{ x: 30, y: 42, t: 'θ' }],
      anschluesse: [{ nr: '1', x: 30, y: 0 }, { nr: '2', x: 30, y: 60 }],
      erklaerung: 'Sein Widerstand ändert sich mit der Temperatur.'
    },
    {
      id: 'drucksensor', name: 'Druckschalter', gruppe: 'sensoren', kennbuchstabe: 'B',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 12, 28), senkrecht(20, 44, 60),
             'M20,44 L32,14', senkrecht(32, 6, 14), 'M26,6 a6,6 0 0,1 12,0'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Schaltet, wenn der eingestellte Druck erreicht ist.'
    },
    {
      id: 'lichtschranke', name: 'Lichtschranke', gruppe: 'sensoren', kennbuchstabe: 'B',
      w: 60, h: 60,
      pfad: ['M4,20 H20 V40 H4 Z', 'M40,20 H56 V40 H40 Z',
             'M22,30 H38', 'M30,26 L38,30 L30,34',
             senkrecht(10, 40, 60), senkrecht(50, 40, 60)],
      anschluesse: [{ nr: '1', x: 10, y: 60 }, { nr: '4', x: 50, y: 60 }],
      erklaerung: 'Sender und Empfänger. Wird der Strahl unterbrochen, schaltet sie.'
    },
    {
      id: 'bewegungsmelder', name: 'Bewegungsmelder', gruppe: 'sensoren', kennbuchstabe: 'B',
      w: 60, h: 60,
      pfad: ['M14,14 H46 V44 H14 Z', senkrecht(30, 0, 14), senkrecht(30, 44, 60),
             'M20,34 a10,10 0 0,1 20,0'],
      beschriftung: [{ x: 30, y: 42, t: 'IR' }],
      anschluesse: [{ nr: 'L', x: 30, y: 0 }, { nr: 'L′', x: 30, y: 60 }],
      erklaerung: 'Erkennt Wärmebewegung und schaltet für eine eingestellte Zeit ein.'
    },

    /* ---- Quellen und Erde ------------------------------------------------ */
    {
      id: 'batterie', name: 'Batterie', gruppe: 'quellen', kennbuchstabe: 'G',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 22), senkrecht(20, 38, 60),
             waagrecht(22, 6, 34), waagrecht(28, 13, 27),
             waagrecht(32, 6, 34), waagrecht(38, 13, 27)],
      anschluesse: [{ nr: '+', x: 20, y: 0 }, { nr: '−', x: 20, y: 60 }],
      erklaerung: 'Gleichspannungsquelle. Der lange Strich ist der Pluspol.'
    },
    {
      id: 'gleichspannung', name: 'Gleichspannungsquelle', gruppe: 'quellen', kennbuchstabe: 'G',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 22 }],
      pfad: [senkrecht(30, 0, 8), senkrecht(30, 52, 60),
             waagrecht(26, 18, 42), 'M20,34 h5 M28,34 h5 M36,34 h5'],
      anschluesse: [{ nr: '+', x: 30, y: 0 }, { nr: '−', x: 30, y: 60 }],
      erklaerung: 'Liefert eine gleichbleibende Spannung.'
    },
    {
      id: 'wechselspannung', name: 'Wechselspannungsquelle', gruppe: 'quellen', kennbuchstabe: 'G',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 22 }],
      pfad: [senkrecht(30, 0, 8), senkrecht(30, 52, 60),
             'M16,30 a7,7 0 0,1 14,0 a7,7 0 0,0 14,0'],
      anschluesse: [{ nr: 'L', x: 30, y: 0 }, { nr: 'N', x: 30, y: 60 }],
      erklaerung: 'Liefert eine Spannung, die ihre Richtung regelmässig wechselt.'
    },
    {
      /* Das Netz, an dem die Schweiz hängt: 3 × 400/230 V. Fünf Klemmen,
         weil eine Installation fünf Leiter hat — und weil der häufigste
         Anfängerfehler darin besteht, N und PE für dasselbe zu halten. Sie
         SIND am Sternpunkt verbunden, und trotzdem darf man sie nicht
         tauschen; mit nur vier Klemmen liesse sich das gar nicht zeigen. */
      id: 'drehstromquelle', name: 'Drehstromquelle 3 × 400/230 V', gruppe: 'quellen', kennbuchstabe: 'G',
      w: 160, h: 80,
      kreise: [{ cx: 70, cy: 30, r: 24 }],
      pfad: ['M56,30 a7,7 0 0,1 14,0 a7,7 0 0,0 14,0',
             senkrecht(10, 54, 80), senkrecht(40, 54, 80), senkrecht(70, 54, 80),
             senkrecht(100, 54, 80), senkrecht(130, 54, 80),
             waagrecht(54, 10, 130)],
      /* Die Leiternamen stehen NEBEN ihrem Stich, nicht darauf. Mittig
         gesetzt lagen sie auf der Linie und waren am Bildschirm nicht mehr
         zu lesen — gefunden auf dem Bild, nicht im Prüflauf. */
      beschriftung: [{ x: 70, y: 16, t: '3 ~' },
                     { x: 20, y: 72, t: 'L1' }, { x: 50, y: 72, t: 'L2' },
                     { x: 80, y: 72, t: 'L3' }, { x: 110, y: 72, t: 'N' },
                     { x: 140, y: 72, t: 'PE' }],
      anschluesse: [{ nr: 'L1', x: 10, y: 80 }, { nr: 'L2', x: 40, y: 80 },
                    { nr: 'L3', x: 70, y: 80 }, { nr: 'N', x: 100, y: 80 },
                    { nr: 'PE', x: 130, y: 80 }],
      erklaerung: 'Drei Aussenleiter, je 230 V gegen den Neutralleiter und um 120° versetzt. Zwischen zwei Aussenleitern ergeben sich daraus 400 V.'
    },
    {
      id: 'erde', name: 'Erde', gruppe: 'quellen', kennbuchstabe: 'E',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 18), waagrecht(18, 4, 36), waagrecht(26, 10, 30),
             waagrecht(34, 16, 24)],
      anschluesse: [{ nr: 'E', x: 20, y: 0 }],
      erklaerung: 'Verbindung zum Erdreich.'
    },
    {
      id: 'schutzleiter', name: 'Schutzleiter PE', gruppe: 'quellen', kennbuchstabe: 'PE',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 6, 34), 'M12,16 L20,26 L28,16'],
      anschluesse: [{ nr: 'PE', x: 20, y: 0 }],
      erklaerung: 'Führt Fehlerströme ab und hält berührbare Teile spannungsfrei.'
    },
    {
      id: 'masse', name: 'Masse', gruppe: 'quellen', kennbuchstabe: 'M',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 20), waagrecht(20, 6, 34), senkrecht(10, 20, 28),
             senkrecht(20, 20, 30), senkrecht(30, 20, 28)],
      anschluesse: [{ nr: 'M', x: 20, y: 0 }],
      erklaerung: 'Gemeinsamer Bezugspunkt einer Schaltung, nicht zwingend geerdet.'
    },

    /* ---- Passive Bauteile ------------------------------------------------ */
    {
      id: 'widerstand', name: 'Widerstand', gruppe: 'passiv', kennbuchstabe: 'R',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 15), senkrecht(20, 45, 60), 'M8,15 H32 V45 H8 Z'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Begrenzt den Strom. R = U geteilt durch I.'
    },
    {
      id: 'potentiometer', name: 'Potentiometer', gruppe: 'passiv', kennbuchstabe: 'R',
      w: 60, h: 60,
      pfad: [senkrecht(20, 0, 15), senkrecht(20, 45, 60), 'M8,15 H32 V45 H8 Z',
             waagrecht(30, 44, 60), 'M32,30 L40,26 M32,30 L40,34', 'M34,30 H44'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }, { nr: 'S', x: 60, y: 30 }],
      erklaerung: 'Einstellbarer Spannungsteiler mit drei Anschlüssen.'
    },
    {
      id: 'kondensator', name: 'Kondensator', gruppe: 'passiv', kennbuchstabe: 'C',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 26), senkrecht(20, 34, 60),
             waagrecht(26, 6, 34), waagrecht(34, 6, 34)],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Speichert Ladung. Lässt Wechselstrom durch, Gleichstrom nicht.'
    },
    {
      id: 'elko', name: 'Elektrolytkondensator', gruppe: 'passiv', kennbuchstabe: 'C',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 26), senkrecht(20, 36, 60),
             waagrecht(26, 6, 34), 'M6,36 a14,6 0 0,0 28,0',
             'M10,18 h6 M13,15 v6'],
      anschluesse: [{ nr: '+', x: 20, y: 0 }, { nr: '−', x: 20, y: 60 }],
      erklaerung: 'Gepolter Kondensator — falsch herum eingebaut wird er zerstört.'
    },
    {
      id: 'spule-induktivitaet', name: 'Spule', gruppe: 'passiv', kennbuchstabe: 'L',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 14), senkrecht(20, 46, 60),
             'M20,14 a8,8 0 0,1 0,16 a8,8 0 0,1 0,16'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Speichert Energie im Magnetfeld. Bremst Stromänderungen.'
    },
    {
      id: 'transformator', name: 'Transformator', gruppe: 'passiv', kennbuchstabe: 'T',
      w: 70, h: 70,
      pfad: [senkrecht(20, 0, 15), senkrecht(20, 55, 70),
             senkrecht(50, 0, 15), senkrecht(50, 55, 70),
             'M20,15 a8,8 0 0,0 0,13 a8,8 0 0,0 0,13 a8,8 0 0,0 0,14',
             'M50,15 a8,8 0 0,1 0,13 a8,8 0 0,1 0,13 a8,8 0 0,1 0,14',
             senkrecht(32, 12, 58), senkrecht(38, 12, 58)],
      anschluesse: [{ nr: '1U', x: 20, y: 0 }, { nr: '1V', x: 20, y: 70 },
                    { nr: '2U', x: 50, y: 0 }, { nr: '2V', x: 50, y: 70 }],
      erklaerung: 'Wandelt Wechselspannung hoch oder herunter — über das Windungsverhältnis.'
    },

    /* ---- Halbleiter ------------------------------------------------------ */
    {
      id: 'diode', name: 'Diode', gruppe: 'halbleiter', kennbuchstabe: 'V',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 20), senkrecht(20, 40, 60),
             'M8,20 H32 L20,40 Z', waagrecht(40, 8, 32)],
      anschluesse: [{ nr: 'A', x: 20, y: 0 }, { nr: 'K', x: 20, y: 60 }],
      erklaerung: 'Lässt den Strom nur in eine Richtung durch — in Pfeilrichtung.'
    },
    {
      id: 'led', name: 'Leuchtdiode', gruppe: 'halbleiter', kennbuchstabe: 'V',
      w: 50, h: 60,
      pfad: [senkrecht(20, 0, 20), senkrecht(20, 40, 60),
             'M8,20 H32 L20,40 Z', waagrecht(40, 8, 32),
             'M34,22 L44,14 M40,14 H44 V18', 'M34,30 L44,22 M40,22 H44 V26'],
      anschluesse: [{ nr: 'A', x: 20, y: 0 }, { nr: 'K', x: 20, y: 60 }],
      erklaerung: 'Diode, die beim Durchlass leuchtet. Braucht einen Vorwiderstand.'
    },
    {
      id: 'zenerdiode', name: 'Z-Diode', gruppe: 'halbleiter', kennbuchstabe: 'V',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 20), senkrecht(20, 40, 60),
             'M8,20 H32 L20,40 Z', 'M8,44 L8,40 H32 V36'],
      anschluesse: [{ nr: 'A', x: 20, y: 0 }, { nr: 'K', x: 20, y: 60 }],
      erklaerung: 'Leitet rückwärts ab einer bestimmten Spannung — hält sie damit konstant.'
    },
    {
      id: 'ptc', name: 'PTC / Kaltleiter', gruppe: 'halbleiter', kennbuchstabe: 'R',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 15), senkrecht(20, 45, 60), 'M8,15 H32 V45 H8 Z',
             /* Der schräge Strich mit dem ϑ und den beiden Pfeilen nach oben:
                Temperatur hinauf, Widerstand hinauf. */
             'M4,48 L36,12', 'M28,12 H36 V20'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Wird er warm, wird er hochohmig. Begrenzt Einschaltströme und schützt Motoren.'
    },
    {
      id: 'ntc', name: 'NTC / Heissleiter', gruppe: 'halbleiter', kennbuchstabe: 'R',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 15), senkrecht(20, 45, 60), 'M8,15 H32 V45 H8 Z',
             /* Derselbe Strich, aber der Haken sitzt am UNTEREN Ende und
                zeigt nach unten: Temperatur hinauf, Widerstand hinunter.
                Beim PTC sitzt er oben. Das ist der ganze Unterschied im
                Zeichen — und im Bauteil auch. */
             'M4,48 L36,12', 'M4,40 V48 H12'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Wird er warm, wird er niederohmig. Als Temperaturfühler und zur Strombegrenzung.'
    },
    {
      id: 'vdr', name: 'VDR / Varistor', gruppe: 'halbleiter', kennbuchstabe: 'R',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 15), senkrecht(20, 45, 60), 'M8,15 H32 V45 H8 Z',
             'M4,48 L36,12', 'M28,12 H36 V20'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Sein Widerstand hängt von der SPANNUNG ab. Über der Schwelle leitet er und schluckt Überspannungen.'
    },
    {
      id: 'ldr', name: 'LDR / Fotowiderstand', gruppe: 'halbleiter', kennbuchstabe: 'R',
      w: 50, h: 60,
      pfad: [senkrecht(20, 0, 15), senkrecht(20, 45, 60), 'M8,15 H32 V45 H8 Z',
             /* Zwei Pfeile, die auf das Bauteil ZEIGEN — Licht fällt ein.
                Bei der Leuchtdiode zeigen sie hinaus. */
             'M48,18 L36,26', 'M36,26 L42,26 M36,26 L36,20',
             'M48,30 L36,38', 'M36,38 L42,38 M36,38 L36,32'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Im Hellen niederohmig, im Dunkeln hochohmig. In Dämmerungsschaltern.'
    },
    {
      id: 'optokoppler', name: 'Optokoppler', gruppe: 'halbleiter', kennbuchstabe: 'V',
      w: 80, h: 70,
      pfad: ['M4,4 H76 V66 H4 Z',
             /* Links die Leuchtdiode, rechts der Fototransistor, dazwischen
                zwei Lichtpfeile — und keine elektrische Verbindung. */
             senkrecht(20, 0, 14), senkrecht(20, 56, 70),
             'M12,26 H28 L20,42 Z', 'M12,42 H28',
             'M40,30 L48,30 M40,40 L48,40',
             senkrecht(60, 0, 20), senkrecht(60, 50, 70),
             'M56,22 V48', 'M56,30 L68,20', 'M56,40 L68,50'],
      anschluesse: [{ nr: 'A', x: 20, y: 0 }, { nr: 'K', x: 20, y: 70 },
                    { nr: 'C', x: 60, y: 0 }, { nr: 'E', x: 60, y: 70 }],
      erklaerung: 'Steuert über Licht statt über Draht. Beide Seiten bleiben galvanisch getrennt — der Grund, warum es ihn gibt.'
    },
    {
      id: 'triac', name: 'Triac', gruppe: 'halbleiter', kennbuchstabe: 'V',
      w: 60, h: 60,
      pfad: [senkrecht(20, 0, 18), senkrecht(20, 42, 60),
             /* Zwei gegeneinander geschaltete Thyristoren in einem Gehäuse:
                zwei Dreiecke, die in verschiedene Richtungen zeigen. */
             'M8,18 H32 L20,34 Z', 'M8,42 H32 L20,26 Z',
             waagrecht(18, 8, 32), waagrecht(42, 8, 32),
             'M32,42 H60 V30'],
      anschluesse: [{ nr: 'A1', x: 20, y: 60 }, { nr: 'A2', x: 20, y: 0 },
                    { nr: 'G', x: 60, y: 30 }],
      erklaerung: 'Ein Schalter für BEIDE Halbwellen. In Dimmern und Motorstellern.'
    },
    {
      id: 'transistor-npn', name: 'Transistor NPN', gruppe: 'halbleiter', kennbuchstabe: 'V',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 22 }],
      pfad: [waagrecht(30, 0, 20), senkrecht(20, 16, 44),
             'M20,22 L40,10', senkrecht(40, 0, 10),
             'M20,38 L40,50', senkrecht(40, 50, 60),
             'M34,44 L42,50 L40,42'],
      anschluesse: [{ nr: 'B', x: 0, y: 30 }, { nr: 'C', x: 40, y: 0 }, { nr: 'E', x: 40, y: 60 }],
      erklaerung: 'Ein kleiner Basisstrom steuert einen grossen Kollektorstrom.'
    },
    {
      id: 'transistor-pnp', name: 'Transistor PNP', gruppe: 'halbleiter', kennbuchstabe: 'V',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 22 }],
      pfad: [waagrecht(30, 0, 20), senkrecht(20, 16, 44),
             'M20,22 L40,10', senkrecht(40, 0, 10),
             'M20,38 L40,50', senkrecht(40, 50, 60),
             'M22,32 L20,40 L28,38'],
      anschluesse: [{ nr: 'B', x: 0, y: 30 }, { nr: 'C', x: 40, y: 0 }, { nr: 'E', x: 40, y: 60 }],
      erklaerung: 'Wie NPN, nur mit umgekehrter Stromrichtung.'
    },
    {
      id: 'thyristor', name: 'Thyristor', gruppe: 'halbleiter', kennbuchstabe: 'V',
      w: 60, h: 60,
      pfad: [senkrecht(20, 0, 20), senkrecht(20, 40, 60),
             'M8,20 H32 L20,40 Z', waagrecht(40, 8, 32),
             'M20,40 L44,30', waagrecht(30, 44, 60)],
      anschluesse: [{ nr: 'A', x: 20, y: 0 }, { nr: 'K', x: 20, y: 60 }, { nr: 'G', x: 60, y: 30 }],
      erklaerung: 'Diode mit Zündeingang: leitet erst nach einem Impuls am Gate.'
    },

    /* ---- Lampen und Melder ----------------------------------------------- */
    {
      id: 'lampe', name: 'Lampe', gruppe: 'melder', kennbuchstabe: 'E',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 20 }],
      pfad: [senkrecht(30, 0, 10), senkrecht(30, 50, 60),
             'M16,16 L44,44', 'M44,16 L16,44'],
      anschluesse: [{ nr: 'X1', x: 30, y: 0 }, { nr: 'X2', x: 30, y: 60 }],
      erklaerung: 'Beleuchtung. Im Plan das Kreuz im Kreis.'
    },
    {
      id: 'signalleuchte', name: 'Meldeleuchte', gruppe: 'melder', kennbuchstabe: 'P',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 20 }],
      pfad: [senkrecht(30, 0, 10), senkrecht(30, 50, 60),
             'M46,14 L54,6 M14,14 L6,6 M46,46 L54,54 M14,46 L6,54'],
      anschluesse: [{ nr: 'X1', x: 30, y: 0 }, { nr: 'X2', x: 30, y: 60 }],
      erklaerung: 'Zeigt einen Betriebszustand an — Motor läuft, Störung, bereit.'
    },
    {
      id: 'hupe', name: 'Hupe', gruppe: 'melder', kennbuchstabe: 'P',
      w: 60, h: 60,
      pfad: [senkrecht(30, 0, 14), senkrecht(30, 46, 60),
             'M12,46 a18,18 0 0,1 36,0 Z'],
      anschluesse: [{ nr: 'X1', x: 30, y: 0 }, { nr: 'X2', x: 30, y: 60 }],
      erklaerung: 'Akustische Meldung, meist für Störungen.'
    },
    {
      id: 'klingel', name: 'Klingel', gruppe: 'melder', kennbuchstabe: 'P',
      w: 60, h: 60,
      pfad: [senkrecht(30, 0, 14), senkrecht(30, 46, 60),
             'M10,46 a20,20 0 0,1 40,0 Z', waagrecht(46, 6, 54)],
      anschluesse: [{ nr: 'X1', x: 30, y: 0 }, { nr: 'X2', x: 30, y: 60 }],
      erklaerung: 'Türklingel, im Installationsplan sehr häufig.'
    },

    /* ---- Steckvorrichtungen ---------------------------------------------- */
    {
      id: 'steckdose', name: 'Steckdose', gruppe: 'stecker', kennbuchstabe: 'X',
      w: 60, h: 40,
      /* Eine Steckdose mit EINER Klemme lässt sich nicht anschliessen — der
         Strom müsste irgendwo zurück. Sie hatte trotzdem nur `L`. */
      pfad: [senkrecht(20, 0, 12), senkrecht(40, 0, 12),
             'M8,30 a22,22 0 0,1 44,0 Z', waagrecht(30, 8, 52)],
      anschluesse: [{ nr: 'L', x: 20, y: 0 }, { nr: 'N', x: 40, y: 0 }],
      /* Vor E735 lag L bei x=30. Der Name gilt weiter; der Eintrag sagt der
         Netzliste, dass eine Leitung an dieser alten Stelle L meint — und
         keine der neuen Klemmen über den Ort mitfassen darf (E738). */
      frueher: { L: [{ x: 30, y: 0, heute: 'L' }] },
      erklaerung: 'Anschlussstelle für Geräte. Im Installationsplan der Halbkreis.'
    },
    {
      id: 'steckdose-schuko', name: 'Steckdose mit Schutzkontakt', gruppe: 'stecker', kennbuchstabe: 'X',
      w: 60, h: 40,
      /* Der Schutzkontakt steht im Namen und fehlte als Klemme. Damit war
         die eine Steckdose, an der sich der Schutzleiter zeigen lässt,
         genau die, an der man ihn nicht anschliessen konnte. */
      pfad: [senkrecht(10, 0, 12), senkrecht(30, 0, 12), senkrecht(50, 0, 12),
             'M8,30 a22,22 0 0,1 44,0 Z', waagrecht(30, 8, 52),
             waagrecht(20, 24, 36)],
      anschluesse: [{ nr: 'L', x: 10, y: 0 }, { nr: 'N', x: 30, y: 0 },
                    { nr: 'PE', x: 50, y: 0 }],
      /* Vor E735 lag L bei x=30 — genau dort, wo heute N liegt. Ohne diesen
         Eintrag band eine alte L-Leitung über den Namen an L und über den
         Ort an N: L und N verbunden, ohne Meldung (E738). */
      frueher: { L: [{ x: 30, y: 0, heute: 'L' }] },
      erklaerung: 'Wie die Steckdose, mit zusätzlichem Schutzleiterkontakt. Schutzklasse-I-Geräte brauchen ihn.'
    },
    {
      id: 'stecker', name: 'Stecker', gruppe: 'stecker', kennbuchstabe: 'X',
      w: 40, h: 50,
      pfad: [senkrecht(10, 0, 16), senkrecht(30, 0, 16), 'M20,16 L34,32 L6,32 Z'],
      anschluesse: [{ nr: 'L', x: 10, y: 0 }, { nr: 'N', x: 30, y: 0 }],
      /* Vor E735 hatte der Stecker EINEN Stift, `1`, mittig bei x=20 (alle
         vier geänderten Zeichen kamen mit E735, auf dem Zweig E545, Commit
         64e7a43e6 — L252). Was daran hing, war der Aussenleiter — einen
         Rückweg liess das Zeichen gar nicht zu. Darum ist `1` heute L (E738). */
      frueher: { '1': [{ x: 20, y: 0, heute: 'L' }] },
      erklaerung: 'Das Gegenstück zur Steckdose.'
    },
    {
      id: 'steckverbindung', name: 'Steckverbindung', gruppe: 'stecker', kennbuchstabe: 'X',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 22), 'M20,22 L32,34 L8,34 Z',
             'M8,38 a12,12 0 0,1 24,0 Z', senkrecht(20, 38, 60)],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 60 }],
      erklaerung: 'Stecker und Dose zusammen — eine trennbare Stelle im Plan.'
    },
    {
      id: 'klemme', name: 'Klemme', gruppe: 'stecker', kennbuchstabe: 'X',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 20, r: 7 }],
      pfad: [senkrecht(20, 0, 13), senkrecht(20, 27, 40)],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 40 }],
      erklaerung: 'Trennstelle im Klemmenplan — hier endet die Verdrahtung im Schrank.'
    },
    {
      id: 'abzweigdose', name: 'Abzweigdose', gruppe: 'stecker', kennbuchstabe: 'X',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 20 }],
      pfad: [senkrecht(30, 0, 10), senkrecht(30, 50, 60),
             waagrecht(30, 0, 10), waagrecht(30, 50, 60)],
      anschluesse: [{ nr: '1', x: 30, y: 0 }, { nr: '2', x: 30, y: 60 },
                    { nr: '3', x: 0, y: 30 }, { nr: '4', x: 60, y: 30 }],
      erklaerung: 'Hier werden Leitungen verbunden und abgezweigt.'
    },

    /* ---- Leitungen ------------------------------------------------------- */
    {
      id: 'verbindungspunkt', name: 'Verbindungspunkt', gruppe: 'leitungen', kennbuchstabe: '',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 20, r: 4, voll: true }],
      pfad: [senkrecht(20, 0, 40), waagrecht(20, 0, 40)],
      anschluesse: [{ nr: '', x: 20, y: 0 }, { nr: '', x: 20, y: 40 },
                    { nr: '', x: 0, y: 20 }, { nr: '', x: 40, y: 20 }],
      erklaerung: 'Der Punkt sagt: hier sind die Leitungen wirklich verbunden.'
    },
    {
      id: 'kreuzung', name: 'Kreuzung ohne Verbindung', gruppe: 'leitungen', kennbuchstabe: '',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 40), waagrecht(20, 0, 14), waagrecht(20, 26, 40)],
      anschluesse: [{ nr: '', x: 20, y: 0 }, { nr: '', x: 20, y: 40 },
                    { nr: '', x: 0, y: 20 }, { nr: '', x: 40, y: 20 }],
      erklaerung: 'Ohne Punkt kreuzen sich die Leitungen nur — sie berühren sich nicht.'
    },
    {
      id: 'leiter-l1', name: 'Aussenleiter L1', gruppe: 'leitungen', kennbuchstabe: 'L1',
      w: 60, h: 30,
      pfad: [waagrecht(20, 0, 60)],
      beschriftung: [{ x: 30, y: 12, t: 'L1' }],
      anschluesse: [{ nr: 'L1', x: 0, y: 20 }, { nr: 'L1', x: 60, y: 20 }],
      erklaerung: 'Erster Aussenleiter des Drehstromnetzes.'
    },
    {
      id: 'leiter-l2', name: 'Aussenleiter L2', gruppe: 'leitungen', kennbuchstabe: 'L2',
      w: 60, h: 30,
      pfad: [waagrecht(20, 0, 60)],
      beschriftung: [{ x: 30, y: 12, t: 'L2' }],
      anschluesse: [{ nr: 'L2', x: 0, y: 20 }, { nr: 'L2', x: 60, y: 20 }],
      erklaerung: 'Zweiter Aussenleiter, um 120° gegen L1 versetzt.'
    },
    {
      id: 'leiter-l3', name: 'Aussenleiter L3', gruppe: 'leitungen', kennbuchstabe: 'L3',
      w: 60, h: 30,
      pfad: [waagrecht(20, 0, 60)],
      beschriftung: [{ x: 30, y: 12, t: 'L3' }],
      anschluesse: [{ nr: 'L3', x: 0, y: 20 }, { nr: 'L3', x: 60, y: 20 }],
      erklaerung: 'Dritter Aussenleiter, um weitere 120° versetzt.'
    },
    {
      id: 'leiter-n', name: 'Neutralleiter N', gruppe: 'leitungen', kennbuchstabe: 'N',
      w: 60, h: 30,
      pfad: [waagrecht(20, 0, 60)],
      beschriftung: [{ x: 30, y: 12, t: 'N' }],
      anschluesse: [{ nr: 'N', x: 0, y: 20 }, { nr: 'N', x: 60, y: 20 }],
      erklaerung: 'Führt den Strom zurück. Blau gekennzeichnet.'
    },
    {
      id: 'leiter-pe', name: 'Schutzleiter PE', gruppe: 'leitungen', kennbuchstabe: 'PE',
      w: 60, h: 30,
      pfad: [waagrecht(20, 0, 60)],
      beschriftung: [{ x: 30, y: 12, t: 'PE' }],
      anschluesse: [{ nr: 'PE', x: 0, y: 20 }, { nr: 'PE', x: 60, y: 20 }],
      erklaerung: 'Grün-gelb. Berührt nie den Betriebsstrom, nur den Fehlerfall.'
    },

    /* ---- Schweizer Schalterschemas (Stromlaufschema) --------------------
     * In der Schweiz heissen die Lampenschaltungen nach ihrem SCHEMA, nicht
     * nach der Bauform: Schema 0 ist der Ausschalter, Schema 3 der
     * Wechselschalter. Die Bauform (Druck, Dreh, Kipp, Zug, Schlüssel) ist
     * davon unabhängig und steht als Betätigungsart daneben.
     *
     * Die Anschlussnummern 3 und 4 sind die üblichen am Schalter, X1 und X2
     * die an der Leuchte — so, wie sie im Lehrmittel und auf dem Gerät
     * stehen.
     * ------------------------------------------------------------------- */
    {
      id: 'ch-schema0', name: 'Ausschalter Schema 0', gruppe: 'ch-schema', kennbuchstabe: 'Q',
      w: 40, h: 60,
      pfad: [senkrecht(20, 0, 16), waagrecht(16, 12, 28), senkrecht(20, 44, 60),
             'M20,44 L32,14'],
      beschriftung: [{ x: 6, y: 34, t: '0' }],
      anschluesse: [{ nr: '3', x: 20, y: 0 }, { nr: '4', x: 20, y: 60 }],
      erklaerung: 'Eine Leuchte von EINER Stelle schalten. Keller, Bad, Kinderzimmer.'
    },
    {
      id: 'ch-schema1', name: 'Serienschalter Schema 1', gruppe: 'ch-schema', kennbuchstabe: 'Q',
      w: 60, h: 60,
      pfad: [senkrecht(30, 44, 60), senkrecht(10, 0, 16), senkrecht(50, 0, 16),
             waagrecht(16, 4, 18), waagrecht(16, 44, 58),
             'M30,44 L14,16', 'M30,44 L46,16'],
      beschriftung: [{ x: 6, y: 34, t: '1' }],
      anschluesse: [{ nr: '3', x: 30, y: 60 }, { nr: '4', x: 10, y: 0 },
                    { nr: '5', x: 50, y: 0 }],
      erklaerung: 'ZWEI Leuchten getrennt schalten — Bad und Spiegel, Küche und Essen.'
    },
    {
      id: 'ch-schema2', name: 'Gruppenschalter Schema 2', gruppe: 'ch-schema', kennbuchstabe: 'Q',
      w: 60, h: 60,
      pfad: [senkrecht(30, 44, 60), senkrecht(10, 0, 16), senkrecht(50, 0, 16),
             waagrecht(16, 4, 18), waagrecht(16, 44, 58),
             'M30,44 L14,16', 'M30,44 L46,16', 'M18,50 h24'],
      beschriftung: [{ x: 6, y: 34, t: '2' }],
      anschluesse: [{ nr: '3', x: 30, y: 60 }, { nr: '4', x: 10, y: 0 },
                    { nr: '5', x: 50, y: 0 }],
      erklaerung: 'Zwei Gruppen einzeln ODER zusammen — die Stellung „beide ein" gibt es.'
    },
    {
      id: 'ch-schema3', name: 'Wechselschalter Schema 3', gruppe: 'ch-schema', kennbuchstabe: 'Q',
      w: 60, h: 60,
      pfad: [senkrecht(10, 0, 16), senkrecht(50, 0, 16),
             senkrecht(30, 44, 60), 'M30,44 L14,16',
             waagrecht(16, 4, 18), waagrecht(16, 44, 58)],
      beschriftung: [{ x: 6, y: 34, t: '3' }],
      anschluesse: [{ nr: '3', x: 30, y: 60 }, { nr: '1', x: 10, y: 0 },
                    { nr: '2', x: 50, y: 0 }],
      erklaerung: 'Von ZWEI Stellen schalten — Korridor, Treppe. Immer zu zweit verbaut.'
    },
    {
      id: 'ch-schema6', name: 'Kreuzschalter Schema 6', gruppe: 'ch-schema', kennbuchstabe: 'Q',
      w: 60, h: 60,
      pfad: [senkrecht(10, 0, 18), senkrecht(50, 0, 18),
             senkrecht(10, 42, 60), senkrecht(50, 42, 60),
             'M10,42 L50,18', 'M50,42 L10,18'],
      beschriftung: [{ x: 30, y: 34, t: '6' }],
      anschluesse: [{ nr: '1', x: 10, y: 0 }, { nr: '2', x: 50, y: 0 },
                    { nr: '3', x: 10, y: 60 }, { nr: '4', x: 50, y: 60 }],
      erklaerung: 'Kommt ZWISCHEN zwei Wechselschalter — damit von drei und mehr Stellen.'
    },
    {
      id: 'ch-kontrolllampe', name: 'Kontrolllampe', gruppe: 'ch-schema', kennbuchstabe: 'E',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 20 }],
      pfad: [senkrecht(30, 0, 10), senkrecht(30, 50, 60),
             'M16,16 L44,44', 'M44,16 L16,44'],
      beschriftung: [{ x: 30, y: 8, t: 'K' }],
      anschluesse: [{ nr: 'X1', x: 30, y: 0 }, { nr: 'X2', x: 30, y: 60 }],
      erklaerung: 'Brennt, wenn der Verbraucher EIN ist. Parallel zum Verbraucher — braucht N.'
    },
    {
      id: 'ch-orientierungslampe', name: 'Orientierungslampe', gruppe: 'ch-schema', kennbuchstabe: 'E',
      w: 60, h: 60,
      kreise: [{ cx: 30, cy: 30, r: 20 }, { cx: 30, cy: 30, r: 8 }],
      pfad: [senkrecht(30, 0, 10), senkrecht(30, 50, 60)],
      beschriftung: [{ x: 30, y: 8, t: 'O' }],
      anschluesse: [{ nr: 'X1', x: 30, y: 0 }, { nr: 'X2', x: 30, y: 60 }],
      erklaerung: 'Brennt, wenn AUS ist — sie zeigt, WO der Schalter sitzt. Immer eine Glimmlampe.'
    },

    /* ---- Betätigungsarten ------------------------------------------------
     * Sie stehen am Schaltersymbol und sagen, WIE betätigt wird. Dieselbe
     * Schaltung kann als Druck-, Dreh-, Kipp-, Zug- oder Schlüsselschalter
     * gebaut sein — das Schema bleibt dasselbe.
     * ------------------------------------------------------------------- */
    {
      id: 'ch-druck', name: 'Betätigung: Drücken', gruppe: 'ch-schema', kennbuchstabe: '',
      w: 40, h: 30,
      pfad: [senkrecht(20, 8, 30), waagrecht(8, 8, 32)],
      anschluesse: [{ nr: '', x: 20, y: 30 }],
      erklaerung: 'Druckschalter — der Klassiker in der Altbauinstallation.'
    },
    {
      id: 'ch-dreh', name: 'Betätigung: Drehen', gruppe: 'ch-schema', kennbuchstabe: '',
      w: 40, h: 30,
      pfad: [senkrecht(20, 12, 30), 'M8,12 a12,12 0 0,1 24,0'],
      anschluesse: [{ nr: '', x: 20, y: 30 }],
      erklaerung: 'Drehschalter — mehrere Stellungen möglich, deshalb oft Schema 2.'
    },
    {
      id: 'ch-kipp', name: 'Betätigung: Kippen', gruppe: 'ch-schema', kennbuchstabe: '',
      w: 40, h: 30,
      pfad: [senkrecht(20, 14, 30), 'M8,8 L32,14'],
      anschluesse: [{ nr: '', x: 20, y: 30 }],
      erklaerung: 'Wippenschalter — heute die übliche Bauform.'
    },
    {
      id: 'ch-zug', name: 'Betätigung: Ziehen', gruppe: 'ch-schema', kennbuchstabe: '',
      w: 40, h: 30,
      pfad: [senkrecht(20, 6, 30), waagrecht(6, 12, 28), 'M14,12 L20,6 L26,12'],
      anschluesse: [{ nr: '', x: 20, y: 30 }],
      erklaerung: 'Zugschalter — im Bad, wo man mit nassen Händen nicht an die Wand will.'
    },
    {
      id: 'ch-schluessel', name: 'Betätigung: Schlüssel', gruppe: 'ch-schema', kennbuchstabe: '',
      w: 40, h: 30,
      kreise: [{ cx: 20, cy: 8, r: 5 }],
      pfad: [senkrecht(20, 13, 30)],
      anschluesse: [{ nr: '', x: 20, y: 30 }],
      erklaerung: 'Schlüsselschalter — wo nicht jeder schalten soll.'
    },

    /* ---- Bauplan (Installationsplan) -------------------------------------
     * Im Bauplan wird gezeichnet, WO im Raum etwas sitzt. Die Zeichen sind
     * andere als im Stromlaufschema. Sie folgen dem Lehrmittel „Fachzeichnen
     * Teil 1", Seite 14.1, das sich auf das Electrosuisse-Handbuch „Symbole
     * für die Elektrotechnik" stützt (E789):
     *
     *   Schalter     ein OFFENER Kreis; jeder Arm mit Fahne ist ein Weg —
     *                Sch 0 einer, Sch 1 zwei nach oben, Sch 3 einer nach
     *                oben und einer nach unten, Sch 6 vier.
     *   Steckdose    zwei Hörner auf einem Querstrich, der Strich zur Leitung.
     *   Leuchte      ein Kreuz; im Kreis ist es die EINBAU-Leuchte.
     *   Dose         ein Quadrat mit Punkt.
     *
     * Bis E789 war der Schalter ein voller Punkt mit senkrechtem Strich, die
     * Deckenleuchte trug den Kreis der Einbauleuchte und die Einbauleuchte
     * zwei Kreise. Kennung, Grösse und Anschlüsse der alten Zeichen sind
     * geblieben (test642 §3) — gespeicherte Pläne zeichnen nur neu.
     *
     * Steckdosen tragen ihren Anschluss OBEN wie bisher; im Buch steht das
     * Zeichen mit dem Strich nach unten, im Plan dreht man es an die Wand
     * (das Buch zeichnet es selbst so, Seite 4.4). Ein Druck auf R dreht.
     * ------------------------------------------------------------------- */
    {
      id: 'bp-schalter-up', name: 'Bauplan: UP-Schalter (allgemein)', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40)],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Allgemeines Zeichen für einen Unterputz-Schalter: nur der Kreis.'
    },
    {
      id: 'bp-schalter-ap', name: 'Bauplan: AP-Schalter (allgemein)', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      flaechen: ['M20,17 A5,5 0 0 1 20,27 Z'],
      pfad: [senkrecht(20, 27, 40)],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Aufputz: der Kreis ist halb gefüllt — Keller, Garage, Werkstatt.'
    },
    {
      id: 'bp-schalter0', name: 'Bauplan: Schalter Sch 0', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40), arm(20, 22, 5, -45)],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Ein Arm mit Fahne: Ausschalter, eine Leuchte von einer Stelle.'
    },
    {
      id: 'bp-schalter1', name: 'Bauplan: Schalter Sch 1', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40), arm(20, 22, 5, -135, 10, 5, true), arm(20, 22, 5, -45)],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Zwei Arme nach oben: Serienschalter, zwei Gruppen getrennt.'
    },
    {
      id: 'bp-schalter3', name: 'Bauplan: Schalter Sch 3', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40), arm(20, 22, 5, -45), arm(20, 22, 5, 135)],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Ein Arm nach oben, einer nach unten: Wechselschalter — es gibt einen zweiten dazu.'
    },
    {
      id: 'bp-schalter6', name: 'Bauplan: Schalter Sch 6', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40), arm(20, 22, 5, -135, 9, 4, true), arm(20, 22, 5, -45, 9, 4),
             arm(20, 22, 5, 135, 9, 4), arm(20, 22, 5, 45, 9, 4, true)],
      anschluesse: [{ nr: '1', x: 20, y: 40 }],
      erklaerung: 'Vier Arme: Kreuzschalter, zwischen zwei Wechselschaltern.'
    },
    {
      id: 'bp-zugschalter', name: 'Bauplan: Zugschalter', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40), arm(20, 22, 5, -45, 10, 0), 'M30.6,17 V4 M28,7 L30.6,4 L33.2,7'],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Der Arm trägt einen Pfeil: man zieht an einer Schnur — im Bad.'
    },
    {
      id: 'bp-nachlauf', name: 'Bauplan: Schalter mit Nachlauf', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40), arm(20, 22, 5, -45)],
      beschriftung: [{ x: 33, y: 31, t: 't' }],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Schaltet aus, läuft aber eine Zeit nach — der Ventilator im WC.'
    },
    {
      id: 'bp-lichtregler', name: 'Bauplan: Lichtregler (Dimmer)', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40), arm(20, 22, 5, -45, 10, 0), 'M24.5,18 L35,9 V18 Z'],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Ein Keil am Arm: die Helligkeit wird stufenlos eingestellt.'
    },
    {
      id: 'bp-taster', name: 'Bauplan: Taster', gruppe: 'ch-bauplan', kennbuchstabe: 'S',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40), arm(20, 22, 5, -45, 10, 0), 'M27.8,8.6 L33.4,14.2'],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Ein Querbalken am Arm: der Kontakt schliesst nur, solange man drückt.'
    },
    {
      id: 'bp-storenschalter', name: 'Bauplan: Storenschalter', gruppe: 'ch-bauplan', kennbuchstabe: 'S',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 5 }],
      pfad: [senkrecht(20, 27, 40), arm(20, 22, 5, -45, 10, 0),
             'M25.2,11.8 L30.8,17.4 M27.8,9.2 L33.4,14.8'],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Zwei Querbalken: zwei Tasten, auf und ab — für die Lamellenstore.'
    },
    {
      id: 'bp-kombi-0', name: 'Bauplan: Kombi Gr.1 Sch 0 / Steckdose', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 50, h: 50,
      kreise: [{ cx: 20, cy: 30, r: 5 }],
      pfad: [senkrecht(20, 35, 50), 'M14,24 H26', 'M13,14 Q20,34 27,14', 'M25,30 H40 V24'],
      anschluesse: [{ nr: '3', x: 20, y: 50 }],
      erklaerung: 'Schalter Schema 0 und Steckdose in einem Einlasskasten Gr. 1.'
    },
    {
      id: 'bp-kombi-3', name: 'Bauplan: Kombi Gr.1 Sch 3 / Steckdose', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 50, h: 50,
      kreise: [{ cx: 20, cy: 30, r: 5 }],
      pfad: [senkrecht(20, 35, 50), 'M14,24 H26', 'M13,14 Q20,34 27,14', 'M25,30 H40 V24', 'M15,30 H4 V36'],
      anschluesse: [{ nr: '3', x: 20, y: 50 }],
      erklaerung: 'Wechselschalter Schema 3 und Steckdose T13 in einem Gehäuse Gr. 1.'
    },
    {
      id: 'bp-kombi-taster', name: 'Bauplan: Kombi Gr.1 Taster / Steckdose', gruppe: 'ch-bauplan', kennbuchstabe: 'S',
      w: 50, h: 50,
      kreise: [{ cx: 20, cy: 30, r: 5 }],
      pfad: [senkrecht(20, 35, 50), 'M14,24 H26', 'M13,14 Q20,34 27,14', 'M25,30 H40', 'M40,25 V35'],
      anschluesse: [{ nr: '3', x: 20, y: 50 }],
      erklaerung: 'Taster und Steckdose in einem Gehäuse Gr. 1 — etwa für eine Minuterie.'
    },
    {
      id: 'bp-kombi-3-gr11', name: 'Bauplan: Kombi Gr.1+1 Sch 3 / Steckdose', gruppe: 'ch-bauplan', kennbuchstabe: 'Q',
      w: 50, h: 50,
      kreise: [{ cx: 20, cy: 30, r: 5 }],
      pfad: [senkrecht(20, 35, 50), 'M14,24 H26', 'M13,14 Q20,34 27,14',
             arm(20, 30, 5, -135, 9, 4, true), arm(20, 30, 5, 45, 9, 4, true)],
      anschluesse: [{ nr: '3', x: 20, y: 50 }],
      erklaerung: 'Schalter Schema 3 und Steckdose übereinander in zwei Gr.-1-Einsätzen.'
    },
    {
      id: 'bp-t13', name: 'Bauplan: Steckdose Typ 13', gruppe: 'ch-bauplan', kennbuchstabe: 'X',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 14), 'M11,14 H29', 'M9,28 Q20,0 31,28'],
      anschluesse: [{ nr: 'L', x: 20, y: 0 }],
      erklaerung: 'Die übliche Schweizer Steckdose T13, 10 A, mit Schutzkontakt.'
    },
    {
      id: 'bp-t13-3fach', name: 'Bauplan: Steckdose Typ 13 3-fach', gruppe: 'ch-bauplan', kennbuchstabe: 'X',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 14), 'M11,14 H29', 'M9,28 Q20,0 31,28', 'M23,25 L31,19'],
      beschriftung: [{ x: 35, y: 34, t: '3' }],
      anschluesse: [{ nr: 'L', x: 20, y: 0 }],
      erklaerung: 'Drei T13 in einem Gehäuse — beim Fernseher, beim Schreibtisch.'
    },
    {
      id: 'bp-t13-3fach-s', name: 'Bauplan: Steckdose Typ 13 3-fach, 1 geschaltet', gruppe: 'ch-bauplan', kennbuchstabe: 'X',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 14), 'M11,14 H29', 'M9,28 Q20,0 31,28', 'M23,25 L31,19'],
      beschriftung: [{ x: 35, y: 34, t: '3' }, { x: 7, y: 36, t: 'S' }],
      anschluesse: [{ nr: 'L', x: 20, y: 0 }],
      erklaerung: 'Drei T13, eine davon über einen Schalter — für die Stehlampe („3/1").'
    },
    {
      id: 'bp-t23', name: 'Bauplan: Steckdose Typ 23', gruppe: 'ch-bauplan', kennbuchstabe: 'X',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 14), 'M11,14 H29', 'M9,28 Q20,0 31,28'],
      beschriftung: [{ x: 20, y: 39, t: 'T23' }],
      anschluesse: [{ nr: 'L', x: 20, y: 0 }],
      erklaerung: '16 A statt 10 A — für Geräte mit mehr Leistung, etwa den Geschirrspüler.'
    },
    {
      id: 'bp-t23-3fach', name: 'Bauplan: Steckdose Typ 23 3-fach', gruppe: 'ch-bauplan', kennbuchstabe: 'X',
      w: 60, h: 40,
      pfad: [senkrecht(30, 0, 14), 'M21,14 H39', 'M19,28 Q30,0 41,28', 'M33,25 L41,19'],
      beschriftung: [{ x: 45, y: 34, t: '3' }, { x: 30, y: 39, t: 'T23' }],
      anschluesse: [{ nr: 'L', x: 30, y: 0 }],
      erklaerung: 'Drei T23 in einem Gehäuse.'
    },
    {
      id: 'bp-t25', name: 'Bauplan: Steckdose Typ 25', gruppe: 'ch-bauplan', kennbuchstabe: 'X',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 14), 'M11,14 H29', 'M9,28 Q20,0 31,28'],
      beschriftung: [{ x: 20, y: 39, t: 'T25' }],
      anschluesse: [{ nr: 'L', x: 20, y: 0 }],
      erklaerung: 'Drehstrom-Steckdose 3 × 400 V, 16 A — Werkstatt, Waschküche.'
    },
    {
      id: 'bp-abzweigdose', name: 'Bauplan: Abzweigdose', gruppe: 'ch-bauplan', kennbuchstabe: 'X',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 20, r: 2.5, voll: true }],
      pfad: ['M12,12 H28 V28 H12 Z', senkrecht(20, 0, 12), senkrecht(20, 28, 40),
             waagrecht(20, 0, 12), waagrecht(20, 28, 40)],
      anschluesse: [{ nr: '1', x: 20, y: 0 }, { nr: '2', x: 20, y: 40 },
                    { nr: '3', x: 0, y: 20 }, { nr: '4', x: 40, y: 20 }],
      erklaerung: 'Hier werden die Leitungen verbunden — ein Quadrat mit Punkt, Gruppennummer daneben.'
    },
    {
      id: 'bp-bodendose', name: 'Bauplan: Bodendose', gruppe: 'ch-bauplan', kennbuchstabe: 'X',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 10), 'M10,14 V10 H14', 'M26,10 H30 V14', 'M30,26 V30 H26',
             'M14,30 H10 V26', 'M18,10 H22', 'M18,30 H22', 'M10,18 V22', 'M30,18 V22'],
      anschluesse: [{ nr: '1', x: 20, y: 0 }],
      erklaerung: 'Eine Dose im Boden — gestrichelt, weil man sie von oben nicht sieht.'
    },
    {
      id: 'bp-lampenduebel', name: 'Bauplan: Lampendübel', gruppe: 'ch-bauplan', kennbuchstabe: 'E',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 20, r: 6 }],
      flaechen: ['M15.8,24.2 A6,6 0 0 1 24.2,15.8 Z'],
      pfad: [senkrecht(20, 0, 14)],
      anschluesse: [{ nr: 'X1', x: 20, y: 0 }],
      erklaerung: 'Ein Deckenanschluss ohne Leuchte — die Leuchte kommt später.'
    },
    {
      id: 'bp-leuchtstelle', name: 'Bauplan: Deckenleuchte', gruppe: 'ch-bauplan', kennbuchstabe: 'E',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 20), 'M10,10 L30,30', 'M30,10 L10,30'],
      anschluesse: [{ nr: 'X1', x: 20, y: 0 }],
      erklaerung: 'Ein Kreuz: eine Leuchte an der Decke. (Im Kreis wäre es eine Einbauleuchte.)'
    },
    {
      id: 'bp-leuchte', name: 'Bauplan: Leuchte länglich', gruppe: 'ch-bauplan', kennbuchstabe: 'E',
      w: 60, h: 40,
      pfad: ['M10,14 H50 V26 H10 Z', waagrecht(20, 0, 10), waagrecht(20, 50, 60)],
      anschluesse: [{ nr: 'X1', x: 0, y: 20 }, { nr: 'X2', x: 60, y: 20 }],
      erklaerung: 'Eine längliche Leuchte — Leuchtstoff oder LED-Band.'
    },
    {
      id: 'bp-einbauleuchte', name: 'Bauplan: Decken-Einbauleuchte', gruppe: 'ch-bauplan', kennbuchstabe: 'E',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 20, r: 11 }],
      pfad: [senkrecht(20, 0, 9), 'M12.2,12.2 L27.8,27.8', 'M27.8,12.2 L12.2,27.8'],
      anschluesse: [{ nr: 'X1', x: 20, y: 0 }],
      erklaerung: 'Ein Kreuz im Kreis: in die Decke eingelassen — Spot oder Downlight.'
    },
    {
      id: 'bp-wandleuchte', name: 'Bauplan: Wandleuchte', gruppe: 'ch-bauplan', kennbuchstabe: 'E',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 20), 'M12,12 L28,28', 'M28,12 L12,28', 'M30,10 V30'],
      anschluesse: [{ nr: 'X1', x: 20, y: 0 }],
      erklaerung: 'Ein Kreuz mit Strich: der Strich ist die Wand, an der sie hängt.'
    },
    {
      id: 'bp-pir', name: 'Bauplan: PIR-Melder', gruppe: 'ch-bauplan', kennbuchstabe: 'B',
      w: 60, h: 40,
      kreise: [{ cx: 14, cy: 20, r: 8 }],
      pfad: ['M13,15 A6,6 0 0 0 13,25', 'M16,17 A3.5,3.5 0 0 0 16,23',
             waagrecht(20, 22, 60), 'M28,16 L22,20 L28,24'],
      anschluesse: [{ nr: 'L', x: 60, y: 20 }],
      erklaerung: 'Bewegungsmelder: schaltet ein, wenn sich eine warme Person bewegt.'
    },
    {
      id: 'bp-store', name: 'Bauplan: Lamellenstore', gruppe: 'ch-bauplan', kennbuchstabe: 'M',
      w: 40, h: 40,
      pfad: ['M20,0 L26,10 L14,20 L26,24 L16,36', 'M16,36 L17,31 M16,36 L21,34'],
      anschluesse: [{ nr: 'M', x: 20, y: 0 }],
      erklaerung: 'Der Motor der Lamellenstore am Fenster.'
    },
    {
      id: 'bp-ventilator', name: 'Bauplan: Abluftventilator', gruppe: 'ch-bauplan', kennbuchstabe: 'M',
      w: 40, h: 40,
      pfad: [senkrecht(20, 0, 10), 'M10,10 H30 V30 H10 Z',
             'M20,20 C16,14 12,15 12,20 C12,25 16,26 20,20 C24,14 28,15 28,20 C28,25 24,26 20,20'],
      anschluesse: [{ nr: 'M', x: 20, y: 0 }],
      erklaerung: 'Der Ventilator im fensterlosen Bad oder WC.'
    },
    {
      id: 'bp-direktanschluss', name: 'Bauplan: Direktanschluss', gruppe: 'ch-bauplan', kennbuchstabe: 'X',
      w: 20, h: 20,
      kreise: [{ cx: 10, cy: 13, r: 3 }],
      pfad: [senkrecht(10, 0, 10)],
      anschluesse: [{ nr: 'L', x: 10, y: 0 }],
      erklaerung: 'Ein Gerät ohne Stecker: Kochherd, Boiler, Storenmotor.'
    },
    {
      id: 'bp-verteiler', name: 'Bauplan: Unterverteilung', gruppe: 'ch-bauplan', kennbuchstabe: 'W',
      w: 60, h: 40,
      pfad: ['M6,10 H54 V30 H6 Z', waagrecht(20, 0, 6)],
      flaechen: ['M6,30 L54,10 L54,30 Z'],
      anschluesse: [{ nr: 'L', x: 0, y: 20 }],
      erklaerung: 'Der Wohnungsverteiler (UV). Nicht in die Wand zum Wohn- oder Schlafzimmer.'
    },
    {
      id: 'bp-minuterie', name: 'Minuterie (Treppenhausautomat)', gruppe: 'ch-bauplan', kennbuchstabe: 'K',
      w: 60, h: 60,
      pfad: ['M8,18 H52 V42 H8 Z', senkrecht(30, 0, 18), senkrecht(30, 42, 60),
             'M22,30 h8 v-7'],
      kreise: [{ cx: 30, cy: 30, r: 9 }],
      anschluesse: [{ nr: '1', x: 30, y: 0 }, { nr: '2', x: 30, y: 60 }],
      erklaerung: 'Schaltet das Treppenhauslicht für eine eingestellte Zeit ein.'
    },
    {
      id: 'bp-daemmerung', name: 'Dämmerungsschalter', gruppe: 'ch-bauplan', kennbuchstabe: 'B',
      w: 60, h: 60,
      pfad: ['M12,16 H48 V44 H12 Z', senkrecht(30, 0, 16), senkrecht(30, 44, 60),
             'M22,36 L38,24', 'M34,24 H38 V28'],
      anschluesse: [{ nr: 'L', x: 30, y: 0 }, { nr: 'L′', x: 30, y: 60 }],
      erklaerung: 'Schaltet ein, wenn es dunkel wird — Aussenbeleuchtung.'
    },
    {
      id: 'bp-sonnerie', name: 'Bauplan: Sonnerieglocke', gruppe: 'ch-bauplan', kennbuchstabe: 'P',
      w: 60, h: 60,
      pfad: [senkrecht(30, 0, 14), senkrecht(30, 46, 60),
             'M10,46 a20,20 0 0,1 40,0 Z', waagrecht(46, 6, 54), senkrecht(30, 26, 34)],
      anschluesse: [{ nr: 'X1', x: 30, y: 0 }, { nr: 'X2', x: 30, y: 60 }],
      erklaerung: 'Die Türklingel. In der Schweiz meist mit 12 V Schwachstrom.'
    },
    {
      id: 'bp-sonneriedruck', name: 'Bauplan: Sonnerietaster', gruppe: 'ch-bauplan', kennbuchstabe: 'S',
      w: 40, h: 40,
      kreise: [{ cx: 20, cy: 22, r: 7 }, { cx: 20, cy: 22, r: 3.5 }],
      pfad: [senkrecht(20, 29, 40)],
      anschluesse: [{ nr: '3', x: 20, y: 40 }],
      erklaerung: 'Der Klingelknopf an der Tür — zwei Kreise ineinander.'
    }
  ];

  /* ------------------------------------------------------------------------
   * DAS BILD JE STELLUNG (E787)
   * ------------------------------------------------------------------------
   * Redur, 15. November 2026: „wenn ich eine schalter klicke sollte sich
   * ändern". Bis hierher stand jeder Schalter in der Simulation in seiner
   * Ruhelage, egal wie er geschaltet war — geschlossen sah aus wie offen,
   * und nur der laufende Strich auf der Leitung verriet die Stellung.
   *
   * Hier steht, welcher Strich des Zeichens die bewegliche KLINGE ist und wo
   * sie in jeder Stellung liegt: Stellung (Nummer wie in `Stromfluss`,
   * simulation.ts) → Index in `pfad` → neuer Pfad. Die Reihenfolge der
   * Stellungen ist dieselbe wie dort; ein Zeichen, das hier fehlt, bleibt
   * wie bisher. In Ruhe und ausserhalb der Simulation zeichnet jedes
   * Zeichen genau wie vorher — die Norm zeigt die Ruhelage (E128).
   *
   * Beim Serien-, Gruppen- und Kreuzschalter zeigt das Normzeichen KEINE
   * Stellung (beide Klingen zu, das Kreuz). Dort gilt das Bild auch für
   * Stellung 0, sonst sähe „aus" aus wie „beide".
   * ----------------------------------------------------------------------*/
  const KL_ZU = 'M20,44 L20,16';          /* Schliesser, geschlossen */
  const KL_AB = 'M20,44 L34,26';          /* Öffner, geöffnet: unter dem Gegenkontakt */
  const L_ZU = 'M30,44 L14,16', R_ZU = 'M30,44 L46,16';
  const L_AUF = 'M30,44 L17,27', R_AUF = 'M30,44 L43,27';
  const GERADE = { 4: 'M10,18 Q30,30 50,18', 5: 'M10,42 Q30,30 50,42' };
  const KREUZ = { 4: 'M10,42 L50,18', 5: 'M50,42 L10,18' };
  const STELLUNGSBILD: Record<string, Array<Record<number, string>>> = {
    ausschalter:            [{ 2: 'M20,44 L32,14' }, { 2: KL_ZU }],
    'ch-schema0':           [{ 3: 'M20,44 L32,14' }, { 3: KL_ZU }],
    schliesser:             [{ 3: 'M20,44 L32,14' }, { 3: KL_ZU }],
    endschalter:            [{ 3: 'M20,44 L32,14' }, { 3: KL_ZU }],
    positionsschalter:      [{ 13: 'M20,44 L32,14' }, { 13: KL_ZU }],
    'schuetz-schliesser':   [{ 3: 'M20,44 L32,14' }, { 3: KL_ZU }],
    'schuetz-hauptkontakt': [{ 3: 'M20,44 L32,14' }, { 3: KL_ZU }],
    'taster-schliesser':    [{ 3: 'M20,44 L32,14' },
                             { 3: KL_ZU, 4: 'M32,10 V18', 5: 'M26,10 H38' }],
    'taster-oeffner':       [{ 2: 'M20,44 L32,14' },
                             { 2: KL_AB, 4: 'M32,8 V14', 5: 'M26,8 H38' }],
    oeffner:                [{ 2: 'M20,44 L32,14' }, { 2: KL_AB }],
    'schuetz-oeffner':      [{ 2: 'M20,44 L32,14' }, { 2: KL_AB }],
    notaus:                 [{ 2: 'M20,44 L32,14' }, { 2: KL_AB }],
    hauptschalter:          [{ 6: 'M10,44 L20,14', 7: 'M30,44 L40,14', 8: 'M50,44 L60,14', 9: 'M18,20 L54,32' },
                             { 6: 'M10,44 V16', 7: 'M30,44 V16', 8: 'M50,44 V16', 9: 'M4,30 H56' }],
    wechselschalter:        [{ 3: L_ZU }, { 3: R_ZU }],
    'ch-schema3':           [{ 3: L_ZU }, { 3: R_ZU }],
    wechsler:               [{ 5: L_ZU }, { 5: R_ZU }],
    serienschalter:         [{ 3: L_AUF, 4: R_AUF }, { 3: L_ZU, 4: R_AUF },
                             { 3: L_AUF, 4: R_ZU }, { 3: L_ZU, 4: R_ZU }],
    'ch-schema1':           [{ 5: L_AUF, 6: R_AUF }, { 5: L_ZU, 6: R_AUF },
                             { 5: L_AUF, 6: R_ZU }, { 5: L_ZU, 6: R_ZU }],
    'ch-schema2':           [{ 5: L_AUF, 6: R_AUF }, { 5: L_ZU, 6: R_AUF },
                             { 5: L_ZU, 6: R_ZU }, { 5: L_AUF, 6: R_ZU }],
    kreuzschalter:          [GERADE, KREUZ],
    'ch-schema6':           [GERADE, KREUZ]
  };
  /** Hat dieses Zeichen ein Bild je Stellung? */
  const hatStellungsbild = (id: string): boolean => !!STELLUNGSBILD[id];

  /* ------------------------------------------------------------------------
   * DIE LISTE, UND IMMER DIESELBE — wie in register/bloecke.js. Eigene
   * Sammlungen (Punkt 7) tragen sich hier ein, statt eine zweite Liste
   * daneben zu stellen.
   * ----------------------------------------------------------------------*/
  const LISTE: Zeichen[] = EINGEBAUT.slice();

  /** Ein eigenes Fachzeichen anmelden. Gibt `false` bei doppelter Kennung. */
  const melde = (z: Zeichen): boolean => {
    if (!z || !z.id || LISTE.some(x => x.id === z.id)) return false;
    LISTE.push(z);
    return true;
  };

  /** Ein eigenes Zeichen wieder abmelden — nur, was nicht eingebaut ist. */
  const vergiss = (id: string): boolean => {
    if (EINGEBAUT.some(x => x.id === id)) return false;
    const i = LISTE.findIndex(x => x.id === id);
    if (i < 0) return false;
    LISTE.splice(i, 1);
    return true;
  };

  const alle = (): Zeichen[] => LISTE;
  const holen = (id: string): Zeichen | null => LISTE.find(x => x.id === id) || null;
  const inGruppe = (gruppe: string): Zeichen[] => LISTE.filter(x => x.gruppe === gruppe);
  const gruppen = (): Array<[string, string, string]> => GRUPPEN.slice();
  const gruppenName = (id: string): string =>
    (GRUPPEN.find(g => g[0] === id) || [id, id, ''])[1];

  /**
   * Das Zeichen als SVG — die EINE Stelle, an der aus Daten ein Bild wird.
   *
   * `beschriftung` gehorcht dabei `zeigeText`: der Lernmodus (Punkt 9) blendet
   * die Beschriftung aus, damit man das Zeichen an der Form erkennen muss,
   * nicht am darin stehenden Buchstaben.
   */
  const alsSvg = (id: string, opt: {
    zeigeText?: boolean; zeigeAnschluesse?: boolean; farbe?: string;
    strich?: number; drehung?: number; gespiegelt?: boolean;
    /** Die Stellung des Schalters (E787) — nur in der Simulation gesetzt. */
    stellung?: number;
  } = {}): string => {
    const z = holen(id);
    if (!z) return '';
    /* DIE FARBE WIRD HIER GETEXTET, nicht gesetzt — also muss sie geprüft
       werden (E473, §19). Sie kommt bei Fachzeichen-Marken aus dem Block
       und damit möglicherweise aus einer fremden `.redion`; ein Wert wie
       `#000" onload="…` schlösse das Attribut und hinge ein Ereignis an,
       das beim `innerHTML` des Aufrufers feuert. */
    const farbe = (typeof Sanitize !== 'undefined' ? Sanitize.farbe(opt.farbe) : String(opt.farbe || '')) || 'currentColor';
    const strich = opt.strich || 2;
    const text = opt.zeigeText !== false;
    const dreh = Number(opt.drehung) || 0;
    const mitte = `${z.w / 2},${z.h / 2}`;
    const wandlung = [
      dreh ? `rotate(${dreh} ${mitte})` : '',
      opt.gespiegelt ? `translate(${z.w} 0) scale(-1 1)` : ''
    ].filter(Boolean).join(' ');

    /* JEDER EINGESETZTE WERT WIRD GETEXTET, ALSO GEESCAPT (E473, §19).
       Der Aufrufer setzt das Ergebnis mit `innerHTML` ein; ein Wert mit
       einem Anführungszeichen schlösse das Attribut. Die Zeichen kommen
       zwar aus dem eigenen Register, aber die Farbe kommt aus einer Marke
       — und die aus einer fremden `.redion`. */
    const att = (w: unknown): string => typeof Sanitize !== 'undefined'
      ? Sanitize.escapeAttribute(w) : String(w ?? '').replace(/[<>"'&]/g, '');
    const teile: string[] = [];
    const bilder = typeof opt.stellung === 'number' ? STELLUNGSBILD[id] : undefined;
    const bild = bilder ? bilder[Math.max(0, Math.min(bilder.length - 1, Math.floor(opt.stellung!)))] : undefined;
    z.pfad.forEach((p, i) => {
      const neu = bild ? bild[i] : undefined;
      /* Die Klinge trägt `pathLength`, damit das Bild sie beim Umlegen von
         der Drehachse aus nachziehen kann (CSS, schaltatelier.css). */
      teile.push(neu !== undefined
        ? `<path class="sp-klinge" pathLength="1" d="${att(neu)}"/>`
        : `<path d="${att(p)}"/>`);
    });
    (z.flaechen || []).forEach(f => teile.push(
      `<path d="${att(f)}" fill="${farbe}" stroke="none"/>`));
    (z.kreise || []).forEach(k => teile.push(
      `<circle cx="${k.cx}" cy="${k.cy}" r="${k.r}"${k.voll ? ' fill="' + farbe + '"' : ''}/>`));
    if (text) (z.beschriftung || []).forEach(b => teile.push(
      `<text x="${att(b.x)}" y="${att(b.y)}" text-anchor="middle" fill="${farbe}" stroke="none" ` +
      `font-size="${b.gross ? 18 : 11}" font-family="inherit">${att(b.t)}</text>`));
    if (opt.zeigeAnschluesse) z.anschluesse.forEach(a => teile.push(
      `<circle cx="${a.x}" cy="${a.y}" r="3" fill="${farbe}" stroke="none" opacity=".55"/>`));

    return `<svg viewBox="0 0 ${z.w} ${z.h}" width="${z.w}" height="${z.h}" ` +
      `fill="none" stroke="${farbe}" stroke-width="${strich}" stroke-linecap="round" ` +
      `stroke-linejoin="round" aria-hidden="true">` +
      (wandlung ? `<g transform="${wandlung}">` : '') + teile.join('') +
      (wandlung ? '</g>' : '') + '</svg>';
  };

  /**
   * Wie nah ein Leitungsende an einer Klemme liegen muss, um sie zu treffen.
   * Die Netzliste (`Stromfluss`, simulation.ts) liest dieselbe Zahl von hier
   * — ein Wert an zwei Stellen ist einer zu viel (L34).
   */
  const NAH = 6;

  /** Ein Punkt des ungedrehten Zeichens, gedreht und gespiegelt wie das Teil. */
  const gedreht = (z: Zeichen, x0: number, y0: number, drehung = 0, gespiegelt = false):
      { x: number; y: number } => {
    let x = x0;
    const y = y0;
    if (gespiegelt) x = z.w - x;
    const grad = ((Number(drehung) || 0) % 360 + 360) % 360;
    const cx = z.w / 2, cy = z.h / 2;
    const bogen = grad * Math.PI / 180;
    const dx = x - cx, dy = y - cy;
    return {
      x: Math.round(cx + dx * Math.cos(bogen) - dy * Math.sin(bogen)),
      y: Math.round(cy + dx * Math.sin(bogen) + dy * Math.cos(bogen))
    };
  };

  /**
   * WELCHE KLEMME MEINT EIN GESPEICHERTER NAME? (E738, L252)
   * ------------------------------------------------------------------------
   * Eine Leitung speichert, an welcher Klemme sie hängt — als Name, und dazu
   * ihre Punkte. Vier Zeichen haben ihre Klemmen geändert, nachdem schon
   * Pläne damit gespeichert sein konnten (`frueher`). Die gespeicherten
   * Daten bleiben, wie sie sind; dieser Auflöser übersetzt beim LESEN. Er
   * ändert nichts, also ist er idempotent ohne eigene Vorkehrung.
   *
   * Die Reihenfolge ist die Entscheidung:
   *   1. heute dieser Name an diesem Ort          → diese Klemme
   *   2. früher dieser Name an diesem Ort         → die Klemme, die dort heute ist
   *   3. heute dieser Name, egal wo               → diese Klemme
   *   4. früher dieser Name, egal wo              → die Klemme von heute
   *   5. sonst                                    → null, nichts wird erfunden
   * DER ORT GEHT VOR DEM NAMEN, weil nur er die zwei `N` des alten FI
   * auseinanderhält: unten bei (50,70) gespeichert ist es N2, obwohl `N`
   * heute oben heisst. Wo der Ort nichts sagt (kein Punkt, oder die Leitung
   * endet anderswo), gilt der Name.
   *
   * `punkt` ist das Leitungsende relativ zur linken oberen Ecke des Teils,
   * in derselben Drehung, die `anschlussLage` liefert. `frueher: true` sagt
   * dem Aufrufer, dass ein alter Name oder Ort nötig war — die Netzliste
   * lässt die Leitung dann keine ANDERE Klemme desselben Teils über den Ort
   * fassen, denn als sie gezogen wurde, gab es die dort noch nicht.
   */
  const klemmeFuer = (id: string, nr: string, punkt?: { x: number; y: number } | null,
                      drehung = 0, gespiegelt = false): { nr: string; frueher: boolean } | null => {
    const z = holen(id);
    if (!z) return null;
    const name = String(nr ?? '');
    const gibtEs = (n: string): boolean => z.anschluesse.some(a => a.nr === n);
    const trifft = (x0: number, y0: number): boolean => {
      if (!punkt) return false;
      const o = gedreht(z, x0, y0, drehung, gespiegelt);
      return Math.abs(punkt.x - o.x) <= NAH && Math.abs(punkt.y - o.y) <= NAH;
    };
    const alt = ((z.frueher && z.frueher[name]) || []).filter(e => gibtEs(e.heute));
    if (punkt) {
      if (z.anschluesse.some(a => a.nr === name && trifft(a.x, a.y))) return { nr: name, frueher: false };
      const war = alt.find(e => trifft(e.x, e.y));
      if (war) return { nr: war.heute, frueher: true };
    }
    if (gibtEs(name)) return { nr: name, frueher: false };
    const erster = alt[0];
    if (erster) return { nr: erster.heute, frueher: true };
    return null;
  };

  /**
   * Wo liegt ein Anschluss, nachdem das Zeichen gedreht und gespiegelt wurde?
   *
   * Das braucht der Editor, damit eine Leitung auch an einem gedrehten Symbol
   * an der richtigen Stelle einrastet. Ohne diese Funktion müsste jede
   * Aufrufstelle dieselbe Drehmatrix noch einmal schreiben — und eine davon
   * würde sie falsch schreiben.
   *
   * Der Name geht durch `klemmeFuer` (E738): ein alter Name (`stecker` „1")
   * findet seine heutige Klemme. Hier stand `|| z.anschluesse[0]` — ein
   * UNBEKANNTER Name rastete an der ersten Klemme ein, und die Leitung hing
   * an etwas, das niemand gezogen hatte. Heute gibt es dafür null.
   */
  const anschlussLage = (id: string, nr: string, drehung = 0, gespiegelt = false):
      { x: number; y: number } | null => {
    const z = holen(id);
    if (!z) return null;
    const r = klemmeFuer(id, nr);
    const a = r ? z.anschluesse.find(x => x.nr === r.nr) : undefined;
    if (!a) return null;
    return gedreht(z, a.x, a.y, drehung, gespiegelt);
  };

  /** Die Aussenmasse nach einer Drehung — 90° tauscht Breite und Höhe. */
  const masse = (id: string, drehung = 0): { w: number; h: number } => {
    const z = holen(id);
    if (!z) return { w: 0, h: 0 };
    const grad = ((Number(drehung) || 0) % 360 + 360) % 360;
    return (grad === 90 || grad === 270) ? { w: z.h, h: z.w } : { w: z.w, h: z.h };
  };

  return { RASTER, NAH, alle, holen, inGruppe, gruppen, gruppenName,
           alsSvg, anschlussLage, klemmeFuer, masse, melde, vergiss, hatStellungsbild };
})();

if (typeof window === 'undefined') {
  module.exports = ElektroFachzeichen;
} else {
  (window as any).Register = (window as any).Register || {};
  Register.fachzeichen = ElektroFachzeichen;
}
