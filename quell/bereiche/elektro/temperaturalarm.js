"use strict";
/*! ERZEUGT — NICHT VON HAND ÄNDERN. Quelle: src/bereiche/elektro/temperaturalarm.ts (npm run bauen:ts). */
const Temperaturalarm = (() => {
    let dateien;
    const bindeDateien = (dienste) => { dateien = dienste; };
    let seitenDienst;
    const bindeSeite = (dienst) => { seitenDienst = dienst; };
    const werkstatt = TemperaturalarmModell;
    const speicher = 'elektro:temperaturalarm:v1';
    const speicherGeraete = 'elektro:eigene-geraete:v1';
    const speicherTon = 'elektro:tonpegel:v1';
    const speicherZuletzt = 'elektro:zuletzt:v1';
    const istProjektDatei = (name) => /\.redion-elektro(?:\.json)?$/i.test(name);
    const projektDateiLimit = 16 * 1024 * 1024;
    const laengenFormat = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 2, useGrouping: false });
    const datenURL = (bild) => new Promise((fertig, fehler) => {
        const leser = new FileReader();
        leser.onerror = fehler;
        leser.onload = () => fertig(String(leser.result));
        leser.readAsDataURL(bild);
    });
    const svgStil = `
    svg { background: white; font-family: sans-serif; }
    text { fill: #172534; font-size: 12px; } .ta-symbolname, .ta-ortname { font-size: 10px; }
    .ta-svg-titel, .ta-raumtitel { font-size: 15px; font-weight: bold; }
    pattern path { stroke: #e1e6ec; fill: none; stroke-width: .6; }
    .ta-adertreffer, .ta-fluss, .ta-pintreffer, .ta-symboltreffer, .ta-ausrichtung, .ta-knick, .ta-kabel-offen,
    .ta-drahtvorschau, .ta-plan-messung, .ta-aderauswahl, .ta-gruppenrahmen, .ta-potentialsaum { display: none; }
    .ta-aderlinie, .ta-kabel, .ta-wand, .ta-tuer, .ta-masslinie { stroke: #253b51; stroke-width: 1.65; fill: none; }
    .ta-ader.lose .ta-aderlinie { stroke-dasharray: 4 3; }
    .ta-wand { stroke-width: 5; } .ta-kabel, .ta-masslinie { stroke: #205a9f; }
    /* Druck: Adern ohne Farbe schwarz, der Abstand einer Kreuzung weiss. Farbige Adern behalten
       ihre Aderfarbe (Isolation), die schwarze Seele darüber entfällt. */
    .ta-aderlinie, .ta-kabel { stroke: #000; } .ta-isolation ~ .ta-aderlinie { stroke: none; }
    .ta-kreuzungsabstand, .ta-tueroeffnung { fill: none; stroke: white; stroke-width: 7; }
    .ta-symbol path, .ta-symbol > circle, .ta-symbol .ta-motorbrett { fill: none; stroke: #172534; stroke-width: 1.6; }
    .ta-klemme, .ta-ort circle, .ta-raum { fill: white; stroke: #253b51; stroke-width: 1.5; }
    .ta-verbindungspunkt, .ta-loses-ende { fill: #000; } .ta-planhintergrund { opacity: .75; }
    .ta-aderetiketten rect { fill: white; stroke: #253b51; }
    .ta-aderetiketten path { fill: none; stroke: #253b51; }
    .ta-aderetiketten text { font-size: 12px; font-weight: bold; }
  `;
    const ansichten = {
        stromlauf: { label: 'Stromlaufschema', icon: 'graph' },
        geraete: { label: 'Geräteansicht', icon: 'box' },
        grundriss: { label: 'Grundriss', icon: 'home' },
        installation: { label: 'Installationsplan', icon: 'grid' },
        verdrahtung: { label: 'Verdrahtung', icon: 'clipboard' }
    };
    const symbol = (id, groesse = 18) => typeof Register !== 'undefined' ? Register.symbole?.alsSvg(id, groesse) ?? '' : '';
    const esc = (s) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const wert = (n, einheit) => n == null ? 'Nicht bestimmbar' : Stromfluss.zeige(Math.abs(n) < 1e-6 ? 0 : n, einheit);
    const titel = (p) => p.entwurf ? p.entwurf.name + (p.entwurf.lernkopie ? ' · Lernkopie' : '') : ({ fertig: 'Fertig verdrahtet', uebung: 'Selbst verdrahten', fehler: 'Fehlersuche' })[p.art];
    const laden = () => {
        const liste = Store.getMeta(speicher, []);
        return Array.isArray(liste) ? liste.filter(werkstatt.istProjekt) : [];
    };
    const speicherNotsicherung = 'elektro:notsicherung:v1';
    const staendeSchluessel = (projektId) => 'elektro:staende:v1:' + projektId;
    const { STAENDE_MAX, STAND_NAME_MAX, istStand } = werkstatt;
    const gueltigeZeit = (z) => typeof z === 'string' && !Number.isNaN(Date.parse(z));
    const istNotsicherung = (n) => {
        if (typeof n !== 'object' || !n)
            return false;
        const o = n;
        return typeof o.id === 'string' && gueltigeZeit(o.zeit) && typeof o.uebernommen === 'boolean'
            && werkstatt.istProjekt(o.projekt) && o.projekt.id === o.id;
    };
    function staendeVon(projektId) {
        const liste = Store.getMeta(staendeSchluessel(projektId), []);
        return Array.isArray(liste) ? liste.filter(istStand) : [];
    }
    function notsicherungLesen() {
        const roh = Store.getMeta(speicherNotsicherung, null);
        if (roh == null)
            return null;
        return istNotsicherung(roh) ? roh : 'ungueltig';
    }
    async function leseProjektDatei(datei, vorhanden) {
        if (datei.size > projektDateiLimit)
            throw new Error('Die Projektdatei ist grösser als 16 MB.');
        const paket = werkstatt.importierePaket(await datei.text(), Ids.long(), vorhanden);
        if (!paket)
            throw new Error('Die Datei enthält kein gültiges RED-ION-Elektroprojekt der Version 1.');
        return paket;
    }
    const vorhandenesZumImport = () => {
        const roh = Store.getMeta(speicherGeraete, []);
        return { geraete: Array.isArray(roh) ? roh.filter(werkstatt.istEigenesGeraet) : [], projektIds: laden().map(p => p.id), neueId: () => Ids.long() };
    };
    async function geraeteSichern(neue) {
        if (neue.length)
            await Store.metaListeAendern(speicherGeraete, (liste) => liste.filter(werkstatt.istEigenesGeraet).concat(neue));
    }
    async function staendeSichern(projektId, staende) {
        if (staende.length)
            await Store.metaListeAendern(staendeSchluessel(projektId), (alt) => alt.filter(istStand).concat(staende));
    }
    function zeichnen(wrap, ziel, eingang, eingangsMeldung, gewaehlt) {
        let projekte = laden();
        const letztesProjekt = (code) => projekte.filter(p => werkstatt.aufgabeVon(p) === code).at(-1);
        const zuletzt = ziel ?? Store.getMeta(speicher + ':aufgabe', 'alarm');
        let aufgabe = werkstatt.istModus(zuletzt) ? zuletzt : 'alarm';
        const neuesProjekt = (code) => code === 'eigen' ? werkstatt.leer(Ids.long()) : werkstatt.modelle[code].fabrik(Ids.long(), 'fertig');
        const gewaehltes = gewaehlt ? projekte.find(p => p.id === gewaehlt.projekt) : undefined;
        let projekt = eingang ?? gewaehltes ?? letztesProjekt(aufgabe) ?? neuesProjekt(aufgabe);
        if (eingang || gewaehltes)
            aufgabe = werkstatt.aufgabeVon(projekt);
        let modell = werkstatt.fuerProjekt(projekt);
        let beschriften = true;
        let adernummern = false;
        let leiterFilter = null;
        let aderAuswahlAktiv = false;
        let letzteVerdrahtung = null;
        let letztesLeiterModell = null;
        let abgeleiteteKennzeichen = new Map();
        let ansicht = gewaehltes && gewaehlt ? gewaehlt.ansicht : 'stromlauf';
        const sichtFokus = new Map();
        const eingepasst = new Set();
        const zoom = new Map();
        let schaltAusschnitt = null;
        let vergleich = null;
        let anschlussseite = false;
        let inspektorOffen = false;
        let schnellzeichnen = Store.getMeta('elektro:schnellzeichnen:v1', false) === true;
        let planfokus = schnellzeichnen && !!projekt.entwurf && !projekt.entwurf.lernkopie && ansicht === 'stromlauf';
        const schnellZuletzt = [];
        let panoramamodus = false;
        let gruppe = new Set();
        let gruppenmodus = false;
        let gruppengeste = null;
        let gruppenklickUnterdrueckt = false;
        let lernvorschau = null;
        let lernBauteil = null;
        let lernMarkierung = null;
        let hinweisZiele = new Set();
        let warumAuswahl = null;
        let sichtWiederherstellen = null;
        let sichtZiel = null;
        let temperatur = 20;
        let stellungen = {};
        const tastTimer = new Map();
        let uhren = {};
        let schutz = {};
        const rotoren = new Map();
        let letzterTakt = performance.now();
        let pausiert = false;
        let zeitBasis = performance.now(), zeitVersatz = 0;
        let zeitspur = [];
        const spurZeit = () => zeitVersatz + (pausiert ? 0 : (performance.now() - zeitBasis) / 1000);
        let folgeSichtbar = false;
        let schaltfolge = [];
        let kreisFilter = 'alles';
        let markerZeit = null;
        let markerMerk = null;
        let ergebnis = modell.takt(projekt, temperatur, stellungen, {}, {}).ergebnis;
        let stroeme = modell.aderstroeme(projekt, ergebnis);
        let spannungsAdern = modell.adernMitPotential(projekt, ergebnis);
        let planBedienen = false;
        let gehalten = null;
        let fokusAdern = new Set();
        let fokusTeile = new Set();
        let stromwegZiel = null;
        let fehlerHinweis = null;
        let paletteOffen = false;
        let palettenTeil = null;
        let palettenVorschau = null;
        let zielPin = null;
        let letzterSymbolklick = null;
        let auswahl = null;
        let teilAuswahl = null;
        let knotenEin = false;
        let markiert = null;
        let kabelWahl = null;
        let offen = null;
        let modus = werkstatt.fehlerAktiv(projekt) ? 'messen' : 'verdrahten';
        let versorgt = true;
        let ecken = [];
        let freieLinie = false;
        let aderGruppe = new Set();
        let neuesKennzeichen;
        let vergleichPin = null;
        let ersterPin = null;
        let zweiterPin = null;
        let messspitze = null;
        let stromzange = false;
        let zangenAder = null;
        let zangenVerlauf = [];
        let messprotokollOffen = false;
        let platzieren = false;
        let weg = null;
        let zeichenWeg = null;
        let streckeWahl = null;
        let fehlerfall = null;
        let fehlerAdern = new Set();
        let fehlerTeile = new Set();
        let rastet = false;
        let rueck = [];
        let vor = [];
        let hinweis = '';
        let pruefbericht = null;
        let ton = false;
        const stummSchluessel = 'elektro:ton-stumm:v1';
        let stumm = Store.getMeta(stummSchluessel, false) === true;
        let tonStart = null;
        const audio = TemperaturalarmTon.erstellen();
        const tonkanaele = Object.keys(TemperaturalarmTon.kanaele);
        const pegel = Store.getMeta(speicherTon, {});
        for (const kanal of tonkanaele)
            audio.pegel(kanal, typeof pegel?.[kanal] === 'number' ? pegel[kanal] : 100);
        const istAn = (id) => {
            if (!ergebnis.ok || ergebnis.konvergiert === false)
                return false;
            const motor = modell.teile.find(t => t.id === id && t.katalog === 'motorbrett');
            if (motor)
                return modell.motorBestromt(projekt, ergebnis, motor);
            const signal = modell.signale.find(s => s.id === id);
            return signal ? modell.signalAn(signal, ergebnis, uhren) : !!ergebnis.werte[id]?.fliesst;
        };
        const relay = (id) => {
            const signal = modell.signale.find(s => s.id === id && s.art === 'relais');
            return !!signal && ergebnis.ok && ergebnis.konvergiert !== false && modell.signalAn(signal, ergebnis, uhren);
        };
        const gespeicherteAder = () => projekt.adern.find(a => a.id === markiert);
        function leiterVon(ader) {
            if (ader.kennzeichen !== undefined)
                return ader.kennzeichen;
            if (letzteVerdrahtung !== projekt.adern || letztesLeiterModell !== modell) {
                abgeleiteteKennzeichen = modell.leiterKennzeichen(projekt);
                letzteVerdrahtung = projekt.adern;
                letztesLeiterModell = modell;
            }
            return abgeleiteteKennzeichen.get(ader.id) ?? null;
        }
        const leiterMarke = (kennzeichen) => kennzeichen
            ? `<span class="ta-leitermarke" data-leiter="${kennzeichen}" title="${werkstatt.leiter[kennzeichen]}">${kennzeichen}</span>` : '—';
        const geraete = () => {
            const fehlt = new Set(werkstatt.fehlendeBauteile(projekt));
            return Object.keys(modell.geraete).filter(id => !fehlt.has(id));
        };
        const bearbeitbar = () => !!projekt.entwurf && !projekt.entwurf.lernkopie;
        const teilGewahlt = () => modell.teile.find(t => t.id === teilAuswahl)
            ?? modell.teile.find(t => t.bmk === auswahl);
        const verbraucherBmk = (bmk) => modell.signale.some(s => s.id === bmk
            || modell.teile.find(t => t.id === s.id)?.bmk === bmk);
        const geraetAbgeblendet = (bmk) => fokusAdern.size > 0 && bmk !== auswahl && !fokusTeile.has(bmk);
        const gruppeZeigen = (id) => {
            const t = modell.teile.find(k => k.id === id);
            if (!t)
                return;
            geraetKlick(t.bmk);
            teilAuswahl = t.id;
        };
        const zeigeStelle = (ziele, text) => {
            const pins = ziele.filter(id => modell.istPin(id));
            const adern = projekt.adern.filter(a => ziele.includes(a.id));
            const bauteile = ziele.filter(id => !modell.istPin(id) && modell.teile.some(t => t.bmk === id));
            if (!pins.length && !adern.length && !bauteile.length)
                return;
            if (!istGrafik() && ansicht !== 'verdrahtung')
                perspektive('stromlauf');
            hinweisZiele = new Set([...pins, ...adern.map(a => a.id), ...bauteile]);
            const ersteAder = adern[0];
            lernMarkierung = pins[0] ?? null;
            if (ersteAder) {
                markiert = ersteAder.id;
                ersterPin = zweiterPin = null;
            }
            const ziel = pins[0] ?? ersteAder?.von;
            if (ziel)
                auswahl = modell.pinTeile.get(ziel)?.bmk ?? auswahl;
            else if (bauteile[0]) {
                auswahl = bauteile[0];
                teilAuswahl = modell.teile.find(t => t.bmk === bauteile[0])?.id ?? null;
            }
            hinweis = text;
            aktualisieren(false);
            const erstes = ziele.find(id => hinweisZiele.has(id));
            const el = erstes ? wurzel.querySelector(`.ta-bild [data-aktion][data-id="${erstes}"]`) : null;
            el?.scrollIntoView({ block: 'center', inline: 'center' });
            el?.focus({ preventScroll: true });
        };
        const geraetAktiv = (id) => {
            const teil = modell.teile.find(t => t.bmk === id);
            const physisch = teil?.id ?? id;
            const signal = modell.signale.find(a => a.id === id || a.id === physisch);
            if (signal?.art === 'relais')
                return relay(signal.id);
            if (modell.bedienung.some(b => b.id === physisch))
                return !!stellungen[physisch];
            const fuehler = modell.teile.find(t => t.bmk === id && t.zeichen === 'temperaturfuehler');
            if (fuehler)
                return temperatur >= (fuehler.werte?.T ?? modell.grenze);
            return (versorgt && (physisch === 'T1' || physisch === 'G1')) || istAn(signal?.id ?? physisch);
        };
        const motorZustand = (id) => {
            if (istAn(id))
                return 'laeuft';
            const stopp = rotoren.get(id)?.stopp ?? 0;
            return stopp && performance.now() - stopp < 1400 ? 'auslauf' : 'still';
        };
        const motorVerzoegerung = (id) => {
            const stopp = rotoren.get(id)?.stopp ?? 0;
            return motorZustand(id) === 'auslauf' && stopp ? Math.round(performance.now() - stopp) : Math.round(performance.now() % 900);
        };
        const zustandsText = (id) => {
            const signal = modell.signale.find(a => a.id === id);
            if (signal?.art === 'motor') {
                const z = motorZustand(id);
                const motor = modell.teile.find(t => t.id === id && t.katalog === 'motorbrett');
                if (motor) {
                    if (werkstatt.fehlerAktiv(projekt))
                        return ' · ' + (z === 'laeuft' ? 'läuft' : 'still');
                    const richtung = modell.motorwerte(projekt, ergebnis, motor).phasefolge;
                    return ' · ' + (richtung === 'rechts' ? 'Rechtslauf' : richtung === 'links' ? 'Linkslauf' : 'Drehfeld nicht bestimmt');
                }
                return ' · ' + (z === 'laeuft' ? 'läuft · Rechtslauf (Modell)' : z === 'auslauf' ? 'läuft aus · Rechtslauf (Modell)' : 'still');
            }
            if (signal?.art === 'relais')
                return relay(id) ? ' · angezogen' : ' · abgefallen';
            return '';
        };
        const istGrafik = () => ansicht === 'stromlauf' || ansicht === 'geraete';
        const attrs = (befehl, id, label, pressed) => `role="button" tabindex="0" data-aktion="${befehl}" data-id="${id}" aria-label="${esc(label)}"${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}`;
        const aktion = (id, label, name = '', extra = '') => `<button type="button" data-aktion="${id}"${name ? ` data-id="${name}"` : ''} ${extra}>${label}</button>`;
        const stromText = { aus: 'Strom aus', an: 'Strom an', pause: 'Pausiert', schutz: 'Schutz ausgelöst' };
        const stromSymbol = {
            aus: '<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6"/>',
            an: '<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M3.6 8c1.1-1.9 2.1-1.9 3.2 0s2.1 1.9 3.2 0 1.3-1.4 2.2-.7" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>',
            pause: '<path d="M5.4 4v8M10.6 4v8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
            schutz: '<path d="M8 2.1 14.4 13.4H1.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6.3v3.3M8 11.4v.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'
        };
        const wurzel = document.createElement('section');
        wurzel.className = 'ta-labor';
        wurzel.innerHTML = `
      <header class="ta-header">
        <div class="ta-identitaet">
          <div class="ta-projekttitel">
            ${aktion('zurueck', symbol('arrowL', 17), '', 'class="ta-zurueck" aria-label="Zur Elektro-Übersicht" title="Zur Elektro-Übersicht"')}
            <h1></h1>
          </div>
          <p class="ta-beschreibung"></p>
        </div>
        <div class="ta-kopfaktionen">
          ${aktion('versorgung', '<span id="ta-stromzustand" class="ta-stromstatus" role="status"></span>', '', 'class="ta-stromknopf" aria-pressed="true" aria-describedby="ta-stromzustand"')}
          <details class="ta-simmenue" data-werkstattmenue>
            <summary>Simulation</summary>
            <div class="ta-menuefeld ta-bedienung">
              <label class="ta-temp">Temperatur <output for="ta-temperatur">20 °C</output>
                <input type="range" id="ta-temperatur" min="0" max="100" value="20" aria-describedby="ta-grenze">
                <small id="ta-grenze">Beispielschwelle 50 °C</small>
              </label>
              <div class="ta-reihe ta-temp-knopfe">${aktion('kalt', '20 °C')}${aktion('warm', '65 °C')}</div>
              <div class="ta-reihe ta-schalter"></div>
              <div class="ta-reihe ta-zeit" hidden>
                <span id="ta-zeitstand"></span>${aktion('zeit', '+30 s simulieren')}
              </div>
              <div class="ta-simulation" role="group" aria-label="Simulationszeit und Ton">
                ${aktion('sim-pause', 'Simulation pausieren', '', 'aria-pressed="false"')}
                ${aktion('sim-schritt', 'Einzelschritt +1 s')}
                ${aktion('ton', 'Ton einschalten', '', 'aria-pressed="false"')}
                ${aktion('tonpegel', 'Lautstärken')}
                ${aktion('schaltfolge', 'Schaltfolge', '', 'aria-pressed="false"')}
                ${aktion('fehlerfall', 'Fehlerfall', '', 'hidden')}
              </div>
            </div>
          </details>
          <details class="ta-projektmenue" data-werkstattmenue>
            <summary>Projektmenü</summary>
            <section class="ta-menuefeld ta-projekte" aria-label="Projekt auswählen">
              <div class="ta-reihe ta-header-aktionen">
                ${aktion('beispiele', 'Beispiel öffnen', '', 'class="ta-hauptaktion"')}
                ${aktion('eigen-neu', 'Leeres Projekt')}
              </div>
              <div class="ta-projektzeile">
                <label class="ta-projektfeld"><span id="ta-aufgabe-label">Aufgabe</span>
                  <select data-feld="aufgabe" aria-labelledby="ta-aufgabe-label">${werkstatt.codes.map(code => {
            const v = werkstatt.modelle[code];
            return `<option value="${code}">${esc(v.kapitel + ' · ' + v.titel)}</option>`;
        }).join('')}<option value="eigen">Eigene Übungen</option></select>
                </label>
                <label class="ta-projektfeld"><span id="ta-projekt-label">Projekt</span>
                  <select data-feld="projekt" aria-labelledby="ta-projekt-label"></select>
                </label>
              </div>
              <div class="ta-reihe ta-vorlagen" role="group" aria-label="Neue Kopie">
                <span>Neue Kopie</span>
                ${aktion('neu', 'Fertig verdrahtet', 'fertig')}${aktion('neu', 'Selbst verdrahten', 'uebung')}${aktion('neu', 'Fehlersuche', 'fehler')}
              </div>
              <nav class="ta-zuletzt" aria-label="Zuletzt geöffnete Elektroprojekte" hidden></nav>
              <div class="ta-datei">
                ${aktion('projekt-kopie', 'Als eigene Übung kopieren')}
                ${aktion('projekt-name', 'Projekt benennen')}
                ${aktion('stand-speichern', 'Stand speichern …')}${aktion('staende', 'Gespeicherte Stände')}
                ${aktion('geraet-erstellen', 'Eigenes Gerät anlegen')}
                ${aktion('import', 'Projekt importieren')}${aktion('export', 'Projekt exportieren')}
                ${aktion('aderetiketten-export', 'Aderetiketten als CSV speichern')}
                ${aktion('listen-export', 'Listen exportieren …')}
                ${aktion('plan-drucken', 'Plan als PDF speichern')}
                ${aktion('in-seite', 'In Seite einfügen …')}
                ${aktion('lehrmittel', 'Lehrmittel-Abgleich')}
                ${aktion('start-werkstatt', 'Werkstatt beim Start öffnen')}
              </div>
            </section>
          </details>
          <input type="file" data-feld="import" accept=".redion-elektro,.redion-elektro.json,.json,application/json" hidden>
        </div>
      </header>
      <div class="ta-ansichtsbereich">
        <div class="ta-ansichten" role="group" aria-label="Ansichten">
          ${Object.entries(ansichten).map(([id, a]) => aktion('ansicht', symbol(a.icon) + '<span>' + a.label + '</span>', id, `aria-pressed="${id === ansicht}" tabindex="${id === ansicht ? 0 : -1}"${id === ansicht ? ' aria-current="page"' : ''}`)).join('')}
        </div>
      </div>
      <div class="ta-arbeit">
        <aside id="ta-bauteilpalette" class="ta-katalog" aria-label="Bauteilpalette" hidden>
          <div class="ta-katalog-kopf">
            <h2>Bauteilpalette</h2>
            ${aktion('palette', '×', '', 'aria-label="Bauteilpalette schliessen"')}
          </div>
          <input type="search" class="ta-katalog-suche" placeholder="Bauteile suchen" aria-label="Bauteile suchen">
          <div class="ta-katalog-liste"></div>
          <div class="ta-katalog-vorschau" hidden></div>
        </aside>
        <div class="ta-haupt" tabindex="-1" aria-label="Plan und Werkzeuge">
          <div class="ta-werkzeuge">
            <div class="ta-werkzeuggruppe" role="group" aria-label="Direkte Werkzeuge"></div>
            <div class="ta-neue-ader" role="toolbar" aria-label="Neue Ader" hidden></div>
            <div class="ta-werkzeugoptionen">
              <details class="ta-werkzeugmenue" data-werkstattmenue>
                <summary>Werkzeuge</summary>
                <div class="ta-menuefeld ta-weitere-werkzeuge"></div>
              </details>
              <div class="ta-verlauf"></div>
            </div>
            <div class="ta-gruppenleiste"></div>
          </div>
          <div class="ta-schnellwahl" role="group" aria-label="Schnellzeichen-Bauteile" hidden>
            <input type="search" class="ta-schnellsuche" aria-label="Schnell Bauteile suchen" placeholder="Bauteile (B)" autocomplete="off">
            <div class="ta-schnelltreffer"></div>
          </div>
          <div class="ta-messgeraet" role="group" aria-label="Virtuelles Multimeter" hidden></div>
          <div class="ta-messanzeige" aria-live="polite" hidden></div>
          <section class="ta-messverlauf" aria-label="Messprotokoll" hidden></section>
          <div class="ta-planbereich">
            <div class="ta-planstatus" hidden>
              <div class="ta-planmeldung" role="status" aria-atomic="true"></div>
              ${aktion('plan-auswahl-leeren', '×', '', 'aria-label="Auswahl aufheben" title="Auswahl aufheben"')}
            </div>
            <div class="ta-plaene">
              <div class="ta-planfeld">
                <div class="ta-bild"></div>
                <button class="ta-mini" type="button" aria-label="Planausschnitt zur Mitte verschieben" hidden>
                  <svg viewBox="0 0 100 60" aria-hidden="true"><g></g><rect/></svg>
                </button>
              </div>
              <section class="ta-vergleich" aria-label="Vergleichsansicht" hidden>
                <label>Zweite Ansicht <select data-feld="vergleich"></select></label>
                <div class="ta-vergleichsbild"></div>
              </section>
              <div class="ta-kreisfilter" hidden></div>
              <section class="ta-kontaktspiegel" aria-label="Kontaktspiegel der Spulen" hidden></section>
            </div>
          </div>
          <div class="ta-legende"></div>
          <p class="ta-plananleitung" role="status" hidden></p>
          <div class="ta-signale" aria-live="polite"></div>
          <section class="ta-schaltfolge" aria-label="Schaltfolge" hidden></section>
        </div>
        <aside class="ta-inspektor" tabindex="-1" aria-label="Anschlüsse und Messwerte"></aside>
      </div>
      <p class="ta-meldung" role="status"></p>
      <section class="ta-autor" hidden></section>
      <details class="ta-quellen"><summary>Tonquellen</summary>
        <p>Gekürzte Aufnahmen von <a href="https://freesound.org/s/740267/">FOSSarts</a>,
          <a href="https://freesound.org/s/384698/">bassmosphere</a> und
          <a href="https://freesound.org/s/183995/">qubodup</a> unter
          <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>.
          Die Büroglocke verwendet einen bearbeiteten Ausschnitt von
          <a href="https://freesound.org/s/7056/">bell.wav von mystiscool</a> unter
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p></details>`;
        wrap.replaceChildren(wurzel);
        const ui = (name) => wurzel.querySelector(name);
        const aufgabenFeld = wurzel.querySelector('[data-feld="aufgabe"]');
        const projektFeld = wurzel.querySelector('[data-feld="projekt"]');
        const importFeld = wurzel.querySelector('[data-feld="import"]');
        const lauftext = (nachricht) => {
            hinweis = nachricht;
            ui('.ta-meldung').textContent = nachricht;
        };
        function schreiben(entwurf, text = 'Änderung') {
            setzen({ ...projekt, entwurf }, text);
        }
        function dialog(titel, inhalt, tastentext, speichern) {
            const fenster = document.createElement('dialog');
            fenster.className = 'ta-dialog';
            fenster.setAttribute('aria-label', titel);
            fenster.innerHTML = `<form><h2>${esc(titel)}</h2>${inhalt}<p class="ta-dialog-fehler" role="alert"></p>
        <div class="ta-reihe"><button type="submit">${esc(tastentext)}</button>
        <button type="button" data-dialog-abbrechen>Abbrechen</button></div></form>`;
            wurzel.append(fenster);
            const form = fenster.querySelector('form');
            form.addEventListener('submit', e => {
                e.preventDefault();
                const fehler = speichern(new FormData(form));
                if (fehler) {
                    fenster.querySelector('.ta-dialog-fehler').textContent = fehler;
                    return;
                }
                fenster.close();
                aktualisieren();
            });
            fenster.querySelector('[data-dialog-abbrechen]').addEventListener('click', () => fenster.close());
            fenster.addEventListener('close', () => fenster.remove(), { once: true });
            fenster.showModal();
            return form;
        }
        const speicherLehrmittel = 'elektro:lehrmittel-abgleich:v1';
        const lehrmittelGruppen = {
            G: 'Spannungsquellen', S: 'Schalter und Taster', K: 'Relais und Kontakte', Q: 'Schütze und Motorschutz',
            P: 'Lampen und Melder', M: 'Motoren', F: 'Schutzgeräte', B: 'Fühler und Endschalter', R: 'Widerstände',
            T: 'Transformatoren', X: 'Klemmen', A: 'Messgeräte'
        };
        function lehrmittelLesen() {
            const roh = Store.getMeta(speicherLehrmittel, {});
            const ergebnis = {};
            if (!roh || typeof roh !== 'object' || Array.isArray(roh))
                return ergebnis;
            for (const [id, wert] of Object.entries(roh)) {
                if (!werkstatt.istKatalog(id) || !wert || typeof wert !== 'object')
                    continue;
                const notiz = wert.notiz;
                ergebnis[id] = { haken: wert.haken === true, notiz: typeof notiz === 'string' ? notiz.slice(0, 200) : '' };
            }
            return ergebnis;
        }
        function lehrmittelDialog() {
            const alle = Object.entries(werkstatt.katalog);
            const stand = lehrmittelLesen();
            const zaehlText = () => `${Object.values(lehrmittelLesen()).filter(e => e.haken).length} von ${alle.length} abgeglichen`;
            const zeile = (id, art) => {
                const eintrag = stand[id] ?? { haken: false, notiz: '' };
                const klemmen = art.nr.split(' ').filter(Boolean);
                const probe = { id: 'abgleich-' + id, bmk: 'X', zeichen: art.zeichen, punkt: [0, 0], klemmen, katalog: id };
                return `<li class="ta-abgleich-zeile" data-abgleich="${esc(id)}">
          <svg class="ta-abgleich-zeichen" viewBox="-70 -42 140 84" aria-hidden="true" focusable="false">${zeichenSvg(probe, true)}</svg>
          <div class="ta-abgleich-text"><b>${esc(art.name)}</b>
          <span>Kennbuchstabe ${esc(art.praefix)} · Klemmen ${klemmen.length ? klemmen.map(k => esc(k)).join(', ') : 'keine'}</span></div>
          <label class="ta-abgleich-haken"><input type="checkbox" name="haken-${esc(id)}" data-haken="${esc(id)}"${eintrag.haken ? ' checked' : ''}> stimmt mit meinem Lehrmittel überein</label>
          <label class="ta-abgleich-notiz">Notiz <textarea name="notiz-${esc(id)}" data-notiz="${esc(id)}" maxlength="200" rows="2">${esc(eintrag.notiz)}</textarea></label>
        </li>`;
            };
            const reihenfolge = Object.keys(lehrmittelGruppen);
            const gruppe = (titel, eintraege) => eintraege.length ? `<section class="ta-abgleich-gruppe"><h3>${esc(titel)}</h3><ul>${eintraege.map(([id, art]) => zeile(id, art)).join('')}</ul></section>` : '';
            const inhalt = reihenfolge.map(k => gruppe(lehrmittelGruppen[k], alle.filter(([, a]) => a.praefix === k)))
                .concat(gruppe('Weitere Bauteile', alle.filter(([, a]) => !reihenfolge.includes(a.praefix)))).join('');
            const form = dialog('Lehrmittel-Abgleich', `<p class="ta-abgleich-zaehl" aria-live="polite" data-zaehl>${esc(zaehlText())}</p>
        <p>Lege dein Lehrmittel neben diese Liste und setze das Häkchen, wenn Schaltzeichen, Name, Kennbuchstabe und Klemmen übereinstimmen. Die Notiz ist für dich.</p>${inhalt}`, 'Fertig', () => undefined);
            form.classList.add('ta-abgleich');
            const zaehl = form.querySelector('[data-zaehl]');
            const speichern = (id, teil) => {
                const werte = lehrmittelLesen();
                werte[id] = { ...(werte[id] ?? { haken: false, notiz: '' }), ...teil };
                Store.setMeta(speicherLehrmittel, werte);
                zaehl.textContent = zaehlText();
            };
            form.querySelectorAll('[data-haken]').forEach(feld => feld.addEventListener('change', () => speichern(feld.dataset.haken, { haken: feld.checked })));
            form.querySelectorAll('[data-notiz]').forEach(feld => feld.addEventListener('input', () => speichern(feld.dataset.notiz, { notiz: feld.value.slice(0, 200) })));
        }
        function eigeneKopie(neu, meldung) {
            schalten(neu);
            ansicht = 'stromlauf';
            Store.setMeta(speicher + ':aufgabe', aufgabe);
            speichern();
            hinweis = meldung;
        }
        function projektName() {
            const e = projekt.entwurf;
            if (!e || !bearbeitbar())
                return;
            dialog('Projekt benennen', `<label>Projektname <input name="name" maxlength="90" required value="${esc(e.name)}"></label>`, 'Name speichern', daten => {
                const name = String(daten.get('name') ?? '').trim();
                if (!name)
                    return 'Gib einen Projektnamen ein.';
                schreiben({ ...e, name });
                return undefined;
            });
        }
        function standSpeichern() {
            const vorschlaege = ['Aufgabe', 'Meine Lösung', 'Korrigiert'];
            const form = dialog('Stand speichern', `<label>Name des Stands <input name="name" maxlength="${STAND_NAME_MAX}" required value="Aufgabe"></label>
        <div class="ta-reihe" role="group" aria-label="Vorschläge">${vorschlaege.map(v => `<button type="button" data-vorschlag="${esc(v)}">${esc(v)}</button>`).join('')}</div>`, 'Stand speichern', daten => {
                const name = String(daten.get('name') ?? '').trim();
                if (!name)
                    return 'Gib dem Stand einen Namen.';
                if (name.length > STAND_NAME_MAX)
                    return `Der Name darf höchstens ${STAND_NAME_MAX} Zeichen lang sein.`;
                if (staendeVon(projekt.id).length >= STAENDE_MAX) {
                    return `Es sind schon ${STAENDE_MAX} Stände gespeichert. Lösche zuerst einen unter „Gespeicherte Stände“; es wird nichts still ersetzt.`;
                }
                const eintrag = { id: Ids.long(), name, zeit: new Date().toISOString(), projekt: structuredClone(projekt) };
                void Store.metaListeAendern(staendeSchluessel(projekt.id), (alt) => alt.filter(istStand).concat(eintrag))
                    .then(() => {
                    if (!wurzel.isConnected)
                        return;
                    hinweis = `Stand «${name}» gespeichert.`;
                    ui('.ta-meldung').textContent = hinweis;
                })
                    .catch(() => {
                    hinweis = 'Der Stand konnte nicht dauerhaft gespeichert werden.';
                    if (wurzel.isConnected)
                        ui('.ta-meldung').textContent = hinweis;
                });
                return undefined;
            });
            form.querySelectorAll('[data-vorschlag]').forEach(knopf => knopf.addEventListener('click', () => {
                form.elements.namedItem('name').value = knopf.dataset.vorschlag ?? '';
            }));
        }
        function staendeListe() {
            const liste = staendeVon(projekt.id).slice().reverse();
            const zeilen = liste.map(s => `<li class="ta-stand" data-stand="${esc(s.id)}">
        <span class="ta-stand-name">${esc(s.name)}</span>
        <time datetime="${esc(s.zeit)}">${esc(new Date(s.zeit).toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' }))}</time>
        <span class="ta-reihe" data-stand-aktionen><button type="button" data-stand-kopie="${esc(s.id)}">Als Kopie öffnen</button>
        <button type="button" data-stand-loeschen="${esc(s.id)}">Löschen</button></span></li>`).join('');
            const form = dialog('Gespeicherte Stände', liste.length
                ? `<ul class="ta-staende">${zeilen}</ul>`
                : '<p>Noch keine Stände gespeichert. Im Projektmenü unter „Stand speichern …“ anlegen.</p>', 'Schliessen', () => undefined);
            form.addEventListener('click', e => {
                const ziel = e.target.closest('button[data-stand-kopie], button[data-stand-loeschen], button[data-stand-loeschen-ja], button[data-stand-loeschen-nein]');
                if (!ziel)
                    return;
                const zeile = ziel.closest('[data-stand]');
                const aktionen = zeile.querySelector('[data-stand-aktionen]');
                const id = zeile.dataset.stand;
                if (ziel.dataset.standKopie !== undefined) {
                    const stand = staendeVon(projekt.id).find(s => s.id === id);
                    if (!stand)
                        return;
                    const neu = stand.projekt.entwurf
                        ? { ...structuredClone(stand.projekt), id: Ids.long(), entwurf: { ...structuredClone(stand.projekt.entwurf), name: `${stand.projekt.entwurf.name} · ${stand.name}`.slice(0, 90) } }
                        : werkstatt.kopie(Ids.long(), stand.projekt, {});
                    if (!werkstatt.istProjekt(neu)) {
                        hinweis = 'Dieser Stand lässt sich nicht als Kopie öffnen.';
                        return;
                    }
                    form.closest('dialog')?.close();
                    eigeneKopie(neu, 'Stand als Kopie geöffnet.');
                    aktualisieren();
                    return;
                }
                if (ziel.dataset.standLoeschen !== undefined) {
                    aktionen.innerHTML = `<span>Wirklich löschen?</span> <button type="button" data-stand-loeschen-ja="${esc(id)}">Ja, löschen</button>
            <button type="button" data-stand-loeschen-nein="${esc(id)}">Nein</button>`;
                    aktionen.querySelector('[data-stand-loeschen-nein]').focus();
                    return;
                }
                if (ziel.dataset.standLoeschenNein !== undefined) {
                    aktionen.innerHTML = `<button type="button" data-stand-kopie="${esc(id)}">Als Kopie öffnen</button>
            <button type="button" data-stand-loeschen="${esc(id)}">Löschen</button>`;
                    aktionen.querySelector('[data-stand-loeschen]').focus();
                    return;
                }
                void Store.metaListeAendern(staendeSchluessel(projekt.id), (alt) => alt.filter(istStand).filter(s => s.id !== id))
                    .then(() => {
                    zeile.remove();
                    if (!form.querySelector('[data-stand]')) {
                        const leer = document.createElement('p');
                        leer.textContent = 'Noch keine Stände gespeichert. Im Projektmenü unter „Stand speichern …“ anlegen.';
                        form.querySelector('.ta-staende')?.replaceWith(leer);
                    }
                })
                    .catch(() => {
                    aktionen.insertAdjacentHTML('beforeend', '<span role="alert">Der Stand konnte nicht gelöscht werden.</span>');
                });
            });
        }
        function kennzeichenDialog(id) {
            if (!bearbeitbar() || !modell.istGeraet(id))
                return;
            dialog('Kennzeichen ändern', `<label>Betriebsmittelkennzeichen
        <input name="bmk" maxlength="21" pattern="[A-Z][A-Za-z0-9]{0,20}" required value="${esc(id)}">
      </label>`, 'Kennzeichen speichern', daten => {
                const bmk = String(daten.get('bmk') ?? '').trim();
                const neu = werkstatt.kennzeichenAendern(projekt, id, bmk);
                if (!neu)
                    return 'Wähle ein freies Kennzeichen mit einem Grossbuchstaben am Anfang.';
                if (neu !== projekt) {
                    setzen(neu, 'Kennzeichen geändert');
                    geraetKlick(bmk);
                    hinweis = 'Kennzeichen geändert.';
                }
                return undefined;
            }).querySelector('input')?.select();
        }
        let neueAderfarbe;
        function farbpunkt(farbe) {
            const hintergrund = farbe === 'Grün-Gelb' ? 'repeating-linear-gradient(135deg,#39a555 0 4px,#f4dc45 4px 8px)'
                : farbe ? werkstatt.aderfarben[farbe] : 'transparent';
            return `<i class="ta-farbpunkt" aria-hidden="true" style="background:${hintergrund}"></i>`;
        }
        function adernFuerAenderung(id, mehrere) {
            return projekt.adern.filter(a => mehrere ? aderGruppe.has(a.id) : a.id === id);
        }
        function aderfarbeDialog(id, mehrere = false) {
            if (!bearbeitbar())
                return;
            const zielAdern = adernFuerAenderung(id, mehrere);
            if ((id || mehrere) && !zielAdern.length)
                return;
            const aktuell = zielAdern.length ? zielAdern[0].farbe : neueAderfarbe;
            const einheitlich = zielAdern.every(a => a.farbe === aktuell);
            const farben = [undefined, ...Object.keys(werkstatt.aderfarben).filter(werkstatt.istAderfarbe)];
            const optionen = farben.map(farbe => `<label><input type="radio" name="farbe"
        value="${farbe ?? ''}" ${einheitlich && farbe === aktuell ? 'checked' : ''}>${farbpunkt(farbe)}<span>${farbe ?? 'Automatisch'}</span><b aria-hidden="true">✓</b></label>`).join('');
            const titel = mehrere ? 'Farbe für ' + zielAdern.length + ' ausgewählte Adern'
                : id ? 'Farbe für Ader ' + id.slice(1) : 'Farbe für neue Adern';
            dialog(titel, `<div class="ta-farbpalette">${optionen}</div>`, 'Farbe übernehmen', daten => {
                const wert = daten.get('farbe');
                if (wert !== '' && !werkstatt.istAderfarbe(wert))
                    return 'Wähle eine Aderfarbe.';
                const farbe = wert || undefined;
                if (!zielAdern.length)
                    neueAderfarbe = farbe;
                else {
                    const aendern = new Set(zielAdern.filter(a => a.farbe !== farbe).map(a => a.id));
                    if (aendern.size)
                        setzen({ ...projekt, adern: projekt.adern.map(a => {
                                if (!aendern.has(a.id))
                                    return a;
                                const { farbe: _alt, ...basis } = a;
                                return farbe ? { ...basis, farbe } : basis;
                            }) }, aendern.size === 1 ? 'Aderfarbe ändern' : 'Aderfarben ändern');
                }
                return undefined;
            });
        }
        function aderKennzeichenDialog(id, mehrere = false) {
            const zielAdern = adernFuerAenderung(id, mehrere);
            const a = zielAdern[0];
            if (!a || !bearbeitbar())
                return;
            const auswahl = a.kennzeichen === undefined ? 'auto' : a.kennzeichen ?? 'leer';
            const auto = mehrere ? null : a.kennzeichen === undefined ? leiterVon(a) : modell.leiterKennzeichen(projekt).get(a.id);
            const einheitlich = zielAdern.every(w => w.kennzeichen === a.kennzeichen);
            const optionen = Object.entries(werkstatt.leiter).map(([zeichen, name]) => `<option value="${zeichen}">${zeichen} · ${name}</option>`).join('');
            const form = dialog(mehrere ? 'Kennzeichen für ' + zielAdern.length + ' ausgewählte Adern' : 'Aderkennzeichen ändern', `
        <label>Aderkennzeichen <select name="leiter" required>
          ${einheitlich ? '' : '<option value="" disabled>Bitte wählen</option>'}
          <option value="auto">Automatisch${auto ? ' · ' + auto : ''}</option>
          <option value="leer">Ohne Kennzeichen</option>${optionen}
        </select></label>`, 'Aderkennzeichen speichern', daten => {
                const art = daten.get('leiter');
                if (art !== 'auto' && art !== 'leer' && !werkstatt.istKennzeichen(art))
                    return 'Wähle ein Aderkennzeichen.';
                const kennzeichen = art === 'auto' ? undefined : art === 'leer' ? null : art;
                const aendern = new Set(zielAdern.filter(w => w.kennzeichen !== kennzeichen).map(w => w.id));
                if (aendern.size) {
                    const adern = projekt.adern.map(w => {
                        if (!aendern.has(w.id))
                            return w;
                        const { kennzeichen: _bisher, ...basis } = w;
                        return kennzeichen === undefined ? basis : { ...basis, kennzeichen };
                    });
                    setzen({ ...projekt, adern }, 'Aderkennzeichen ändern');
                    if (leiterFilter && adern.some(w => aendern.has(w.id) && leiterVon(w) !== leiterFilter))
                        leiterFilter = null;
                    hinweis = 'Aderkennzeichen gespeichert.';
                }
                return undefined;
            });
            form.querySelector('select[name="leiter"]').value = einheitlich ? auswahl : '';
        }
        function aderGruppeFarbeDialog() {
            const ids = aderGruppeIds();
            if (!ids.length || !bearbeitbar())
                return;
            const gewaehlt = projekt.adern.filter(a => ids.includes(a.id));
            const gemeinsam = gewaehlt.every(a => a.farbe === gewaehlt[0].farbe) ? gewaehlt[0].farbe : undefined;
            const farben = [undefined, ...Object.keys(werkstatt.aderfarben).filter(werkstatt.istAderfarbe)];
            const optionen = farben.map(farbe => `<label><input type="radio" name="farbe"
        value="${farbe ?? ''}" ${farbe === gemeinsam ? 'checked' : ''}>${farbpunkt(farbe)}<span>${farbe ?? 'Automatisch'}</span><b aria-hidden="true">✓</b></label>`).join('');
            dialog(`Farbe für ${ids.length} Adern`, `<div class="ta-farbpalette">${optionen}</div>`, 'Farbe übernehmen', daten => {
                const wert = daten.get('farbe');
                if (wert !== '' && !werkstatt.istAderfarbe(wert))
                    return 'Wähle eine Aderfarbe.';
                const farbe = werkstatt.istAderfarbe(wert) ? wert : undefined;
                setzen({ ...projekt, adern: projekt.adern.map(a => {
                        if (!ids.includes(a.id))
                            return a;
                        const { farbe: _bisher, ...basis } = a;
                        return farbe ? { ...basis, farbe } : basis;
                    }) });
                hinweis = `Farbe für ${ids.length} Adern geändert.`;
                return undefined;
            });
        }
        function aderGruppeKennzeichenDialog() {
            const ids = aderGruppeIds();
            if (!ids.length || !bearbeitbar())
                return;
            const optionen = Object.entries(werkstatt.leiter).map(([zeichen, name]) => `<option value="${zeichen}">${zeichen} · ${esc(name)}</option>`).join('');
            dialog(`Kennzeichen für ${ids.length} Adern`, `<label>Aderkennzeichen <select name="leiter">
          <option value="auto">Automatisch</option>
          <option value="leer">Ohne Kennzeichen</option>${optionen}
        </select></label>`, 'Kennzeichen übernehmen', daten => {
                const art = daten.get('leiter');
                if (art !== 'auto' && art !== 'leer' && !werkstatt.istKennzeichen(art))
                    return 'Wähle ein Aderkennzeichen.';
                setzen({ ...projekt, adern: projekt.adern.map(a => {
                        if (!ids.includes(a.id))
                            return a;
                        const { kennzeichen: _bisher, ...basis } = a;
                        return art === 'auto' ? basis : { ...basis, kennzeichen: art === 'leer' ? null : art };
                    }) });
                hinweis = `Aderkennzeichen für ${ids.length} Adern gespeichert.`;
                return undefined;
            });
        }
        function eigenesGeraetDialog() {
            if (!bearbeitbar())
                return;
            const form = dialog('Eigenes Gerät anlegen', `
        <label>Gerätename <input name="name" maxlength="45" required></label>
        <label>Schaltverhalten <select name="basis">${Object.entries(werkstatt.eigenBasis).map(([id, name]) => `<option value="${id}">${esc(name)}</option>`).join('')}</select></label>
        <label data-widerstand hidden>Widerstand in Ohm <input name="r" type="number" min="0.1" max="1000000" step="any" value="100"></label>
        <div class="ta-form-zeile"><label>Erster Anschluss <input name="k1" value="1" maxlength="12" required></label>
        <label>Zweiter Anschluss <input name="k2" value="2" maxlength="12" required></label>
        <label data-dritte-klemme hidden>Dritter Anschluss <input name="k3" value="3" maxlength="12" required></label></div>
        <label>Symbolform <select name="form"><option value="kasten">Rechteck</option>
          <option value="kreis">Kreis</option><option value="schaltzeichen">Fachzeichen des Schaltverhaltens</option></select></label>
        <label>Symbolkürzel im Schema <input name="symbol" maxlength="12" placeholder="z. B. KT" required></label>
        <label>Gerätebild (optional) <input name="bild" type="file" accept="image/png,image/jpeg,image/webp"></label>
      `, 'Gerät in Bibliothek speichern', daten => {
                const name = String(daten.get('name') ?? '').trim(), symbol = String(daten.get('symbol') ?? '').trim();
                const basis = String(daten.get('basis'));
                const klemmen = (basis === 'wechsler' ? ['k1', 'k2', 'k3'] : ['k1', 'k2'])
                    .map(k => String(daten.get(k) ?? '').trim());
                const form = String(daten.get('form'));
                const eigen = { id: Ids.long(), name, symbol, basis, klemmen, form,
                    ...(basis === 'widerstand' ? { widerstand: Number(daten.get('r')) } : {}) };
                if (!werkstatt.istEigenesGeraet(eigen))
                    return 'Ergänze Namen, Symbol und unterschiedliche Anschlussnamen.';
                const bild = daten.get('bild');
                if (bild instanceof File && bild.size && (!['image/png', 'image/jpeg', 'image/webp'].includes(bild.type) || bild.size > 88000))
                    return 'Verwende für das Gerätebild PNG, JPEG oder WebP bis 88 KB.';
                void (async () => {
                    let eintrag = eigen;
                    if (bild instanceof File && bild.size) {
                        const url = await datenURL(bild);
                        const kleinteil = { ...eigen, bild: url };
                        if (!werkstatt.istEigenesGeraet(kleinteil))
                            throw new Error('Ungültiges Gerätebild');
                        eintrag = kleinteil;
                    }
                    await Store.metaListeAendern(speicherGeraete, (liste) => liste.filter(werkstatt.istEigenesGeraet).concat(eintrag));
                    if (wurzel.isConnected)
                        lauftext('Eigenes Gerät gespeichert. Es ist unter «Bauteil hinzufügen» verfügbar.');
                })().catch(() => {
                    if (wurzel.isConnected)
                        lauftext('Das eigene Gerät konnte nicht gespeichert werden.');
                });
                return undefined;
            });
            const basis = form.querySelector('[name="basis"]');
            basis.addEventListener('change', () => {
                form.querySelector('[data-widerstand]').hidden = basis.value !== 'widerstand';
                form.querySelector('[data-dritte-klemme]').hidden = basis.value !== 'wechsler';
            });
        }
        function eigeneGeraete() {
            const roh = Store.getMeta(speicherGeraete, []);
            return Array.isArray(roh) ? roh.filter(werkstatt.istEigenesGeraet) : [];
        }
        const schnellAktiv = () => schnellzeichnen && bearbeitbar() && ansicht === 'stromlauf';
        function katalogEinsetzen(art, bezug, punkt) {
            if (!bearbeitbar())
                return 'In dieser Übung können keine Bauteile ergänzt werden.';
            const eigen = eigeneGeraete().find(g => art === 'eigen:' + g.id);
            const neu = eigen ? werkstatt.eigenesGeraetEinsetzen(projekt, eigen, punkt)
                : werkstatt.istKatalog(art) ? werkstatt.einfuegen(projekt, art, bezug, punkt) : null;
            if (!neu)
                return !bezug ? 'Wähle die Relais- oder Zeitrelaisspule für diesen Kontakt.'
                    : 'Dieses Relais hat schon einen Kontakt mit diesen Klemmen.';
            setzen(neu, 'Bauteil einsetzen');
            const alt = schnellZuletzt.indexOf(art);
            if (alt >= 0)
                schnellZuletzt.splice(alt, 1);
            schnellZuletzt.unshift(art);
            schnellZuletzt.splice(6);
            perspektive('stromlauf');
            gruppeZeigen(neu.entwurf.teile.at(-1).id);
            hinweis = 'Bauteil eingesetzt. Klemmen antippen, um es zu verdrahten.';
            palettenTeil = null;
            return undefined;
        }
        const katalogSuchworte = {
            schuetz: 'Schütz Schuetz Relais Schaltschütz', relais: 'Hilfsrelais',
            zeitrelais: 'Zeitschalter Verzögerung', treppenautomat: 'Minuterie Treppenhausautomat Zeitschalter Treppenlicht',
            stromstoss: 'Impulsrelais', wechsler: 'Wechselschalter Schema 3 Wechsel',
            schalter: 'Ausschalter Einschalter Lichtschalter', fi: 'FI RCD Fehlerstromschutz Fehlerstromschalter',
            leitungsschutz: 'LS Sicherungsautomat', sicherung: 'Schmelzsicherung', motorschutz: 'Thermorelais',
            reihenklemme: 'Klemme Klemmen', lampe: 'Leuchte Licht', taster: 'Drucktaster Klingeltaster'
        };
        const suchNorm = (text) => text.toLocaleLowerCase('de-CH')
            .replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
            .replace(/\s+/g, ' ').trim();
        const suchTrifft = (text, frage) => {
            const n = suchNorm(text), f = suchNorm(frage);
            return f.length >= 3 ? n.includes(f) : n.split(/[\s/()-]+/).some(w => w.startsWith(f));
        };
        function freierPlatz() {
            const belegt = modell.teile.map(t => t.punkt);
            const punkte = Array.from({ length: 24 }, (_, i) => [90 + (i % 6) * 120, 90 + Math.floor(i / 6) * 100]);
            return punkte.find(([x, y]) => !belegt.some(([u, v]) => Math.abs(x - u) < 75 && Math.abs(y - v) < 75)) ?? [410, 245];
        }
        function katalogEintraege(eigene) {
            return [
                ...Object.entries(werkstatt.katalog).map(([id, art]) => ({
                    id, name: art.name, zeichen: art.zeichen, kuerzel: art.praefix, nr: art.nr, eigen: null,
                    suchtext: [art.name, art.zeichen, art.praefix, katalogSuchworte[id] ?? ''].join(' ')
                })),
                ...eigene.map((g) => ({
                    id: 'eigen:' + g.id, name: g.name, zeichen: g.basis, kuerzel: g.symbol, nr: g.klemmen.join(' '), eigen: g,
                    suchtext: [g.name, g.basis, g.symbol].join(' ')
                })),
            ];
        }
        function katalogVorschau(gewaehlt) {
            const art = gewaehlt.eigen ? undefined : werkstatt.istKatalog(gewaehlt.id) ? gewaehlt.id : undefined;
            const klemmen = gewaehlt.nr.split(' ').filter(Boolean);
            const probe = {
                id: 'vorschau', bmk: 'X', zeichen: gewaehlt.zeichen, punkt: [0, 0], klemmen,
                ...(art ? { katalog: art } : {}), ...(gewaehlt.eigen ? { eigen: gewaehlt.eigen } : {})
            };
            return `<section role="region" aria-label="${esc('Vorschau ' + gewaehlt.name)}">
        <h3>${esc(gewaehlt.name)}</h3>
        <svg class="ta-vorschau-zeichen" viewBox="-70 -42 140 84" aria-hidden="true" focusable="false">${zeichenSvg(probe, true)}</svg>
        <p>Kennbuchstabe <b>${esc(gewaehlt.kuerzel)}</b></p>
        <p>Klemmen <span>${klemmen.length ? klemmen.map(k => esc(k)).join(', ') : 'keine'}</span></p>
      </section>`;
        }
        function vorschauMalen(gewaehlt) {
            const kasten = ui('.ta-katalog-vorschau');
            kasten.hidden = !gewaehlt;
            const html = gewaehlt ? katalogVorschau(gewaehlt) : '';
            if (kasten.innerHTML !== html)
                kasten.innerHTML = html;
        }
        const schnellStandard = ['quelle', 'schalter', 'wechsler', 'taster', 'lampe', 'reihenklemme',
            'schuetz', 'leitungsschutz', 'fi', 'drehstromquelle', 'motorbrett'];
        function schnellwahlMalen() {
            const leiste = ui('.ta-schnellwahl');
            leiste.hidden = !schnellAktiv();
            if (leiste.hidden)
                return;
            const frage = ui('.ta-schnellsuche').value.trim();
            const teile = katalogEintraege(eigeneGeraete());
            const reihenfolge = [...new Set([...schnellZuletzt, ...schnellStandard])];
            const treffer = frage ? teile.filter(t => suchTrifft(t.suchtext, frage))
                : reihenfolge.flatMap(id => teile.filter(t => t.id === id));
            const liste = ui('.ta-schnelltreffer');
            const html = treffer.map(t => aktion('schnell-teil', '<b>' + esc(t.kuerzel) + '</b> ' + esc(t.name), esc(t.id), `aria-label="Schnell platzieren: ${esc(t.name)}" title="${esc(t.name)} – danach im Plan platzieren" aria-pressed="${palettenTeil === t.id}"`)).join('')
                || '<small>Keine passenden Bauteile.</small>';
            if (liste.innerHTML !== html)
                liste.innerHTML = html;
        }
        function platzierungWaehlen(id) {
            if (!bearbeitbar() || ansicht !== 'stromlauf')
                return;
            if (!werkstatt.istKatalog(id) && !eigeneGeraete().some(g => 'eigen:' + g.id === id))
                return;
            palettenTeil = palettenTeil === id ? null : id;
            modus = 'verdrahten';
            planBedienen = stromzange = false;
            gruppenmodus = panoramamodus = false;
            gruppe.clear();
            zeichenwerkzeug = linienStart = null;
            platzieren = knotenEin = knickEinfuegen = false;
            ersterPin = zweiterPin = offen = zielPin = null;
            ecken = [];
            messspitze = null;
        }
        function paletteMalen() {
            const palette = ui('.ta-katalog');
            const sichtbar = paletteOffen && bearbeitbar() && ansicht === 'stromlauf';
            const arbeit = ui('.ta-arbeit');
            arbeit.classList.toggle('ta-mit-katalog', sichtbar);
            palette.hidden = !sichtbar;
            if (!sichtbar)
                return;
            const frage = wurzel.querySelector('.ta-katalog-suche').value.trim();
            const teile = katalogEintraege(eigeneGeraete());
            const treffer = teile.filter(t => !frage || suchTrifft(t.suchtext, frage));
            const liste = ui('.ta-katalog-liste');
            const inhalt = treffer.map(t => aktion('palette-teil', '<b>' + esc(t.kuerzel) + '</b><span>' + esc(t.name) + '</span>', esc(t.id), `draggable="true" aria-label="${esc(t.name)}" aria-pressed="${palettenTeil === t.id}"`)).join('')
                || '<p>Keine passenden Bauteile.</p>';
            if (liste.innerHTML !== inhalt)
                liste.innerHTML = inhalt;
            vorschauMalen(treffer.find(t => t.id === palettenVorschau));
        }
        function palettenTeilEinsetzen(id) {
            if (!bearbeitbar())
                return;
            platzierePalettenTeil(id, freierPlatz());
            aktualisieren();
            if (!wurzel.querySelector('dialog[open]'))
                ui('.ta-katalog-suche').focus({ preventScroll: true });
        }
        function fokusTeil(teilId) {
            wurzel.querySelector(`.ta-plan [data-teil="${teilId}"]`)?.focus({ preventScroll: true });
        }
        function teilVerschieben(teilId, [dx, dy]) {
            const e = projekt.entwurf;
            const t = e?.teile.find(k => k.id === teilId);
            if (!e || !t)
                return;
            teilAuswahl = teilId;
            const neu = [Math.max(50, Math.min(770, t.punkt[0] + dx)), Math.max(65, Math.min(420, t.punkt[1] + dy))];
            if (neu[0] === t.punkt[0] && neu[1] === t.punkt[1]) {
                lauftext(`${t.bmk} steht am Rand des Plans.`);
                return;
            }
            schreiben({ ...e, teile: e.teile.map(k => k.id === teilId ? { ...k, punkt: neu } : k) }, 'Bauteil verschieben');
            aktualisieren();
            const richtung = dx > 0 ? 'nach rechts' : dx < 0 ? 'nach links' : dy > 0 ? 'nach unten' : 'nach oben';
            lauftext(`${t.bmk} ${richtung} verschoben.`);
            fokusTeil(teilId);
        }
        function teilDrehen(teilId) {
            const e = projekt.entwurf;
            const t = e?.teile.find(k => k.id === teilId);
            if (!e || !t)
                return;
            teilAuswahl = teilId;
            schreiben({ ...e, teile: e.teile.map(k => k.id === teilId ? { ...k, drehung: ((k.drehung ?? 0) + 90) % 360 } : k) });
            aktualisieren();
            lauftext(`${t.bmk} um 90° gedreht.`);
            fokusTeil(teilId);
        }
        function fuehrungenFuer(id) {
            const punkte = (t) => [t.punkt, ...t.klemmen.map(nr => modell.pinKoordinaten(t.id + ':' + nr))];
            const eigene = modell.teile.filter(t => t.id === id).flatMap(punkte);
            const andere = modell.teile.filter(t => t.id !== id).flatMap(punkte);
            const x = new Set(), y = new Set();
            for (const [ex, ey] of eigene)
                for (const [ax, ay] of andere) {
                    if (Math.abs(ex - ax) <= 4)
                        x.add(ax);
                    if (Math.abs(ey - ay) <= 4)
                        y.add(ay);
                }
            return { x: [...x], y: [...y] };
        }
        function platzierePalettenTeil(art, punkt) {
            if (werkstatt.istKatalog(art) && 'kontakt' in werkstatt.katalog[art]) {
                katalogDialog(art, punkt);
                return false;
            }
            const fehler = katalogEinsetzen(art, null, punkt);
            if (fehler)
                hinweis = fehler;
            return !fehler;
        }
        function katalogDialog(vorwahl, planPunkt) {
            if (!bearbeitbar())
                return;
            const relayIds = modell.teile.filter(t => t.zeichen.startsWith('spule')).map(t => t.bmk);
            const eigene = eigeneGeraete();
            const auswahl = Object.entries(werkstatt.katalog).map(([id, art]) => `<option value="${id}">${esc(art.name)}</option>`).join('')
                + (eigene.length ? `<optgroup label="Eigene Geräte">${eigene.map(g => `<option value="eigen:${g.id}">${esc(g.name)}</option>`).join('')}</optgroup>` : '');
            const optionen = relayIds.map(id => `<option value="${id}">${id} · ${esc(modell.geraete[id] ?? id)}</option>`).join('');
            const form = dialog('Bauteil hinzufügen', `<label>Bauteil <select name="art" aria-label="Bauteil">${auswahl}</select></label>
        <div class="ta-katalog-vorschau" role="status"></div>
        <label data-relay hidden>Kontakt gehört zu <select name="relais" aria-label="Kontakt gehört zu">
          <option value="">Relais wählen</option>${optionen}</select></label>`, 'Einsetzen', daten => {
                const art = daten.get('art');
                const eigen = eigene.find(g => art === 'eigen:' + g.id);
                if (!eigen && !werkstatt.istKatalog(art))
                    return 'Wähle ein Bauteil aus.';
                const dazu = String(daten.get('relais') ?? '') || null;
                return katalogEinsetzen(String(art), dazu, planPunkt ?? freierPlatz());
            });
            const art = form.querySelector('[name="art"]');
            if (vorwahl)
                art.value = vorwahl;
            const relais = form.querySelector('[data-relay]');
            const vorschau = form.querySelector('.ta-katalog-vorschau');
            const teile = katalogEintraege(eigene);
            const kontakt = () => {
                const wert = art.value;
                relais.hidden = !werkstatt.istKatalog(wert) || !('kontakt' in werkstatt.katalog[wert]);
                const aktuell = teile.find(t => t.id === wert);
                vorschau.innerHTML = aktuell ? katalogVorschau(aktuell) : '';
            };
            art.addEventListener('change', kontakt);
            kontakt();
        }
        const einstellungen = {
            In: { name: 'Auslöseschwelle in Ampere', min: 0.01, max: 1000, schritt: 'any',
                hinweis: 'Ab diesem Strom spricht die Schutzeinrichtung an: die Sicherung sofort, der Motorschutz nach der Verzögerung.' },
            Idn: { name: 'Fehlerstromschwelle in Ampere', min: 0.001, max: 1, schritt: 'any',
                hinweis: 'Ab diesem Fehlerstrom schaltet der FI/RCD ab.' },
            U: { name: 'Spannung in Volt', min: 1, max: 1000, schritt: 'any',
                hinweis: 'Spannung, mit der die Quelle das Netz speist.' },
            Un: { name: 'Nennspannung in Volt', min: 1, max: 1000, schritt: 'any',
                hinweis: 'Eine Spule zieht erst an, wenn mehr als ein Viertel dieser Spannung anliegt. Bei Lampen und Motoren ist sie die Nennspannung für P.' },
            ue: { name: 'Übersetzung Primärspannung / Sekundärspannung', min: 0.001, max: 1000, schritt: 'any',
                hinweis: 'Primärspannung geteilt durch Sekundärspannung.' },
            T: { name: 'Schaltschwelle in °C', min: 0, max: 100, schritt: 'any',
                hinweis: 'Der Temperaturkontakt schliesst, sobald die Temperatur diesen Wert erreicht.' },
            R: { name: 'Modellwiderstand in Ohm', min: 0.1, max: 10000000, schritt: 'any',
                hinweis: 'Mit diesem Widerstand rechnet die Simulation. Eine Leistung P hat Vorrang.' },
            dauer: { name: 'Verzögerung in Sekunden', min: 1, max: 3600, schritt: '1',
                hinweis: 'Zeit des Zeitrelais, Nachlauf des Treppenautomaten oder Auslösezeit des Motorschutzes.' },
            P: { name: 'Leistung in Watt', min: 0.1, max: 100000, schritt: 'any', optional: true,
                hinweis: 'Die Simulation rechnet R = Un² / P. Ohne Eingabe bleibt der Standardwert.' }
        };
        const einheiten = { In: 'A', Idn: 'A', U: 'V', Un: 'V', ue: '', T: '°C', R: 'Ω', dauer: 's', P: 'W' };
        const teilWerte = (t) => {
            const art = werkstatt.benutzbar(t);
            const katalog = art ? werkstatt.katalog[art] : undefined;
            return { ...katalog?.werte, ...t.werte };
        };
        const werteAnzeige = (werte) => Object.entries(werte)
            .filter(([key]) => Object.hasOwn(einheiten, key))
            .map(([key, v]) => key + ' ' + String(v).replace('.', ',') + (einheiten[key] ? ' ' + einheiten[key] : ''))
            .join(' · ');
        function austauschDialog() {
            const e = projekt.entwurf;
            const t = teilGewahlt();
            if (!bearbeitbar() || !e || !t)
                return;
            const ersatz = werkstatt.austauschErsatz(t);
            if (!ersatz.length) {
                lauftext('Für dieses Bauteil gibt es kein verträgliches Ersatzgerät.');
                return;
            }
            const wahlAus = (daten) => Object.fromEntries(t.klemmen
                .filter(nr => daten.has('wahl-' + nr)).map(nr => [nr, String(daten.get('wahl-' + nr))]));
            const optionen = ersatz.map(id => `<option value="${id}">${esc(werkstatt.katalog[id].name)}</option>`).join('');
            const form = dialog('Gerät austauschen', `<label>Ersatzgerät <select name="ziel">${optionen}</select></label>
        <div class="ta-austausch" data-austausch-vorschau></div>`, 'Austauschen', daten => {
                const ziel = String(daten.get('ziel') ?? '');
                const wahl = wahlAus(daten);
                const plan = werkstatt.austauschPlan(projekt, t.id, ziel, wahl);
                if (plan.fehler)
                    return plan.fehler;
                const neu = werkstatt.austauschen(projekt, t.id, ziel, wahl);
                if (!neu)
                    return 'Das Austauschen ist nicht möglich.';
                setzen(neu.projekt);
                teilAuswahl = neu.id;
                ersterPin = zweiterPin = offen = markiert = null;
                return undefined;
            });
            const vorschau = form.querySelector('[data-austausch-vorschau]');
            const zeichne = (wahl) => {
                const ziel = String(new FormData(form).get('ziel') ?? ersatz[0]);
                const plan = werkstatt.austauschPlan(projekt, t.id, ziel, wahl);
                const fokus = document.activeElement?.getAttribute('name') ?? null;
                const zeilen = plan.zeilen.map(z => {
                    const adern = z.adern.map(a => 'Ader ' + a.id.slice(1) + (a.farbe ? ' · ' + a.farbe : '')).join(', ');
                    const neuKlemme = z.uebernommen ? esc(z.neu ?? '')
                        : `<select name="wahl-${esc(z.alt)}" aria-label="Neue Klemme für alte Klemme ${esc(z.alt)}">
                ${z.adern.some(a => a.nach === null) ? '' : `<option value=""${z.neu === null ? ' selected' : ''}>nicht anschliessen</option>`}
                ${z.frei.map(k => `<option value="${esc(k)}"${k === z.neu ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>`;
                    return `<tr><th scope="row">${esc(z.alt)}</th><td>${esc(adern)}</td><td>${neuKlemme}</td>
            <td>${z.uebernommen ? 'übernommen' : 'neu zuordnen'}</td></tr>`;
                }).join('');
                vorschau.innerHTML = `<p class="ta-austausch-summe">Wird übernommen: ${plan.uebernommen} Adern · Neu zuordnen: ${plan.neuZuordnen}</p>
          ${plan.zeilen.length ? `<table><caption>Klemmen des Bauteils ${esc(t.bmk)}</caption>
          <thead><tr><th scope="col">Alte Klemme</th><th scope="col">Angeschlossen</th><th scope="col">Neue Klemme</th><th scope="col">Stand</th></tr></thead>
          <tbody>${zeilen}</tbody></table>` : '<p>An diesem Bauteil hängt keine Ader.</p>'}
          ${plan.fehler ? `<p class="ta-austausch-fehler">${esc(plan.fehler)}</p>` : ''}`;
                if (fokus)
                    vorschau.querySelector(`[name="${fokus}"]`)?.focus();
            };
            form.addEventListener('change', ev => {
                const feld = ev.target;
                zeichne(feld.name === 'ziel' ? {} : wahlAus(new FormData(form)));
            });
            zeichne({});
        }
        function teilDialog() {
            const e = projekt.entwurf;
            const t = teilGewahlt();
            if (!bearbeitbar() || !e || !t)
                return;
            const art = werkstatt.benutzbar(t);
            const werte = teilWerte(t);
            const schluessel = Object.keys(werte).filter(key => Object.hasOwn(einstellungen, key));
            if ((art === 'lampe' || art === 'motor') && !schluessel.includes('P'))
                schluessel.push('P');
            dialog(t.id + ' bearbeiten', `<label>Beschriftung <input name="name" required maxlength="45" value="${esc(e.namen[t.bmk] ?? t.bmk)}"></label>
        ${schluessel.map(key => {
                const f = einstellungen[key];
                const wert = werte[key];
                return `<label>${f.name} <input${f.optional ? '' : ' required'} type="number" name="${key}" min="${f.min}" max="${f.max}" step="${f.schritt}" value="${wert ?? ''}" aria-describedby="hinweis-${key}"></label>
        <small id="hinweis-${key}" class="ta-hinweis">${f.hinweis}</small>`;
            }).join('')}`, 'Bauteil speichern', daten => {
                const name = String(daten.get('name') ?? '').trim();
                if (!name)
                    return 'Gib eine Beschriftung ein.';
                const naechste = { ...werte };
                for (const key of schluessel) {
                    const roh = String(daten.get(key) ?? '').trim();
                    if (roh === '' && einstellungen[key].optional) {
                        delete naechste[key];
                        continue;
                    }
                    const zahl = Number(roh);
                    if (!Number.isFinite(zahl))
                        return 'Gib für ' + einstellungen[key].name + ' eine Zahl ein.';
                    naechste[key] = zahl;
                }
                schreiben({ ...e, namen: { ...e.namen, [t.bmk]: name },
                    teile: e.teile.map(k => k.id === t.id ? { ...k, werte: naechste } : k) });
                return undefined;
            });
        }
        function bauteiltauschDialog() {
            const t = teilGewahlt();
            if (!t || !bearbeitbar())
                return;
            const tausch = werkstatt.bauteiltausch(projekt, t.id);
            if (!tausch?.ziele.length) {
                lauftext('Für dieses Gerät gibt es keinen Ersatz mit passenden Anschlüssen.');
                return;
            }
            const ziele = tausch.ziele.map(id => `<option value="${id}">${esc(werkstatt.katalog[id].name)}</option>`).join('');
            const form = dialog('Bauteil ersetzen', `
        <p>Aktuell · <strong>${esc(t.bmk + ' · ' + (modell.geraete[t.bmk] ?? t.id))}</strong></p>
        <label>Ersatzbauteil <select name="ersatz" required>${ziele}</select></label>
        <div class="ta-katalog-vorschau"></div>
        <div class="ta-klemmenzuordnung"></div>`, 'Bauteil und Adern übernehmen', daten => {
                const art = daten.get('ersatz');
                if (!werkstatt.istKatalog(art))
                    return 'Wähle ein Ersatzbauteil.';
                const zuordnung = new Map(tausch.anschluesse.map((nr, i) => [nr, String(daten.get('klemme-' + i) ?? '')]));
                if (new Set(zuordnung.values()).size !== zuordnung.size)
                    return 'Ordne jedem Anschluss eine eigene Klemme zu.';
                const neu = werkstatt.bauteilErsetzen(projekt, t.id, art, zuordnung);
                if (!neu)
                    return 'Die Klemmenzuordnung passt nicht zum Projekt oder zu seinen gespeicherten Prüfungen.';
                const timer = tastTimer.get(t.id);
                if (timer !== undefined)
                    window.clearTimeout(timer);
                tastTimer.delete(t.id);
                if (gehalten?.id === t.id)
                    gehalten = null;
                delete stellungen[t.id];
                if (t.zeichen.startsWith('spule'))
                    delete uhren[t.bmk];
                delete schutz[t.id];
                setzen(neu, 'Bauteil ersetzen');
                ersterPin = zweiterPin = zielPin = vergleichPin = null;
                ecken = [];
                gruppeZeigen(t.id);
                hinweis = t.bmk + ' ersetzt. ' + zuordnung.size + ' Klemmen zugeordnet.';
                return undefined;
            });
            const ersatzwahl = form.querySelector('[name="ersatz"]');
            const bild = form.querySelector('.ta-katalog-vorschau');
            const klemmen = form.querySelector('.ta-klemmenzuordnung');
            const eintraege = katalogEintraege([]);
            const vorschau = () => {
                const ersatz = eintraege.find(k => k.id === ersatzwahl.value);
                if (!ersatz)
                    return;
                bild.innerHTML = katalogVorschau(ersatz);
                klemmen.innerHTML = tausch.anschluesse.map((nr, i) => `<label>${esc(modell.pinNamen(t.id + ':' + nr))}
          <select name="klemme-${i}" required>
            <option value="">Neue Klemme wählen</option>${ersatz.nr.split(' ').map(k => `<option value="${esc(k)}"${k === nr ? ' selected' : ''}>${esc(k)}</option>`).join('')}
          </select></label>`).join('');
            };
            ersatzwahl.addEventListener('change', vorschau);
            vorschau();
        }
        let zeichenwerkzeug = null;
        let linienStart = null;
        let knickEinfuegen = false;
        let ausrichtung = {};
        let zieh = null;
        let scrollGeste = null;
        function waehleWerkzeug(art) {
            zeichenwerkzeug = zeichenwerkzeug === art ? null : art;
            linienStart = null;
            platzieren = knotenEin = knickEinfuegen = false;
        }
        function zeichneMarke(punkt) {
            const e = projekt.entwurf;
            const art = zeichenwerkzeug;
            if (!e || !art || !bearbeitbar())
                return;
            if (!linienStart) {
                linienStart = punkt;
                return;
            }
            const von = linienStart;
            if (art === 'kalibrierung') {
                if (von[0] === punkt[0] && von[1] === punkt[1])
                    return;
                linienStart = null;
                massstabDialog(von, punkt);
                return;
            }
            const nach = art === 'mass' || art === 'messstrecke' || art === 'raum' ? punkt : Math.abs(von[0] - punkt[0]) >= Math.abs(von[1] - punkt[1])
                ? [punkt[0], von[1]] : [von[0], punkt[1]];
            if (von[0] === nach[0] && von[1] === nach[1])
                return;
            if (art === 'raum' && (von[0] === punkt[0] || von[1] === punkt[1]))
                return;
            const plan = e.plan ?? { marken: [] };
            const id = 'z' + (Math.max(0, ...plan.marken.map(m => Number(m.id.slice(1)))) + 1);
            const speichern = (typ, text) => schreiben({ ...e, plan: { ...plan,
                    marken: plan.marken.concat({ id, art: typ, von, nach, ...(text ? { text } : {}) }) } });
            linienStart = null;
            if (art === 'messstrecke') {
                schreiben({ ...e, plan: { ...plan, marken: plan.marken.concat({ id, art: 'mass', von, nach, automatisch: true }) } });
                return;
            }
            if (art === 'mass') {
                dialog('Masslinie beschriften', '<label>Mass mit Einheit <input name="mass" maxlength="40" placeholder="3,25 m" required></label>', 'Mass übernehmen', daten => {
                    const text = String(daten.get('mass') ?? '').trim();
                    if (!text)
                        return 'Gib das gemessene Mass mit Einheit ein.';
                    speichern('mass', text);
                    return undefined;
                });
                return;
            }
            if (art === 'raum') {
                dialog('Raum benennen', '<label>Name des Raums <input name="raum" maxlength="40" required placeholder="z. B. Büro"></label>', 'Raum übernehmen', daten => {
                    const text = String(daten.get('raum') ?? '').trim();
                    if (!text)
                        return 'Gib dem Raum einen Namen.';
                    speichern('raum', text);
                    return undefined;
                });
                return;
            }
            speichern(art);
        }
        function planMarken(geraeteansicht) {
            const marken = projekt.entwurf?.plan?.marken ?? [];
            return marken.filter(m => geraeteansicht === (m.art === 'schiene' || m.art === 'kanal')).map(m => {
                const [x, y] = m.von;
                const [u, v] = m.nach;
                const d = `M${x} ${y}L${u} ${v}`;
                if (m.art === 'raum') {
                    const [links, oben] = [Math.min(x, u), Math.min(y, v)];
                    const flaeche = werkstatt.raumFlaeche(projekt, m);
                    return `<rect class="ta-raumfeld" x="${links}" y="${oben}" width="${Math.abs(u - x)}" height="${Math.abs(v - y)}"/>
            <text class="ta-raumname" x="${links + 8}" y="${oben + 18}">${esc(m.text ?? '')}</text>
            ${flaeche === null ? '' : `<text class="ta-raumflaeche" x="${links + 8}" y="${oben + 34}">${laengenFormat.format(flaeche)} m²</text>`}`;
                }
                if (m.art === 'tuer') {
                    const dx = u - x, dy = v - y, r = Math.hypot(dx, dy);
                    return `<path class="ta-tueroeffnung" d="${d}"/><path class="ta-tuer" d="M${x} ${y}L${x - dy} ${y + dx} A${r} ${r} 0 0 0 ${u} ${v}"/>`;
                }
                if (m.art === 'mass') {
                    const faktor = werkstatt.meterProEinheit(projekt);
                    const text = m.automatisch ? meter(faktor === null ? null : faktor * Math.hypot(u - x, v - y)) : m.text ?? '';
                    return `<path class="ta-masslinie" d="${d} M${x - 4} ${y + 5}l8 -10 M${u - 4} ${v + 5}l8 -10"/>
            <text class="ta-masszahl" x="${(x + u) / 2}" y="${(y + v) / 2 - 7}" text-anchor="middle">${esc(text)}</text>`;
                }
                const klasse = { wand: 'ta-wand', schiene: 'ta-tragschiene', kanal: 'ta-kabelkanal' }[m.art];
                return `<path class="${klasse}" d="${d}"/>`;
            }).join('');
        }
        function wandSegmente() {
            const plan = projekt.entwurf?.plan;
            const marken = plan?.marken ?? [];
            const rahmen = [[[35, 30], [785, 30]], [[785, 30], [785, 442]], [[785, 442], [35, 442]], [[35, 442], [35, 30]]];
            const raumkanten = marken.filter(m => m.art === 'raum').flatMap((m) => {
                const [x1, y1] = m.von, [x2, y2] = m.nach;
                return [[[x1, y1], [x2, y1]], [[x2, y1], [x2, y2]], [[x2, y2], [x1, y2]], [[x1, y2], [x1, y1]]];
            });
            const striche = marken.filter(m => m.art === 'wand').map((m) => [m.von, m.nach]);
            const standard = !striche.length && !plan?.hintergrund
                ? modell.raeume.slice(1).flatMap((_raum, i) => {
                    const x = 35 + (i + 1) * 750 / modell.raeume.length;
                    return [[[x, 31], [x, 167]], [[x, 252], [x, 442]]];
                }) : [];
            return [...rahmen, ...raumkanten, ...striche, ...standard];
        }
        function leitungspunktSetzen(punkt) {
            if (!zeichenWeg)
                return;
            const letzter = zeichenWeg.at(-1);
            if (letzter && Math.hypot(letzter[0] - punkt[0], letzter[1] - punkt[1]) < 3)
                return;
            zeichenWeg = [...zeichenWeg, punkt];
        }
        function leitungswegFertig() {
            if (!zeichenWeg)
                return;
            const punkte = zeichenWeg;
            zeichenWeg = null;
            if (punkte.length < 2) {
                hinweis = 'Ein Leitungsweg braucht mindestens zwei Punkte. Gezeichnet wurde nichts.';
                return;
            }
            const vorhanden = projekt.leitungswege ?? [];
            const id = 'l' + (Math.max(0, ...vorhanden.map(w => Number(w.id.slice(1)))) + 1);
            setzen({ ...projekt, leitungswege: [...vorhanden, { id, punkte }] }, 'Leitungsweg gezeichnet');
            hinweis = 'Leitungsweg ' + id + ' gezeichnet. Klicke eine Strecke an, um die Kabel darauf zu sehen.';
        }
        function fehlerfallDialog() {
            const ziele = modell.fehlerZiele(projekt, ergebnis);
            if (!ziele.length) {
                hinweis = 'Im Plan hat kein Verbraucher ein passendes Schutzgerät davor.';
                return;
            }
            dialog('Fehlerfall wählen', `<label>Fehlerfall <select name="fehler">${ziele.map((z, i) => `<option value="${i}">${esc(z.name)}</option>`).join('')}</select></label>
        <p><small>Der Fehler wirkt nur in der Simulation. Die Verdrahtung bleibt unverändert.</small></p>`, 'Fehler setzen', daten => {
                const fall = ziele[Number(daten.get('fehler'))];
                if (!fall)
                    return 'Wähle einen Fehlerfall.';
                fehlerSetzen(fall);
                return undefined;
            });
        }
        function fehlerSetzen(fall) {
            fehlerfall = fall;
            fehlerAdern = modell.fehlerStromkreis(projekt, ergebnis, fall);
            if (fall.art !== 'ueberlast')
                schutz = { ...schutz, [fall.schutz]: { art: fall.art === 'koerper' ? 'Fehlerstrom' : 'Überstrom' } };
            hinweis = fall.name + ' gesetzt.' + (fall.art === 'ueberlast' ? ' Der Motorschutz löst nach seiner Verzögerung aus, solange der Motor läuft.' : '');
            neuRechnen();
            aktualisieren();
        }
        function fehlerfallText() {
            return fehlerfall ? 'Fehlerfall: ' + fehlerfall.name + '.' : '';
        }
        function streckenInspektor(w) {
            const index = streckeWahl?.index ?? 0;
            const name = w.name?.trim() || w.id;
            const auf = projekt.kabel.map((k, i) => ({ k, i, bezeichnung: kabelName(k, i) })).filter(({ k }) => k.leitungsweg === w.id);
            const frei = projekt.kabel.map((k, i) => ({ k, i, bezeichnung: kabelName(k, i) })).filter(({ k }) => k.leitungsweg !== w.id);
            const liste = auf.map(({ k, i, bezeichnung }) => {
                const adern = kabelAdern(k);
                const farben = adern.map(a => a.farbe ?? 'ohne Farbe').join(', ');
                return `<li><b>${esc(bezeichnung)}</b> · ${esc(k.von)} → ${esc(k.nach)} · ${adern.length} ${adern.length === 1 ? 'Ader' : 'Adern'}${adern.length ? ' · Farben: ' + esc(farben) : ''}
          ${bearbeitbar() ? aktion('kabel-weg', 'Von diesem Weg nehmen', i + ':' + w.id) : ''}</li>`;
            }).join('');
            return `<h2>Leitungsweg ${esc(name)}</h2>
        <p>Strecke ${index + 1} von ${w.punkte.length - 1}.</p>
        ${liste ? `<ul class="ta-kabelliste" aria-label="Kabel auf dem Leitungsweg">${liste}</ul>` : '<p>Auf diesem Leitungsweg liegt noch kein Kabel.</p>'}
        ${bearbeitbar() && frei.length ? `<h3>Kabel auf diesen Weg legen</h3><div class="ta-bauteile">${frei.map(({ i, bezeichnung }) => aktion('kabel-weg', esc(bezeichnung) + ' auf diesen Weg legen', i + ':' + w.id)).join('')}</div>` : ''}
        <div class="ta-bauteile">${bearbeitbar() ? aktion('weg-loeschen', 'Leitungsweg entfernen', w.id) : ''}
        ${aktion('weg-schliessen', 'Auswahl aufheben')}</div>`;
        }
        const meter = (wert) => wert === null ? 'Massstab fehlt' : laengenFormat.format(wert) + ' m';
        function massstabDialog(von, nach) {
            const e = projekt.entwurf;
            if (!e || !bearbeitbar())
                return;
            dialog('Grundriss kalibrieren', `<label>Tatsächliche Länge in Metern
        <input name="meter" type="number" min="0.001" max="100000" step="any" required></label>`, 'Massstab speichern', daten => {
                schreiben({ ...e, plan: { ...e.plan, marken: e.plan?.marken ?? [],
                        kalibrierung: { von, nach, meter: Number(daten.get('meter')) } } });
                zeichenwerkzeug = null;
                hinweis = 'Der Massstab ist gespeichert. Leitungslängen folgen dem eingezeichneten Kabelweg.';
            });
        }
        function materialDialog() {
            const liste = werkstatt.materialliste(projekt);
            const gesamt = werkstatt.meterProEinheit(projekt) === null ? null
                : liste.kabel.reduce((summe, k) => summe + (k.meter ?? 0), 0);
            const zeilen = liste.kabel.map(k => [k.bezeichnung + ' · ' + k.von + ' → ' + k.nach + (k.typ ? ' · ' + k.typ : ''), meter(k.meter)]);
            const dateiname = (modell.titel.replace(/[^a-z0-9äöüéà -]/gi, '-').trim() || 'elektro-uebung') + '-Materialliste.csv';
            dialog('Materialliste', `<h3>Bauteile</h3>
        ${liste.geraete.length ? `<ul>${liste.geraete.map(([name, anzahl]) => `<li>${anzahl} × ${esc(name)}</li>`).join('')}</ul>`
                : '<p>Keine Bauteile eingesetzt.</p>'}
        <h3>Kabelwege</h3>${zeilen.length ? `<ul>${zeilen.map(([weg, laenge]) => `<li>${esc(weg)} · ${laenge}</li>`).join('')}</ul>`
                : '<p>Keine Kabelwege eingezeichnet.</p>'}
        ${liste.kabeltypen.length ? `<h3>Länge pro Kabeltyp</h3>
          <ul>${liste.kabeltypen.map(([typ, n]) => `<li>${esc(typ)} · ${meter(n)}</li>`).join('')}</ul>` : ''}
        <p>Gesamtlänge der Kabelwege · ${meter(gesamt)}</p>
        <small>Die Länge folgt den gezeichneten Wegpunkten. Reserve und vertikale Strecken separat berücksichtigen.</small>`, 'CSV speichern', () => {
                const csv = (v) => {
                    const text = String(v);
                    return '"' + (/^[\s]*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"';
                };
                const zeilen = [
                    ['Position', 'Bezeichnung', 'Menge', 'Einheit', 'Kabeltyp'],
                    ...liste.geraete.map(([name, n]) => ['Bauteil', name, n, 'Stück', '']),
                    ...liste.kabel.map(k => ['Kabelweg', k.von + ' → ' + k.nach, k.meter === null ? '' : laengenFormat.format(k.meter), 'm', k.typ]),
                    ...liste.kabeltypen.map(([typ, n]) => ['Teilsumme', 'Kabelwege', n === null ? '' : laengenFormat.format(n), 'm', typ]),
                    ['Summe', 'Kabelwege', gesamt === null ? '' : laengenFormat.format(gesamt), 'm', '']
                ];
                const blob = new Blob(['\uFEFF' + zeilen.map(z => z.map(csv).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
                void dateien.speichern(blob, dateiname).catch(() => lauftext('Die Materialliste konnte nicht gespeichert werden.'));
            });
        }
        function listenDialog() {
            const haken = (name, text) => `<label class="ta-check"><input type="checkbox" name="${name}" checked> ${text}</label>`;
            const basis = titel(projekt).replace(/[^a-z0-9äöüéà -]/gi, '-').trim() || 'elektro-uebung';
            dialog('Listen exportieren', `<fieldset><legend>Welche Listen</legend>
        ${haken('stueckliste', 'Stückliste')}${haken('klemmen', 'Klemmenliste')}${haken('adern', 'Aderliste')}
        </fieldset>
        <p>Jede Liste wird als eigene CSV-Datei gespeichert: Semikolon als Trennzeichen, UTF-8 mit BOM.</p>`, 'CSV speichern', daten => {
                const gewaehlt = ['stueckliste', 'klemmen', 'adern'].filter(art => daten.get(art) === 'on');
                if (!gewaehlt.length)
                    return 'Wähle mindestens eine Liste.';
                void (async () => {
                    for (const art of gewaehlt) {
                        const blob = new Blob([werkstatt.listeCsv(projekt, art)], { type: 'text/csv;charset=utf-8' });
                        await dateien.speichern(blob, basis + '-' + werkstatt.listenNamen[art] + '.csv');
                    }
                })().catch(() => lauftext('Die Listen konnten nicht gespeichert werden.'));
                return undefined;
            });
        }
        function pdfDialog() {
            if (!bearbeitbar())
                return;
            dialog('PDF-Grundriss laden', `
        <label>PDF-Datei <input name="pdf" type="file" accept=".pdf,application/pdf" required></label>
        <label>Seite <input name="seite" type="number" min="1" step="1" value="1" required></label>
      `, 'Grundriss übernehmen', daten => {
                const datei = daten.get('pdf');
                if (!(datei instanceof File) || !datei.size)
                    return 'Wähle eine PDF-Datei aus.';
                if (datei.size > 40 * 1024 * 1024)
                    return 'Die PDF-Datei darf höchstens 40 MB gross sein.';
                const projektId = projekt.id;
                const seite = Number(daten.get('seite'));
                lauftext('Die gewählte PDF-Seite wird geladen.');
                void (async () => {
                    const pdf = await dateien.pdfOeffnen(await datei.arrayBuffer());
                    try {
                        if (seite > pdf.seiten)
                            throw new Error('Die PDF-Datei hat ' + pdf.seiten + ' Seiten.');
                        const g = await pdf.geometrie(seite);
                        const bild = await pdf.alsBild(seite, Math.max(1, Math.round(1200 * Math.min(1, g.bw / g.bh))));
                        if (bild.size > 1124000)
                            throw new Error('Diese PDF-Seite ist für den Hintergrund zu gross.');
                        const url = await datenURL(bild);
                        if (!wurzel.isConnected || projekt.id !== projektId || !projekt.entwurf || !bearbeitbar())
                            return;
                        schreiben({ ...projekt.entwurf, plan: { marken: projekt.entwurf.plan?.marken ?? [], hintergrund: url } });
                        hinweis = 'PDF-Seite ' + seite + ' als Hintergrund übernommen.';
                        aktualisieren();
                    }
                    finally {
                        pdf.schliessen();
                    }
                })().catch(e => {
                    if (wurzel.isConnected && projekt.id === projektId)
                        lauftext(e instanceof Error ? e.message : 'Die PDF-Seite konnte nicht geladen werden.');
                });
                return undefined;
            });
        }
        let blattWahl = { aufgabe: true, material: true, messung: true, kopf: true };
        async function druckPDF(variante = 'plan', einBlatt = false, wahl = blattWahl) {
            const name = modell.titel;
            const auftrag = projekt.entwurf?.auftrag;
            const aktuell = projekt, aktuellesModell = modell;
            const quelle = variante === 'aufgabe' ? werkstatt.lernkopie(projekt.id, projekt)
                : variante === 'loesung' && auftrag?.muster ? { ...projekt, adern: auftrag.muster } : projekt;
            if (!quelle || (variante !== 'plan' && !auftrag?.muster))
                throw new Error('Speichere zuerst die Lernaufgabe.');
            const vorher = ansicht;
            let schema, grundriss;
            let adern, klemmen;
            let materialZeilen = [], messZeilen = [];
            try {
                projekt = quelle;
                modell = werkstatt.fuerProjekt(quelle);
                ansicht = 'stromlauf';
                schema = stromBild('ta-raster', true);
                ansicht = 'installation';
                grundriss = grundrissBild();
                adern = projekt.adern.map(a => [a.id.slice(1), modell.pinNamen(a.von), a.nach ? modell.pinNamen(a.nach) : 'Offen', leiterVon(a) ?? '—']);
                klemmen = [...modell.pinTeile].map(([p, t]) => [modell.pinNamen(p), t.bmk, modell.geraete[t.bmk] ?? t.bmk]);
                if (einBlatt) {
                    materialZeilen = werkstatt.materialliste(quelle).geraete.map(([bezeichnung, menge, kennzeichen]) => [String(menge), bezeichnung, kennzeichen]);
                    if (wahl.messung) {
                        const erg = modell.takt(projekt, temperatur, {}, {}, {}).ergebnis;
                        messZeilen = (auftrag?.fehlersuche?.schritte ?? []).map(s => {
                            let soll = '';
                            if (variante === 'loesung') {
                                if (s.art === 'durchgang')
                                    soll = modell.durchgang(projekt, erg, s.von, s.nach) ? 'Durchgang' : 'kein Durchgang';
                                else {
                                    const spannung = modell.spannung(projekt, erg, s.von, s.nach);
                                    soll = spannung === null ? 'nicht bestimmbar' : Stromfluss.zeige(spannung, 'V');
                                }
                            }
                            return [s.von + ' – ' + s.nach, s.hinweis, soll];
                        });
                    }
                }
            }
            finally {
                projekt = aktuell;
                modell = aktuellesModell;
                ansicht = vorher;
            }
            const breite = 1122, hoehe = 794;
            const dateiname = name.replace(/[^a-z0-9äöüéà -]/gi, '-').trim() || 'elektro-uebung';
            const seite = (titel, nummer) => {
                const canvas = document.createElement('canvas');
                canvas.width = breite * 2;
                canvas.height = hoehe * 2;
                const ctx = canvas.getContext('2d');
                if (!ctx)
                    throw new Error('Die PDF-Zeichenfläche ist nicht verfügbar.');
                ctx.scale(2, 2);
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, breite, hoehe);
                ctx.fillStyle = '#172534';
                ctx.font = 'bold 31px sans-serif';
                ctx.fillText(name, 40, 60, breite - 80);
                ctx.font = '20px sans-serif';
                ctx.fillText(titel, 40, 96);
                ctx.font = '14px sans-serif';
                ctx.fillText('RED ION · Elektro-Werkstatt', 40, hoehe - 26);
                ctx.fillText(String(nummer), breite - 55, hoehe - 26);
                return { canvas, ctx };
            };
            const seiten = [];
            const sammeln = async (canvas) => {
                const blob = await new Promise(fertig => canvas.toBlob(fertig, 'image/png'));
                canvas.width = canvas.height = 0;
                if (!blob)
                    throw new Error('Die Druckseite konnte nicht erzeugt werden.');
                seiten.push({ blob, w: 841.89, h: 595.28 });
            };
            if (einBlatt) {
                const titel = variante === 'loesung' ? 'Musterlösung' : 'Übungsblatt';
                const rand = 40, inhalt = breite - 80, unten = hoehe - 50;
                const umbrechen = (c, text, max) => {
                    const zeilen = [];
                    for (const absatz of text.split('\n')) {
                        let zeile = '';
                        for (const wort of absatz.split(/\s+/).filter(Boolean)) {
                            const vorschlag = zeile ? zeile + ' ' + wort : wort;
                            if (zeile && c.measureText(vorschlag).width > max) {
                                zeilen.push(zeile);
                                zeile = wort;
                            }
                            else
                                zeile = vorschlag;
                        }
                        zeilen.push(zeile);
                    }
                    return zeilen;
                };
                let { canvas, ctx } = seite(titel, 1);
                let y = 124;
                const neueSeite = async () => {
                    await sammeln(canvas);
                    ({ canvas, ctx } = seite(titel + ' · Fortsetzung', seiten.length + 1));
                    y = 124;
                };
                const platz = async (hoehe) => { if (y + hoehe > unten)
                    await neueSeite(); };
                const tabelle = async (kopf, spalten, breiten, zeilen) => {
                    const kopfZeichnen = () => {
                        ctx.font = 'bold 16px sans-serif';
                        kopf.forEach((text, i) => ctx.fillText(text, spalten[i], y, breiten[i]));
                        y += 26;
                        ctx.font = '16px sans-serif';
                    };
                    await platz(52);
                    kopfZeichnen();
                    ctx.font = '16px sans-serif';
                    for (const [i, zeile] of zeilen.entries()) {
                        const umbrueche = zeile.map((text, j) => umbrechen(ctx, text, breiten[j]));
                        const hoehe = 20 * (Math.max(1, ...umbrueche.map(u => u.length)) - 1) + 24;
                        if (y + hoehe > unten) {
                            await neueSeite();
                            kopfZeichnen();
                        }
                        ctx.fillStyle = i % 2 ? '#eff3f8' : '#fff';
                        ctx.fillRect(rand, y - 18, inhalt, hoehe - 1);
                        ctx.fillStyle = '#172534';
                        umbrueche.forEach((textZeilen, j) => textZeilen.forEach((text, k) => ctx.fillText(text, spalten[j], y + 20 * k, breiten[j])));
                        y += hoehe;
                    }
                    y += 14;
                };
                const ueberschrift = async (text) => {
                    await platz(60);
                    ctx.font = 'bold 20px sans-serif';
                    ctx.fillText(text, rand, y, inhalt);
                    y += 30;
                    ctx.font = '18px sans-serif';
                };
                if (wahl.kopf) {
                    ctx.font = '17px sans-serif';
                    ctx.fillText('Name _______________________________     Datum ____________________     Klasse __________', rand, y, inhalt);
                    y += 44;
                }
                const svg = new DOMParser().parseFromString(schema.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml').documentElement;
                svg.setAttribute('width', '820');
                svg.setAttribute('height', '490');
                const stil = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'style');
                stil.textContent = svgStil;
                svg.prepend(stil);
                const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
                try {
                    const bild = new Image();
                    bild.src = url;
                    await bild.decode();
                    const w = 772, h = w * bild.height / bild.width;
                    ctx.drawImage(bild, (breite - w) / 2, y, w, h);
                    y += h + 28;
                }
                finally {
                    URL.revokeObjectURL(url);
                }
                if (wahl.aufgabe) {
                    await ueberschrift('Aufgabenstellung');
                    for (const zeile of umbrechen(ctx, auftrag?.text ?? '', inhalt)) {
                        await platz(26);
                        ctx.fillText(zeile, rand, y, inhalt);
                        y += 26;
                    }
                    y += 14;
                }
                if (wahl.material) {
                    await ueberschrift('Materialliste');
                    await tabelle(['Menge', 'Bezeichnung', 'Kennzeichen'], [rand, 150, 800], [100, 640, 260], materialZeilen.length ? materialZeilen : [['—', 'Keine Bauteile eingesetzt', '']]);
                }
                if (wahl.messung) {
                    await ueberschrift('Messprotokoll');
                    const zeilen = messZeilen.length ? messZeilen.map(z => [...z, '']) : Array.from({ length: 8 }, () => ['', '', '', '']);
                    await tabelle(['Messstelle', 'Schaltzustand', 'Soll', 'Ist'], [rand, 300, 620, 860], [250, 310, 230, 200], zeilen);
                }
                await sammeln(canvas);
                await dateien.speichern(await PdfOriginal.ausBildern(seiten), dateiname + (variante === 'loesung' ? '-musterloesung-A4' : '-uebungsblatt-A4') + '.pdf');
                return;
            }
            if (variante === 'aufgabe' && !einBlatt) {
                let { canvas, ctx } = seite('Aufgabenblatt', 1);
                ctx.font = '18px sans-serif';
                ctx.fillText('Name _________________________     Datum ___________________', 40, 145);
                let y = 188;
                const schreiben = async (zeile) => {
                    if (y > 650) {
                        await sammeln(canvas);
                        ({ canvas, ctx } = seite('Aufgabenblatt · Fortsetzung', seiten.length + 1));
                        ctx.font = '18px sans-serif';
                        y = 140;
                    }
                    ctx.fillText(zeile, 40, y, breite - 80);
                    y += 26;
                };
                for (const absatz of (auftrag?.text ?? '').split('\n')) {
                    let zeile = '';
                    for (const wort of absatz.split(/\s+/)) {
                        const vorschlag = zeile ? zeile + ' ' + wort : wort;
                        if (zeile && ctx.measureText(vorschlag).width > breite - 80) {
                            await schreiben(zeile);
                            zeile = wort;
                        }
                        else
                            zeile = vorschlag;
                    }
                    await schreiben(zeile);
                }
                await schreiben('');
                await schreiben('Messwerte und Beobachtungen');
                for (let i = 0; i < 5; i++)
                    await schreiben('____________________________________________________________________________________________');
                await sammeln(canvas);
            }
            const plaene = variante === 'plan' ? [['Stromlaufschema', schema], ['Installationsplan', grundriss]]
                : [[variante === 'loesung' ? 'Musterlösung' : 'Stromlaufschema', schema]];
            for (const [titel, markup] of plaene) {
                const { canvas, ctx } = seite(titel, seiten.length + 1);
                const svg = new DOMParser().parseFromString(markup.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml').documentElement;
                svg.setAttribute('width', '820');
                svg.setAttribute('height', titel === 'Installationsplan' ? '475' : '490');
                const stil = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'style');
                stil.textContent = svgStil;
                svg.prepend(stil);
                const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
                try {
                    const bild = new Image();
                    bild.src = url;
                    await bild.decode();
                    const w = breite - 80;
                    ctx.drawImage(bild, 40, 105, w, w * bild.height / bild.width);
                    await sammeln(canvas);
                }
                finally {
                    URL.revokeObjectURL(url);
                }
            }
            for (const { titel, kopf, zeilen } of variante === 'aufgabe' ? [] : [
                { titel: 'Klemmenliste', kopf: ['Klemme', 'Bauteil', 'Bezeichnung'], zeilen: klemmen },
                { titel: 'Aderliste', kopf: ['Ader', 'Von', 'Nach', 'Kennzeichen'], zeilen: adern }
            ]) {
                for (let start = 0; start < Math.max(1, zeilen.length); start += 24) {
                    const { canvas, ctx } = seite(titel, seiten.length + 1);
                    const spalten = titel === 'Aderliste' ? [50, 176, 491, 806] : [50, 300, 650];
                    ctx.font = 'bold 16px sans-serif';
                    kopf.forEach((text, i) => ctx.fillText(text, spalten[i], 129));
                    ctx.font = '16px sans-serif';
                    for (const [i, zeile] of zeilen.slice(start, start + 24).entries()) {
                        const y = 155 + i * 24;
                        ctx.fillStyle = i % 2 ? '#eff3f8' : '#fff';
                        ctx.fillRect(40, y - 18, breite - 80, 23);
                        ctx.fillStyle = '#172534';
                        const spaltenbreiten = titel === 'Aderliste' ? [108, 295, 295, 255] : [230, 330, 425];
                        zeile.forEach((text, j) => ctx.fillText(text, spalten[j], y, spaltenbreiten[j]));
                    }
                    if (!zeilen.length)
                        ctx.fillText('Keine Einträge', 50, 155);
                    await sammeln(canvas);
                }
            }
            const ende = variante === 'aufgabe' ? '-Aufgabenblatt' : variante === 'loesung' ? '-Musterloesung' : '';
            await dateien.speichern(await PdfOriginal.ausBildern(seiten), dateiname + ende + '.pdf');
        }
        function ansichtAlsSvg(sicht) {
            const grafik = sicht === 'stromlauf' || sicht === 'geraete';
            const roh = inAnsicht(sicht, () => grafik ? stromBild('ta-raster', true) : grundrissBild());
            return roh
                .replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"')
                .replace(/^(<svg[^>]*>)/, (kopf) => kopf + '<style>' + svgStil + '</style>');
        }
        function inSeiteDialog() {
            const wahlen = ['stromlauf', 'geraete', 'grundriss', 'installation'].map(id => `<label class="ta-check"><input type="radio" name="ansicht" value="${id}"${id === ansicht ? ' checked' : ''}> ${ansichten[id].label}</label>`).join('');
            dialog('In Seite einfügen', `<fieldset><legend>Welche Ansicht</legend>${wahlen}</fieldset>
        <small>Die Momentaufnahme landet als Bild auf der zuletzt geöffneten Seite. Der Knopf im Block öffnet diesen Werkstattplan wieder.</small>`, 'Einfügen', daten => {
                const wahl = String(daten.get('ansicht') ?? '');
                if (!Object.hasOwn(ansichten, wahl) || wahl === 'verdrahtung')
                    return 'Bitte eine Ansicht wählen.';
                if (!seitenDienst)
                    return 'Das Einfügen ist in dieser Fassung nicht geladen.';
                const sicht = wahl;
                const svg = ansichtAlsSvg(sicht);
                void Promise.resolve(seitenDienst.einfuegen({ svg, projektId: projekt.id, projektTitel: titel(projekt), ansicht: sicht, ansichtText: ansichten[sicht].label }))
                    .then(ok => { if (ok)
                    lauftext('Der Werkstattplan steht jetzt auf der Seite.'); })
                    .catch(() => lauftext('Der Werkstattplan konnte nicht eingefügt werden.'));
                return undefined;
            });
        }
        function uebungsblattDialog() {
            const haken = (name, text, an) => `<label class="ta-check"><input type="checkbox" name="${name}"${an ? ' checked' : ''}> ${text}</label>`;
            dialog('Übungsblatt drucken', `<fieldset><legend>Was auf das Blatt kommt</legend>
        ${haken('aufgabe', 'Aufgabenstellung', blattWahl.aufgabe)}
        ${haken('material', 'Materialliste', blattWahl.material)}
        ${haken('messung', 'Messprotokoll', blattWahl.messung)}
        ${haken('kopf', 'Name / Datum / Klasse', blattWahl.kopf)}
        </fieldset>
        <small>Passt die Auswahl nicht auf eine A4-Seite, folgt eine zweite Seite. Die Musterlösung hat dieselben Teile, mit Soll-Werten.</small>`, 'PDF speichern', daten => {
                blattWahl = { aufgabe: daten.has('aufgabe'), material: daten.has('material'), messung: daten.has('messung'), kopf: daten.has('kopf') };
                blattDrucken('aufgabe', blattWahl);
                return undefined;
            });
        }
        function blattDrucken(variante, wahl) {
            lauftext('Der Plan wird als PDF erstellt.');
            void druckPDF(variante, true, wahl)
                .then(() => lauftext('Plan-PDF erstellt.'))
                .catch(() => lauftext('Das Plan-PDF konnte nicht erstellt werden.'));
        }
        function planWerkzeuge() {
            if (!bearbeitbar())
                return '';
            const gruppe = ansicht === 'geraete' ? [['schiene', 'Hutschiene'], ['kanal', 'Kabelkanal']]
                : ansicht === 'grundriss' ? [['wand', 'Wand'], ['tuer', 'Tür'], ['mass', 'Masslinie'], ['raum', 'Raum']] : [];
            const marken = projekt.entwurf?.plan?.marken ?? [];
            const loeschbar = gruppe.some(([art]) => marken.some(m => m.art === art));
            return gruppe.map(([art, text]) => aktion('plan-zeichnen', text, art, `aria-pressed="${zeichenwerkzeug === art}"`)).join('')
                + (loeschbar ? aktion('planmarke-entfernen', 'Zeichenelement entfernen') : '')
                + (ansicht === 'grundriss'
                    ? aktion('pdf-hintergrund', 'PDF-Grundriss laden') + (projekt.entwurf?.plan?.hintergrund ? aktion('pdf-entfernen', 'PDF entfernen') : '')
                        + aktion('plan-zeichnen', 'Massstab kalibrieren', 'kalibrierung', `aria-pressed="${zeichenwerkzeug === 'kalibrierung'}"`)
                        + aktion('plan-zeichnen', 'Strecke messen', 'messstrecke', `aria-pressed="${zeichenwerkzeug === 'messstrecke'}" ${werkstatt.meterProEinheit(projekt) === null ? 'disabled' : ''}`)
                    : '');
        }
        function knickSetzen(index, punkt) {
            const a = gespeicherteAder();
            if (!a?.nach || !bearbeitbar())
                return;
            const punkte = [...(a.wegpunkte ?? [])];
            if (index === null)
                punkte.push(punkt);
            else if (index < punkte.length)
                punkte[index] = punkt;
            setzen({ ...projekt, adern: projekt.adern.map(k => k.id === a.id ? { ...k, wegpunkte: punkte } : k) }, 'Knickpunkt gesetzt');
            knickEinfuegen = false;
        }
        function knickDialog(index) {
            const a = gespeicherteAder();
            const punkt = a?.wegpunkte?.[index];
            if (!a || !punkt || !bearbeitbar())
                return;
            dialog('Knickpunkt bearbeiten', `<label>X <input name="x" type="number" min="0" max="820" required value="${punkt[0]}"></label>
        <label>Y <input name="y" type="number" min="0" max="490" required value="${punkt[1]}"></label>
        <label class="ta-check"><input type="checkbox" name="entfernen"> Knickpunkt entfernen</label>`, 'Knickpunkt speichern', daten => {
                if (!daten.has('entfernen')) {
                    knickSetzen(index, [Number(daten.get('x')), Number(daten.get('y'))]);
                    return;
                }
                setzen({ ...projekt, adern: projekt.adern.map(k => k.id === a.id
                        ? { ...k, wegpunkte: k.wegpunkte?.filter((_p, i) => i !== index) ?? [] } : k) }, 'Knickpunkt entfernen');
            });
        }
        function lageProjekt(basis, id, teil, punkt) {
            const e = basis.entwurf;
            if (!e)
                return basis;
            if (ansicht === 'grundriss') {
                const rast = teil ? null : werkstatt.anWandRasten(punkt, wandSegmente());
                rastet = rast !== null;
                return { ...basis, orte: { ...basis.orte, [id]: rast ?? punkt } };
            }
            if (ansicht === 'geraete')
                return { ...basis, entwurf: { ...e, front: { ...e.front, [id]: punkt } } };
            return teil ? { ...basis, entwurf: { ...e, teile: e.teile.map(t => t.id === id ? { ...t, punkt } : t) } } : basis;
        }
        function knickMitPfeiltasteVerschieben(e, ziel) {
            if (ziel.dataset.aktion !== 'knick' || !ziel.closest('.ta-bild') || !bearbeitbar()
                || ansicht !== 'stromlauf' || modus !== 'verdrahten' || stromzange || planBedienen || gruppenmodus || panoramamodus
                || platzieren || palettenTeil || knotenEin || knickEinfuegen || ersterPin || offen
                || zieh || e.altKey || e.ctrlKey || e.metaKey)
                return false;
            const schritt = e.shiftKey ? 50 : 10;
            const richtungen = {
                ArrowLeft: [-schritt, 0], ArrowRight: [schritt, 0], ArrowUp: [0, -schritt], ArrowDown: [0, schritt]
            };
            if (!Object.hasOwn(richtungen, e.key))
                return false;
            const index = Number(ziel.dataset.id);
            const position = gespeicherteAder()?.wegpunkte?.[index];
            if (!position)
                return false;
            e.preventDefault();
            e.stopPropagation();
            if (e.repeat)
                return true;
            const punkt = werkstatt.punktVerschieben(position, richtungen[e.key]);
            if (punkt[0] === position[0] && punkt[1] === position[1])
                return true;
            knickSetzen(index, punkt);
            aktualisieren(false);
            return true;
        }
        function gruppenLage(basis, position) {
            const e = basis.entwurf;
            return { ...basis, entwurf: { ...e, teile: e.teile.map(t => gruppe.has(t.bmk) ? { ...t, punkt: position(t.punkt, t.bmk) } : t) } };
        }
        function gruppenAktion(art) {
            if (!bearbeitbar() || ansicht !== 'stromlauf' || !gruppe.size)
                return;
            const anzahl = gruppe.size;
            const teilWort = anzahl === 1 ? 'Teil' : 'Teile';
            if (art === 'kopieren') {
                const neu = werkstatt.gruppeKopieren(projekt, gruppe);
                if (neu) {
                    setzen(neu.projekt, `Duplizieren (${anzahl} ${teilWort})`);
                    gruppe = neu.auswahl;
                    hinweis = 'Bauteile und interne Adern kopiert.';
                }
                return;
            }
            const anker = new Map();
            for (const t of modell.teile)
                if (gruppe.has(t.bmk) && !anker.has(t.bmk))
                    anker.set(t.bmk, t.punkt);
            const liste = [...anker.entries()];
            const erstes = liste[0]?.[1];
            if (!erstes || ((art === 'waagrecht' || art === 'senkrecht') && liste.length < 3))
                return;
            const achse = art === 'oben' || art === 'unten' || art === 'senkrecht' ? 1 : 0;
            const werte = liste.map(([, p]) => p[achse]);
            const ziele = new Map();
            if (art === 'links' || art === 'oben')
                for (const [id] of liste)
                    ziele.set(id, erstes[achse]);
            else if (art === 'rechts' || art === 'unten')
                for (const [id] of liste)
                    ziele.set(id, Math.max(...werte));
            else {
                const sortiert = [...liste].sort((a, b) => a[1][achse] - b[1][achse]);
                const von = sortiert[0][1][achse], bis = sortiert[sortiert.length - 1][1][achse];
                sortiert.forEach(([id], i) => ziele.set(id, Math.round(von + (bis - von) * i / (sortiert.length - 1))));
            }
            const verb = { links: 'links ausgerichtet', oben: 'oben ausgerichtet',
                rechts: 'rechts ausgerichtet', unten: 'unten ausgerichtet', waagrecht: 'waagrecht verteilt', senkrecht: 'senkrecht verteilt' };
            setzen(gruppenLage(projekt, (p, id) => {
                const start = anker.get(id);
                if (!start)
                    return p;
                const d = (ziele.get(id) ?? start[achse]) - start[achse];
                return werkstatt.punktVerschieben(p, achse === 0 ? [d, 0] : [0, d]);
            }), `Gruppe ${verb[art] ?? 'verschoben'} (${anzahl} ${teilWort})`);
        }
        function gruppenZeiger(event) {
            const bild = ui('.ta-bild');
            const svg = bild.querySelector('svg.ta-plan');
            if (!svg || !event.isPrimary || (event.type !== 'pointerdown' && !gruppengeste))
                return;
            const punkt = punktBei(svg, event);
            if (!punkt)
                return;
            if (event.type === 'pointerdown') {
                gruppenklickUnterdrueckt = false;
                if (!gruppenmodus || event.button !== 0 || !(event.target instanceof Element))
                    return;
                const id = event.target.closest('.ta-symbol')?.dataset.id;
                const geraet = modell.teile.find(t => t.id === id)?.bmk;
                gruppengeste = { pointer: event.pointerId, start: punkt, delta: [0, 0], basis: projekt,
                    verschieben: !!geraet && gruppe.has(geraet) };
                return;
            }
            const z = gruppengeste;
            if (!z || z.pointer !== event.pointerId)
                return;
            const [x, y] = punkt, [a, b] = z.start;
            const rahmen = svg.querySelector('.ta-gruppenrahmen');
            if (event.type === 'pointermove') {
                if (x === a && y === b && !gruppenklickUnterdrueckt)
                    return;
                if (!gruppenklickUnterdrueckt)
                    bild.setPointerCapture(event.pointerId);
                gruppenklickUnterdrueckt = true;
                if (z.verschieben) {
                    const punkte = z.basis.entwurf.teile.filter(t => gruppe.has(t.bmk)).map(t => t.punkt);
                    const dx = Math.min(820 - Math.max(...punkte.map(p => p[0])), Math.max(x - a, -Math.min(...punkte.map(p => p[0]))));
                    const dy = Math.min(490 - Math.max(...punkte.map(p => p[1])), Math.max(y - b, -Math.min(...punkte.map(p => p[1]))));
                    z.delta = [dx, dy];
                    projekt = gruppenLage(z.basis, p => werkstatt.punktVerschieben(p, z.delta));
                    modell = werkstatt.fuerProjekt(projekt);
                    ziehVorschau(svg);
                }
                else {
                    rahmen.setAttribute('x', String(Math.min(x, a)));
                    rahmen.setAttribute('y', String(Math.min(y, b)));
                    rahmen.setAttribute('width', String(Math.abs(x - a)));
                    rahmen.setAttribute('height', String(Math.abs(y - b)));
                }
                return;
            }
            gruppengeste = null;
            if (!gruppenklickUnterdrueckt)
                return;
            if (z.verschieben) {
                const neu = projekt;
                projekt = z.basis;
                modell = werkstatt.fuerProjekt(projekt);
                if (event.type === 'pointerup')
                    setzen(neu, `Gruppe verschoben (${gruppe.size} ${gruppe.size === 1 ? 'Teil' : 'Teile'})`);
            }
            else if (event.type === 'pointerup') {
                gruppe = new Set(modell.teile.filter(t => t.punkt[0] >= Math.min(x, a) && t.punkt[0] <= Math.max(x, a)
                    && t.punkt[1] >= Math.min(y, b) && t.punkt[1] <= Math.max(y, b)).map(t => t.bmk));
            }
            aktualisieren(false);
        }
        function inAnsicht(sicht, zeichnen) {
            const vorher = ansicht;
            ansicht = sicht;
            try {
                return zeichnen();
            }
            finally {
                ansicht = vorher;
            }
        }
        function vergleichMalen() {
            const rahmen = ui('.ta-vergleich');
            const sicht = vergleich;
            rahmen.hidden = !sicht;
            ui('.ta-plaene').classList.toggle('ta-mit-vergleich', !!sicht);
            if (!sicht)
                return;
            const feld = wurzel.querySelector('[data-feld="vergleich"]');
            const optionen = Object.entries(ansichten).filter(([id]) => id !== ansicht && id !== 'verdrahtung')
                .map(([id, a]) => `<option value="${id}">${a.label}</option>`).join('');
            if (feld.innerHTML !== optionen)
                feld.innerHTML = optionen;
            feld.value = sicht;
            const vorher = anschlussseite;
            let markup;
            try {
                if (sicht === 'geraete')
                    anschlussseite = true;
                markup = inAnsicht(sicht, () => istGrafik() ? stromBild('ta-vergleich-raster') : grundrissBild());
            }
            finally {
                anschlussseite = vorher;
            }
            const bild = ui('.ta-vergleichsbild');
            const fokus = bild.contains(document.activeElement) ? document.activeElement.dataset.id : undefined;
            bild.innerHTML = markup;
            bild.querySelectorAll('[data-aktion]').forEach(el => {
                if (el.matches('.ta-pin')) {
                    el.dataset.aktion = 'vergleich-pin';
                    if (fokus === el.dataset.id)
                        el.focus({ preventScroll: true });
                }
                else if (el.matches('.ta-symbol,.ta-ort,.ta-gehaeuse')) {
                    const id = el.dataset.id ?? '';
                    const t = modell.teile.find(t => t.id === id);
                    el.dataset.aktion = 'vergleich-geraet';
                    el.dataset.id = t?.bmk ?? id;
                    if (fokus && fokus === el.dataset.id)
                        el.focus({ preventScroll: true });
                }
                else {
                    el.removeAttribute('data-aktion');
                    el.removeAttribute('tabindex');
                    el.removeAttribute('role');
                }
            });
        }
        function uebersichtMalen() {
            const bild = ui('.ta-bild');
            const mini = ui('.ta-mini');
            const svg = bild.querySelector('svg.ta-plan');
            const faktor = zoom.get(ansicht) ?? 1;
            bild.dataset.gezoomt = String(faktor > 1);
            if (svg)
                svg.style.width = faktor === 1 ? '' : eingepasst.has(ansicht) ? `${faktor * 100}%`
                    : `max(${faktor * 100}%, ${Math.round(faktor * 595)}px)`;
            mini.hidden = !svg || faktor <= 1;
            if (!svg || mini.hidden)
                return;
            const punkte = ansicht === 'stromlauf' ? modell.teile.map(t => t.punkt)
                : geraete().map(id => ansicht === 'geraete' ? geraetePosition(id) : projekt.orte[id]);
            const rahmen = svg.viewBox.baseVal;
            mini.querySelector('g').innerHTML = punkte.map(([x, y]) => `<circle cx="${100 * (x - rahmen.x) / rahmen.width}" cy="${60 * (y - rahmen.y) / rahmen.height}" r="2"/>`).join('');
            miniAusschnitt();
        }
        function miniAusschnitt() {
            const bild = ui('.ta-bild');
            const rect = ui('.ta-mini').querySelector('rect');
            const breite = Math.max(bild.scrollWidth, 1), hoehe = Math.max(bild.scrollHeight, 1);
            rect.setAttribute('x', String(100 * bild.scrollLeft / breite));
            rect.setAttribute('y', String(60 * bild.scrollTop / hoehe));
            rect.setAttribute('width', String(100 * bild.clientWidth / breite));
            rect.setAttribute('height', String(60 * bild.clientHeight / hoehe));
        }
        function bildZoom(faktor, clientX, clientY) {
            const bild = ui('.ta-bild');
            const svg = bild.querySelector('svg.ta-plan');
            const matrix = svg?.getScreenCTM();
            if (!svg || !matrix)
                return;
            const r = bild.getBoundingClientRect();
            const mitte = new DOMPoint(clientX ?? r.left + r.width / 2, clientY ?? r.top + r.height / 2);
            const planPunkt = mitte.matrixTransform(matrix.inverse());
            zoom.set(ansicht, Math.max(1, Math.min(4, faktor)));
            uebersichtMalen();
            const neu = svg.getScreenCTM();
            if (neu) {
                const bildPunkt = planPunkt.matrixTransform(neu);
                bild.scrollBy(bildPunkt.x - mitte.x, bildPunkt.y - mitte.y);
            }
            miniAusschnitt();
            beschriftungAnpassen();
        }
        function ausschnittEinpassen(svg) {
            if (schaltAusschnitt?.projekt !== projekt) {
                const inhalt = svg.querySelector('.ta-schaltungsinhalt');
                const titel = svg.querySelector('.ta-svg-titel');
                const { x, y, width, height } = inhalt.getBBox();
                const seite = svg.viewBox.baseVal;
                const breite = Math.min(seite.width, Math.ceil(Math.max(320, width + 64, titel.getBBox().width + 32)));
                const hoehe = Math.min(seite.height, Math.ceil(Math.max(218, height + 70)));
                const links = Math.max(0, Math.min(seite.width - breite, Math.floor(x + (width - breite) / 2)));
                const oben = Math.max(0, Math.min(seite.height - hoehe, Math.floor(y - 43)));
                schaltAusschnitt = { projekt, rahmen: width > 0 && height > 0 ? [links, oben, breite, hoehe] : null };
            }
            const rahmen = schaltAusschnitt.rahmen;
            if (!rahmen)
                return;
            svg.setAttribute('viewBox', rahmen.join(' '));
            svg.dataset.schaltausschnitt = 'true';
            const titel = svg.querySelector('.ta-svg-titel');
            titel.setAttribute('x', String(rahmen[0] + 16));
            titel.setAttribute('y', String(rahmen[1] + 22));
        }
        function schaltfolgeMalen(folge) {
            if (!folge.querySelector('.ta-zeitmarker')) {
                folge.innerHTML = `<h2>Schaltfolge</h2><div class="ta-folge-diagramm"></div>
          <div class="ta-zeitregler">
            <label class="ta-zeitregler-name">Zeitmarker <input class="ta-zeitmarker" type="range" step="0.1" min="0" max="1" value="0"></label>
            <output class="ta-zeitwert" aria-live="off"></output>
            <button type="button" data-aktion="marker-merken" aria-pressed="false"></button>
            ${aktion('marker-live', 'Zur Live-Zeit')}
          </div>
          <div class="ta-zeitstand"></div>
          <div class="ta-ereignisse"></div>`;
                const regler = folge.querySelector('.ta-zeitmarker');
                regler.addEventListener('input', () => { markerZeit = Number(regler.value); markerMalen(folge); });
                regler.addEventListener('keydown', ev => {
                    if (!ev.shiftKey || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight'))
                        return;
                    ev.preventDefault();
                    const ziel = ereignisZeit(ev.key === 'ArrowRight' ? 1 : -1);
                    if (ziel !== null) {
                        markerZeit = ziel;
                        markerMalen(folge);
                    }
                });
            }
            markerMalen(folge);
        }
        function ereignisZeiten() {
            return zeitspur.slice(1).filter((p, j) => Object.keys(p.an).some(id => !!p.an[id] !== !!zeitspur[j].an[id])).map(p => p.t);
        }
        function ereignisZeit(richtung) {
            const zeiten = ereignisZeiten();
            const jetzt = markerZeit ?? spurZeit();
            return richtung > 0 ? zeiten.find(t => t > jetzt + 1e-6) ?? null
                : zeiten.filter(t => t < jetzt - 1e-6).at(-1) ?? null;
        }
        const zeitText = (t) => t.toFixed(1).replace('.', ',') + ' s';
        const zustandWort = (art, an) => {
            switch (art) {
                case 'taster': return an ? 'gedrückt' : 'losgelassen';
                case 'schalter': return an ? 'ein' : 'aus';
                case 'wahl': return an ? 'gewählt' : 'nicht gewählt';
                case 'relais': return an ? 'angezogen' : 'abgefallen';
                case 'motor': return an ? 'läuft' : 'steht';
                case 'lampe': return an ? 'leuchtet' : 'dunkel';
                case 'hupe':
                case 'summer':
                case 'glocke': return an ? 'ertönt' : 'still';
                default: return an ? 'an' : 'aus';
            }
        };
        const wechselWort = (art, an, t) => {
            const zeit = zeitText(t);
            switch (art) {
                case 'taster': return (an ? 'wurde gedrückt bei ' : 'wurde losgelassen bei ') + zeit;
                case 'schalter': return (an ? 'wurde eingeschaltet bei ' : 'wurde ausgeschaltet bei ') + zeit;
                case 'relais': return (an ? 'zog bei ' + zeit + ' an' : 'fiel bei ' + zeit + ' ab');
                case 'motor': return (an ? 'lief bei ' + zeit + ' an' : 'stand bei ' + zeit + ' still');
                case 'lampe': return (an ? 'leuchtete bei ' : 'erlosch bei ') + zeit;
                case 'hupe':
                case 'summer':
                case 'glocke': return (an ? 'ertönte bei ' : 'verstummte bei ') + zeit;
                default: return 'wechselte bei ' + zeit + ' auf ' + zustandWort(art, an);
            }
        };
        function markerMalen(folge) {
            const beginn = zeitspur[0]?.t ?? 0, ende = Math.max(beginn + 1, spurZeit());
            const marke = Math.min(ende, Math.max(beginn, markerZeit ?? ende));
            const regler = folge.querySelector('.ta-zeitmarker');
            regler.min = String(beginn);
            regler.max = String(ende);
            if (regler !== document.activeElement || markerZeit === null)
                regler.value = String(marke);
            const wert = 't = ' + zeitText(marke);
            regler.setAttribute('aria-valuetext', wert);
            const ausgabe = folge.querySelector('.ta-zeitwert');
            if (ausgabe.textContent !== zeitText(marke))
                ausgabe.textContent = zeitText(marke);
            const merke = folge.querySelector('[data-aktion="marker-merken"]');
            merke.textContent = markerMerk === null ? 'Zeitpunkt A merken' : 'Vergleich beenden';
            merke.setAttribute('aria-pressed', String(markerMerk !== null));
            folge.querySelector('[data-aktion="marker-live"]').disabled = markerZeit === null;
            const spuren = Object.keys(zeitspur.at(-1)?.an ?? {});
            const x = (t) => 60 + 560 * (t - beginn) / (ende - beginn);
            const diagramm = spuren.length ? `<svg class="ta-zeitdiagramm" viewBox="0 0 640 ${spuren.length * 26 + 32}" role="img" aria-label="Schaltzustände über die Simulationszeit">
        ${spuren.map((id, i) => {
                const y = (an) => 21 + i * 26 - (an ? 13 : 0);
                const d = zeitspur.map((p, j) => j ? `H${x(p.t)}V${y(!!p.an[id])}` : `M60 ${y(!!p.an[id])}`).join(' ') + 'H620';
                return `<text x="6" y="${19 + i * 26}">${esc(id)}</text><path d="${d}"/>`;
            }).join('')}<line class="ta-zeitmarke" x1="${x(marke)}" x2="${x(marke)}" y1="4" y2="${spuren.length * 26 + 14}"/>
        <text x="60" y="${spuren.length * 26 + 18}">${beginn.toFixed(1)} s</text>
        <text text-anchor="end" x="620" y="${spuren.length * 26 + 18}">${ende.toFixed(1)} s</text></svg>` : '';
            const dia = folge.querySelector('.ta-folge-diagramm');
            if (dia.innerHTML !== diagramm)
                dia.innerHTML = diagramm;
            const namen = new Map();
            for (const id of spuren)
                namen.set(id, { label: modell.teile.find(t => t.id === id)?.bmk ?? id, art: undefined });
            for (const b of modell.bedienung)
                namen.set(b.id, { label: modell.teile.find(t => t.id === b.id)?.bmk ?? b.id, art: b.art });
            for (const sg of modell.signale)
                namen.set(sg.id, { label: modell.teile.find(t => t.id === sg.id)?.bmk ?? sg.id, art: sg.art });
            const stand = (t) => (zeitspur.filter(p => p.t <= t).at(-1) ?? zeitspur[0])?.an ?? {};
            const jetzt = stand(marke);
            const zustandZeile = spuren.map(id => `<span data-spur="${esc(id)}">${esc(namen.get(id)?.label ?? id)}:
        ${zustandWort(namen.get(id)?.art, !!jetzt[id])}</span>`).join(' · ');
            const letzte = spuren.map(id => {
                const info = namen.get(id);
                let text = null;
                for (let j = 1; j < zeitspur.length; j++) {
                    const p = zeitspur[j];
                    if (p.t > marke)
                        break;
                    if (!!p.an[id] !== !!zeitspur[j - 1].an[id])
                        text = wechselWort(info?.art, !!p.an[id], p.t);
                }
                return `<li>${esc(info?.label ?? id)} ${esc(text ?? 'ohne Änderung bis hierhin')}</li>`;
            }).join('');
            let vergleich = '';
            if (markerMerk !== null) {
                const alt = stand(markerMerk);
                const unterschiede = spuren.filter(id => !!alt[id] !== !!jetzt[id]).map(id => {
                    const info = namen.get(id);
                    return `<li>${esc(info?.label ?? id)}: ${esc(zustandWort(info?.art, !!alt[id]))} → ${esc(zustandWort(info?.art, !!jetzt[id]))}</li>`;
                });
                vergleich = `<p>Zeitpunkt A: ${esc(zeitText(markerMerk))}. ${unterschiede.length ? 'Unterschiede zum Marker:' : 'Keine Unterschiede zum Marker.'}</p>${unterschiede.length ? `<ul>${unterschiede.join('')}</ul>` : ''}`;
            }
            const zustand = zustandZeile ? `<p><strong>${markerZeit === null ? 'Live' : esc(zeitText(marke))}</strong> · ${zustandZeile}</p><h3>Letzte Änderung je Spur</h3><ul>${letzte}</ul>${vergleich}` : '<p>Noch keine Schaltzustände.</p>';
            const zustandFeld = folge.querySelector('.ta-zeitstand');
            if (zustandFeld.innerHTML !== zustand)
                zustandFeld.innerHTML = zustand;
            const ereignisse = schaltfolge.length
                ? '<h3>Ereignisse</h3><ol>' + schaltfolge.map(e => `<li><b>${esc(zeitText(e.t))}</b> ${e.texte.map(esc).join(' → ')}</li>`).join('') + '</ol>'
                : '<p>Betätige einen Schalter, um die Zustandsänderungen zu sehen.</p>';
            const ereignisFeld = folge.querySelector('.ta-ereignisse');
            if (ereignisFeld.innerHTML !== ereignisse)
                ereignisFeld.innerHTML = ereignisse;
        }
        function kreisMalen() {
            const feld = ui('.ta-kreisfilter');
            feld.hidden = ansicht !== 'stromlauf';
            if (feld.hidden)
                return;
            if (!feld.dataset.bereit) {
                feld.dataset.bereit = '1';
                feld.addEventListener('keydown', ev => {
                    const reihe = ['alles', 'haupt', 'steuer'];
                    const schritt = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 0;
                    if (!schritt)
                        return;
                    ev.preventDefault();
                    kreisFilter = reihe[(reihe.indexOf(kreisFilter) + schritt + reihe.length) % reihe.length];
                    aktualisieren(false);
                    ui(`.ta-kreisfilter [data-id="${kreisFilter}"]`).focus();
                });
            }
            const html = `<span class="ta-kreis-titel">Stromkreis</span><div role="radiogroup" class="ta-kreis-gruppe" aria-label="Stromkreis anzeigen">${[
                ['alles', 'Alles'], ['haupt', 'Hauptstromkreis'], ['steuer', 'Steuerstromkreis']
            ].map(([id, text]) => `<button type="button" role="radio" data-aktion="kreis" data-id="${id}" aria-checked="${kreisFilter === id}" tabindex="${kreisFilter === id ? 0 : -1}">${text}</button>`).join('')}</div>`;
            if (feld.innerHTML !== html)
                feld.innerHTML = html;
        }
        function kontaktspiegelHtml() {
            const karte = modell.kreisKarte(projekt.adern);
            const bloecke = modell.teile.filter(t => t.zeichen.startsWith('spule')).map(spule => {
                const kontakte = modell.teile.filter(k => k.bmk === spule.bmk && k.zeichen.startsWith('schuetz-'));
                if (!kontakte.length)
                    return '';
                const spulenName = `${spule.bmk} (${spule.klemmen.join('–')})`;
                return `<li><button type="button" data-aktion="kontakt-zeigen" data-id="${esc(spule.id)}">Spule ${esc(spulenName)} zeigen</button>
          <ul>${kontakte.map(k => {
                    const art = k.zeichen === 'schuetz-oeffner' ? 'Hilfsöffner' : karte.get(k.id) === 'haupt' ? 'Hauptkontakt' : 'Hilfsschliesser';
                    return `<li><button type="button" data-aktion="kontakt-zeigen" data-id="${esc(k.id)}">${esc(k.klemmen.join('–'))} · ${art} ${esc(k.bmk)}</button>
              <button type="button" data-aktion="kontakt-zeigen" data-id="${esc(spule.id)}">Zur Spule ${esc(spule.bmk)}</button></li>`;
                }).join('')}</ul></li>`;
            }).join('');
            return bloecke ? `<h2>Kontaktspiegel</h2><ul class="ta-spiegel">${bloecke}</ul>` : '';
        }
        function kontaktspiegelMalen() {
            const feld = ui('.ta-kontaktspiegel');
            const html = ansicht === 'stromlauf' ? kontaktspiegelHtml() : '';
            feld.hidden = !html;
            if (feld.innerHTML !== html)
                feld.innerHTML = html;
        }
        function flaecheMalen() {
            const bild = ui('.ta-bild');
            bild.dataset.eingepasst = String(eingepasst.has(ansicht));
            const nurVerbraucher = planBedienen || modus === 'messen';
            fokusAdern = fehlerfall ? fehlerAdern : (modus === 'verdrahten' || modus === 'messen') && auswahl && !markiert && !ersterPin
                && !werkstatt.fehlerAktiv(projekt) && (!nurVerbraucher || verbraucherBmk(auswahl))
                ? modell.stromweg(projekt, ergebnis, auswahl, stroeme, planBedienen ? teilAuswahl : null) : new Set();
            fehlerTeile = new Set(fehlerfall ? modell.teile.filter(t => t.klemmen.some(nr => projekt.adern.some(a => fehlerAdern.has(a.id) && (a.von === t.id + ':' + nr || a.nach === t.id + ':' + nr)))).map(t => t.id) : []);
            fokusTeile = new Set();
            if (fokusAdern.size) {
                for (const a of projekt.adern) {
                    if (!fokusAdern.has(a.id))
                        continue;
                    for (const pin of [a.von, a.nach]) {
                        const teil = pin && modell.pinTeile.get(pin);
                        if (teil)
                            fokusTeile.add(teil.bmk);
                    }
                }
            }
            bild.innerHTML = istGrafik() ? stromBild() : ansicht === 'verdrahtung' ? verdrahtungBild() : grundrissBild();
            const zeile = markiert && bild.querySelector(`tr[data-ader="${markiert}"]`);
            if (zeile) {
                const tabelle = zeile.closest('.ta-tabelle');
                const abstand = zeile.getBoundingClientRect().top - tabelle.getBoundingClientRect().top;
                if (abstand + zeile.offsetHeight > tabelle.clientHeight)
                    tabelle.scrollTop = abstand - tabelle.clientHeight / 2;
            }
            const bearbeitetFlaeche = schnellAktiv() || paletteOffen || palettenTeil || lernBauteil || platzieren || knotenEin || knickEinfuegen || gruppenmodus;
            if (ansicht === 'stromlauf' && eingepasst.has(ansicht) && !bearbeitetFlaeche) {
                ausschnittEinpassen(bild.querySelector('.ta-plan'));
            }
            uebersichtMalen();
            vergleichMalen();
            beschriftungAnpassen();
        }
        function beschriftungAnpassen() {
            for (const plan of wurzel.querySelectorAll('.ta-bild .ta-plan, .ta-vergleichsbild .ta-plan')) {
                const matrix = plan.getScreenCTM();
                if (!matrix)
                    continue;
                const bildschirmFaktor = Math.hypot(matrix.a, matrix.b);
                plan.dataset.kompakt = String(bildschirmFaktor * 12 < 10);
                plan.style.setProperty('--ta-klemmenschrift', (10 / bildschirmFaktor).toFixed(2) + 'px');
                plan.dataset.klemmenAus = String(bildschirmFaktor < 0.4);
            }
        }
        function ziehVorschau(svg) {
            const vorlage = document.createElement('template');
            vorlage.innerHTML = istGrafik() ? stromBild() : grundrissBild();
            const neu = vorlage.content.querySelector('svg');
            for (const attribute of ['transform', 'd', 'cx', 'cy']) {
                const waehlen = (wurzel) => [...wurzel.querySelectorAll('[' + attribute + ']')]
                    .filter(e => !e.closest('.ta-kreuzungen,.ta-ausrichtung,.ta-aderetiketten'));
                const elemente = waehlen(svg);
                const vorschau = waehlen(neu);
                if (elemente.length !== vorschau.length)
                    continue;
                elemente.forEach((element, i) => {
                    const wert = vorschau[i]?.getAttribute(attribute);
                    if (wert !== null && wert !== undefined && wert !== element.getAttribute(attribute))
                        element.setAttribute(attribute, wert);
                });
            }
            for (const klasse of ['.ta-kreuzungen', '.ta-ausrichtung', '.ta-aderetiketten']) {
                const vorher = svg.querySelector(klasse), nachher = neu.querySelector(klasse);
                if (vorher && nachher)
                    vorher.replaceChildren(...nachher.children);
            }
        }
        function ziehPosition(svg, event, start, cx, cy, id, teil, nachbarn) {
            const matrix = svg.getScreenCTM();
            if (!matrix)
                return start;
            const inverse = matrix.inverse();
            const a = new DOMPoint(cx, cy).matrixTransform(inverse), b = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
            const maxX = ansicht === 'geraete' && !teil && !nachbarn ? Math.max(80, 790 - geraetPins(id).length * rasterweite(id)) : 770;
            const x = Math.max(50, Math.min(maxX, Math.round((start[0] + b.x - a.x) / 10) * 10));
            const y = Math.max(65, Math.min(ansicht === 'geraete' && !nachbarn ? 390 : 420, Math.round((start[1] + b.y - a.y) / 10) * 10));
            const andere = nachbarn ?? (teil ? modell.teile.filter(t => t.id !== id).map(t => t.punkt)
                : geraete().filter(g => g !== id).map(g => ansicht === 'geraete' ? geraetePosition(g) : projekt.orte[g]));
            const tole = nachbarn ? 8 : 6;
            const gx = andere.find(p => Math.abs(p[0] - x) <= tole)?.[0];
            const gy = andere.find(p => Math.abs(p[1] - y) <= tole)?.[1];
            ausrichtung = { ...(gx === undefined ? {} : { x: gx }), ...(gy === undefined ? {} : { y: gy }) };
            return [gx ?? x, gy ?? y];
        }
        function ziehStarten(event) {
            if (planBedienen || gruppenmodus || panoramamodus || !bearbeitbar() || (ansicht !== 'stromlauf' && ansicht !== 'geraete' && ansicht !== 'grundriss')
                || (event.button !== 0) || !(event.target instanceof Element) || knotenEin || knickEinfuegen || zeichenwerkzeug || platzieren || zeichenWeg)
                return;
            if (event.target.closest('.ta-frontbedienung, .ta-zeitknopf'))
                return;
            const bild = event.target.closest('.ta-plan[data-drag="true"]');
            if (!bild || !event.isPrimary)
                return;
            const ziehbar = (el) => el.closest('[data-aktion="teil"],[data-aktion="geraet"],[data-aktion="knick"]');
            const direkt = ziehbar(event.target);
            const ueberdeckt = ansicht === 'geraete' && !direkt
                ? document.elementsFromPoint(event.clientX, event.clientY).map(ziehbar).find(el => el && bild.contains(el))
                : undefined;
            const ziel = direkt ?? ueberdeckt;
            const id = ziel?.dataset.id;
            const art = ziel?.dataset.aktion;
            if (!id) {
                if (event.pointerType === 'touch')
                    scrollGeste = { pointer: event.pointerId, x: event.clientX, y: event.clientY, bewegt: false };
                return;
            }
            const index = art === 'knick' ? Number(id) : null;
            const start = art === 'knick' ? gespeicherteAder()?.wegpunkte?.[index]
                : art === 'teil' ? modell.teile.find(t => t.id === id)?.punkt
                    : ansicht === 'geraete' ? geraetePosition(id) : projekt.orte[id];
            if (!start)
                return;
            zieh = { pointer: event.pointerId, id, teil: art === 'teil', knick: index,
                cx: event.clientX, cy: event.clientY, start, basis: projekt, bewegt: false };
        }
        function ziehBewegen(event) {
            const z = zieh;
            const bild = ui('.ta-bild');
            const svg = bild.querySelector('svg');
            const scroll = scrollGeste;
            if (scroll?.pointer === event.pointerId) {
                const dx = event.clientX - scroll.x, dy = event.clientY - scroll.y;
                if (!scroll.bewegt && Math.hypot(dx, dy) < 7)
                    return;
                if (!scroll.bewegt)
                    bild.setPointerCapture(event.pointerId);
                scroll.bewegt = true;
                scroll.x = event.clientX;
                scroll.y = event.clientY;
                bild.scrollLeft -= dx;
                window.scrollBy(0, -dy);
                return;
            }
            if (!z || z.pointer !== event.pointerId || !svg)
                return;
            if (!z.bewegt && Math.hypot(event.clientX - z.cx, event.clientY - z.cy) < 5)
                return;
            if (!z.bewegt) {
                bild.setPointerCapture(event.pointerId);
                z.bewegt = true;
            }
            const a0 = z.knick === null ? undefined : gespeicherteAder();
            const nachbarn = a0?.wegpunkte && z.knick !== null ? [
                z.knick === 0 ? koordinaten(a0.von) : a0.wegpunkte[z.knick - 1],
                z.knick === a0.wegpunkte.length - 1 ? koordinaten(a0.nach ?? a0.ziel) : a0.wegpunkte[z.knick + 1],
            ] : undefined;
            const punkt = ziehPosition(svg, event, z.start, z.cx, z.cy, z.id, z.teil, nachbarn);
            if (z.knick === null)
                projekt = lageProjekt(z.basis, z.id, z.teil, punkt);
            else {
                const a = gespeicherteAder();
                if (!a?.wegpunkte)
                    return;
                const wegpunkte = a.wegpunkte.map((p, i) => i === z.knick ? punkt : p);
                projekt = { ...z.basis, adern: z.basis.adern.map(k => k.id === a.id ? { ...a, wegpunkte } : k) };
                ausrichtung = {};
            }
            modell = werkstatt.fuerProjekt(projekt);
            if (z.knick === null && z.teil)
                ausrichtung = { ...ausrichtung, fuehrung: fuehrungenFuer(z.id) };
            ziehVorschau(svg);
        }
        function ziehBeenden(event) {
            if (scrollGeste?.pointer === event.pointerId)
                scrollGeste = null;
            const z = zieh;
            if (!z || z.pointer !== event.pointerId)
                return;
            zieh = null;
            const gerastet = rastet;
            rastet = false;
            if (!z.bewegt)
                return;
            const neu = projekt;
            projekt = z.basis;
            modell = werkstatt.fuerProjekt(projekt);
            ausrichtung = {};
            if (event.type !== 'pointercancel') {
                setzen(neu, z.teil ? 'Bauteil verschoben' : z.knick !== null ? 'Knickpunkt verschoben' : 'Ader verschoben');
                if (z.knick === null && !z.teil && gerastet)
                    hinweis = z.id + ' an Wand eingerastet.';
                if (z.knick === null) {
                    if (z.teil)
                        gruppeZeigen(z.id);
                    else
                        geraetKlick(z.id);
                }
            }
            aktualisieren(false);
        }
        function positionSetzen(p) {
            if (!auswahl)
                return;
            const e = projekt.entwurf;
            const id = auswahl;
            if (ansicht === 'grundriss')
                setzen({ ...projekt, orte: { ...projekt.orte, [id]: p } });
            else if (bearbeitbar() && e && ansicht === 'geraete')
                schreiben({ ...e, front: { ...e.front, [id]: p } });
            else if (bearbeitbar() && e && ansicht === 'stromlauf') {
                const t = teilGewahlt();
                if (t)
                    schreiben({ ...e, teile: e.teile.map(k => k.id === t.id ? { ...k, punkt: p } : k) });
            }
            platzieren = false;
        }
        function positionDialog() {
            const t = teilGewahlt();
            if (!t || !auswahl)
                return;
            const [x, y] = ansicht === 'grundriss' ? projekt.orte[auswahl]
                : ansicht === 'geraete' ? geraetePosition(auswahl) : t.punkt;
            const maxX = ansicht === 'geraete' ? Math.max(80, 790 - geraetPins(auswahl).length * rasterweite(auswahl)) : 770;
            const maxY = ansicht === 'geraete' ? 395 : 420;
            dialog('Position ändern', `
        <label>X <input name="x" required type="number" min="50" max="${maxX}" value="${Math.min(maxX, Math.round(x))}"></label>
        <label>Y <input name="y" required type="number" min="65" max="${maxY}" value="${Math.min(maxY, Math.round(y))}"></label>`, 'Position speichern', daten => positionSetzen([Number(daten.get('x')), Number(daten.get('y'))]));
        }
        function abzweigSetzen(punkt, ader) {
            const ergebnis = werkstatt.abzweigen(projekt, punkt, ader);
            if (!ergebnis)
                return;
            setzen(ergebnis.projekt, 'Abzweig eingefügt');
            knotenEin = false;
            markiert = offen = null;
            ersterPin = ergebnis.id;
            zweiterPin = null;
            auswahl = teilAuswahl = null;
            modus = 'verdrahten';
            hinweis = 'Abzweigung gesetzt. Wähle eine Klemme für die nächste Ader.';
        }
        function raeumeDialog() {
            const e = projekt.entwurf;
            if (!e || !bearbeitbar())
                return;
            dialog('Grundriss beschriften', `<p>Leere Felder lassen den jeweiligen Raum weg.</p>${[0, 1, 2].map(i => `<label>Raum ${i + 1} <input name="raum${i}" maxlength="32" value="${esc(e.raeume[i] ?? '')}"></label>`).join('')}`, 'Räume speichern', daten => {
                const raeume = [0, 1, 2].map(i => String(daten.get('raum' + i) ?? '').trim()).filter(Boolean);
                if (!raeume.length)
                    return 'Gib mindestens einen Raum an.';
                schreiben({ ...e, raeume });
                return undefined;
            });
        }
        function uebungsAssistent() {
            const e = projekt.entwurf;
            if (!e || !bearbeitbar())
                return;
            const muster = projekt.adern.filter(a => a.nach);
            if (!muster.length || !modell.signale.length) {
                lauftext('Verdrahte zuerst eine lauffähige Schaltung mit einem prüfbaren Melder.');
                return;
            }
            const a = e.auftrag;
            let schritt = 0;
            const form = dialog('Übung erstellen', `
        <fieldset data-assistent><legend>Aufgabenstellung</legend>
          <label>Aufgabenstellung <textarea name="text" rows="4" required maxlength="3000">${esc(a?.text ?? '')}</textarea></label>
        </fieldset>
        <fieldset data-assistent hidden><legend>Was sollen Lernende ergänzen?</legend>
          <div class="ta-assistent-auswahl">
            <section><h3>Adern</h3>${muster.map(k => `<label class="ta-check">
              <input type="checkbox" name="ader" value="${k.id}"
                ${a?.start && !a.start.some(v => v.von === k.von && v.nach === k.nach) ? 'checked' : ''}>
              ${esc(modell.pinNamen(k.von) + ' → ' + modell.pinNamen(k.nach))}</label>`).join('')}</section>
            <section><h3>Geräte</h3>${geraete().map(id => `<label class="ta-check">
              <input type="checkbox" name="geraet" value="${id}" ${a?.freieBauteile?.includes(id) ? 'checked' : ''}>
              ${esc(id + ' · ' + modell.geraete[id])}</label>`).join('')}</section>
            <section><h3>Beschriftungen</h3>${geraete().map(id => `<label class="ta-check">
              <input type="checkbox" name="beschriftung" value="${id}" ${a?.ohneBeschriftung?.includes(id) ? 'checked' : ''}>
              ${esc(id)} · Beschriftung leeren</label>`).join('')}</section>
          </div>
        </fieldset>
        <fieldset data-assistent hidden><legend>Musterlösung prüfen</legend>
          <details data-startvorschau><summary>Startplan ansehen</summary><div class="ta-startbild"></div></details>
          ${werkstatt.faelleVon(a).length ? `<label class="ta-check"><input type="checkbox" name="behalten" checked>
            Vorhandene Prüffälle übernehmen</label>` : ''}
          <div data-neuer-prueffall>
            <label>Prüfbarer Melder <select name="signal">${modell.signale.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label>
            <label>Erwarteter Zustand <select name="aktiv"><option value="1">Aktiv</option><option value="0">Inaktiv</option></select></label>
            <p>Redion prüft mit den aktuellen Schalterstellungen und der aktuellen Temperatur.</p>
          </div>
        </fieldset>
        <button type="button" data-assistent-zurueck hidden>Vorheriger Schritt</button>
      `, 'Weiter', daten => {
                if (schritt < 2) {
                    schritt++;
                    schrittAnzeigen();
                    return ' ';
                }
                const text = String(daten.get('text') ?? '').trim();
                if (!text) {
                    schritt = 0;
                    schrittAnzeigen();
                    return 'Formuliere die Aufgabenstellung.';
                }
                const fehlende = new Set(daten.getAll('ader').map(String));
                const freieBauteile = daten.getAll('geraet').map(String);
                const ohneBeschriftung = daten.getAll('beschriftung').map(String);
                if (!fehlende.size && !freieBauteile.length && !ohneBeschriftung.length) {
                    schritt = 1;
                    schrittAnzeigen();
                    return 'Wähle mindestens eine Ader, ein Gerät oder eine Beschriftung aus.';
                }
                const prueffaelle = werkstatt.faelleVon(a);
                const neuerFall = { name: 'Funktionsprüfung', signal: String(daten.get('signal') ?? ''),
                    aktiv: daten.get('aktiv') === '1', temperatur, stellungen: { ...stellungen },
                    sekunden: Math.ceil(Math.max(0, ...Object.values(uhren))) };
                const { prueffall: _alt, ohneBeschriftung: _altOhne, ...rest } = a ?? { text: '' };
                const auftrag = { ...rest, text, muster: structuredClone(muster),
                    start: structuredClone(muster.filter(k => !fehlende.has(k.id))), freieBauteile,
                    ...(ohneBeschriftung.length ? { ohneBeschriftung } : {}),
                    prueffaelle: prueffaelle.length && daten.has('behalten') ? prueffaelle : [neuerFall] };
                const neu = { ...projekt, entwurf: { ...e, auftrag } };
                const test = werkstatt.pruefen({ ...neu, adern: auftrag.muster });
                if (!test.bestanden)
                    return 'Musterlösung: ' + test.meldung;
                setzen(neu);
                hinweis = 'Übung und Musterlösung gespeichert.';
                return undefined;
            });
            const zurueck = form.querySelector('[data-assistent-zurueck]');
            const schrittAnzeigen = () => {
                form.querySelectorAll('[data-assistent]').forEach((el, i) => { el.hidden = i !== schritt; });
                zurueck.hidden = schritt === 0;
                form.querySelector('[type="submit"]').textContent = schritt === 2 ? 'Übung speichern' : 'Weiter';
                form.querySelector('.ta-dialog-fehler').textContent = '';
            };
            const vorschau = form.querySelector('[data-startvorschau]');
            vorschau.addEventListener('toggle', () => {
                if (!vorschau.open)
                    return;
                const daten = new FormData(form);
                const fehlen = new Set(daten.getAll('ader').map(String));
                const vorher = projekt;
                const modellVorher = modell;
                try {
                    const freieBauteile = daten.getAll('geraet').map(String);
                    const ohne = daten.getAll('beschriftung').map(String);
                    const pins = new Set(e.teile.filter(t => freieBauteile.includes(t.bmk)).flatMap(t => t.klemmen.map(n => t.id + ':' + n)));
                    projekt = { ...projekt, adern: muster.filter(w => !fehlen.has(w.id) && !pins.has(w.von) && !pins.has(w.nach)),
                        entwurf: { ...e, namen: { ...e.namen, ...Object.fromEntries(ohne.map(id => [id, '?'])) }, lernkopie: true, auftrag: { text: '', freieBauteile } } };
                    const platz = freieBauteile.map(id => {
                        const punkt = projekt.orte[id];
                        return punkt ? `<g class="ta-platzhalter"><rect x="${punkt[0] - 46}" y="${punkt[1] - 22}" width="92" height="44" rx="6" fill="none" stroke="currentColor" stroke-dasharray="5 4"/><text x="${punkt[0]}" y="${punkt[1] + 4}" text-anchor="middle" font-size="11">hier fehlt ein Gerät</text></g>` : '';
                    }).join('');
                    modell = werkstatt.fuerProjekt(projekt);
                    const bild = inAnsicht('stromlauf', () => stromBild('ta-start-raster'));
                    const ende = bild.lastIndexOf('</svg>');
                    vorschau.querySelector('div').innerHTML = ende < 0 ? bild : bild.slice(0, ende) + platz + bild.slice(ende);
                    vorschau.querySelector('div').inert = true;
                }
                finally {
                    projekt = vorher;
                    modell = modellVorher;
                }
            });
            zurueck.addEventListener('click', () => { vorschau.open = false; schritt--; schrittAnzeigen(); });
            const signal = form.querySelector('[name="signal"]');
            const aktiv = form.querySelector('[name="aktiv"]');
            const zustand = () => { aktiv.value = istAn(signal.value) ? '1' : '0'; };
            signal.addEventListener('change', zustand);
            zustand();
            const behalten = form.querySelector('[name="behalten"]');
            const neuerFall = form.querySelector('[data-neuer-prueffall]');
            const prueffallAnzeigen = () => { neuerFall.hidden = !!behalten?.checked; };
            behalten?.addEventListener('change', prueffallAnzeigen);
            prueffallAnzeigen();
        }
        function lernBeschriftungDialog(id) {
            const e = projekt.entwurf;
            if (!e?.lernkopie || e.diagnoseStand || !e.auftrag?.ohneBeschriftung?.includes(id))
                return;
            dialog(id + ' beschriften', `<label>Deine Beschriftung <input name="name" maxlength="45" value="${esc(e.lernBeschriftungen?.[id] ?? '')}"></label>
        <small>Lasse das Feld leer, um deine Antwort zurückzusetzen.</small>`, 'Antwort speichern', daten => {
                const neu = werkstatt.lernBeschriftungSetzen(projekt, id, String(daten.get('name') ?? ''));
                if (!neu)
                    return 'Diese Beschriftung kann nicht gespeichert werden.';
                setzen(neu, 'Lernbeschriftung ' + id);
                hinweis = 'Beschriftung gespeichert. Prüfe die Lösung, wenn du fertig bist.';
                return undefined;
            });
        }
        function lernTeilEinsetzen(id, punkt) {
            const e = projekt.entwurf;
            if (!e || !werkstatt.fehlendeBauteile(projekt).includes(id))
                return;
            const haupt = e.teile.find(t => t.bmk === id);
            if (!haupt)
                return;
            const delta = [punkt[0] - haupt.punkt[0], punkt[1] - haupt.punkt[1]];
            setzen({ ...projekt, entwurf: { ...e, eingesetzt: [...(e.eingesetzt ?? []), id],
                    teile: e.teile.map(t => t.bmk === id ? { ...t, punkt: werkstatt.punktVerschieben(t.punkt, delta) } : t) } });
            lernBauteil = null;
            hinweis = id + ' eingesetzt.';
        }
        function auftragDialog(index = 0) {
            const e = projekt.entwurf;
            if (!e || !bearbeitbar())
                return;
            if (!modell.signale.length) {
                lauftext('Setze zuerst einen Verbraucher oder ein Relais für den Soll-Zustand ein.');
                return;
            }
            const faelle = werkstatt.faelleVon(e.auftrag);
            const alt = faelle[index];
            const eingaben = (prefix, stand) => `
        ${modell.bedienung.length ? `<fieldset><legend>Bedienung bei der Prüfung</legend>${modell.bedienung.map(b => `<label class="ta-check"><input type="checkbox" name="${prefix}stell-${b.id}" ${stand?.stellungen[b.id] ? 'checked' : ''}>
          ${esc(b.name)} · ${b.art === 'taster' ? 'gedrückt' : b.stufen ? 'Stellung 1' : b.art === 'wahl' ? 'Stellung 2' : 'ein'}</label>`).join('')}</fieldset>` : ''}
        ${modell.temperatur ? `<label>Prüftemperatur in °C <input name="${prefix}grad" type="number" min="0" max="100" required value="${stand?.temperatur ?? temperatur}"></label>` : ''}
        <label>Simulierte Prüfzeit in Sekunden <input name="${prefix}zeit" type="number" min="0" max="3600" required value="${stand?.sekunden ?? 0}"></label>`;
            const aufgabenSchritt = (schritt, stand) => `
        <fieldset data-nr="${schritt}"><legend>Vorlauf ${schritt + 1}</legend>
          ${eingaben('schritt-' + schritt + '-', stand)}
          <button type="button" data-schritt-entfernen>Schritt entfernen</button>
        </fieldset>`;
            const form = dialog('Lernaufgabe bearbeiten', `
        <label>Aufgabenstellung <textarea name="text" rows="4" required maxlength="3000">${esc(e.auftrag?.text ?? '')}</textarea></label>
        <label>Name des Prüffalls <input name="name" maxlength="64" value="${esc(alt?.name ?? 'Prüffall ' + (index + 1))}"></label>
        <fieldset><legend>Vorlauf für Tastimpulse und Zeitabläufe</legend>
          <div data-schritte>${(alt?.schritte ?? []).map((s, i) => aufgabenSchritt(i, s)).join('')}</div>
          <button type="button" data-schritt-neu>Vorlaufschritt hinzufügen</button>
        </fieldset>
        <div class="ta-form-zeile"><label>Zu prüfender Melder
          <select name="signal" aria-label="Zu prüfender Melder">${modell.signale.map(s => `<option value="${s.id}"
          ${alt?.signal === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
          <label>Erwarteter Zustand <select name="aktiv" aria-label="Erwarteter Zustand">
            <option value="1">Aktiv</option><option value="0" ${alt?.aktiv === false ? 'selected' : ''}>Inaktiv</option></select></label></div>
        ${modell.teile.some(t => t.katalog === 'motorbrett') ? `<label>Erwartete Motorbrücken
          <select name="bruecken"><option value="">Beliebig</option>
            <option ${alt?.bruecken === 'Stern' ? 'selected' : ''}>Stern</option>
            <option ${alt?.bruecken === 'Dreieck' ? 'selected' : ''}>Dreieck</option></select>
          </label>` : ''}
        ${eingaben('', alt)}
      `, 'Aufgabe speichern', daten => {
                const text = String(daten.get('text') ?? '').trim();
                const signal = String(daten.get('signal') ?? '');
                if (!text || !modell.signale.some(s => s.id === signal))
                    return 'Ergänze die Aufgabenstellung und wähle einen Melder.';
                const schritt = (prefix) => ({
                    temperatur: Number(daten.get(prefix + 'grad') ?? 20),
                    sekunden: Number(daten.get(prefix + 'zeit') ?? 0),
                    stellungen: Object.fromEntries(modell.bedienung.map(b => [b.id, Number(daten.has(prefix + 'stell-' + b.id))]))
                });
                const schritte = Array.from(form.querySelectorAll('[data-nr]'))
                    .map(feld => schritt('schritt-' + feld.dataset.nr + '-'));
                const prueffaelle = [...faelle];
                const bruecken = daten.get('bruecken');
                const motor = modell.teile.some(t => t.id === signal && t.katalog === 'motorbrett');
                prueffaelle[index] = { ...schritt(''), name: String(daten.get('name') ?? '').trim(),
                    signal, aktiv: daten.get('aktiv') === '1', schritte,
                    ...(motor && (bruecken === 'Stern' || bruecken === 'Dreieck') ? { bruecken } : {}) };
                const { prueffall: _alt, ...rest } = e.auftrag ?? {};
                schreiben({ ...e, auftrag: { ...rest, text, prueffaelle } });
                return undefined;
            });
            const liste = form.querySelector('[data-schritte]');
            const hinzufuegen = form.querySelector('[data-schritt-neu]');
            let nummer = alt?.schritte?.length ?? 0;
            hinzufuegen.disabled = liste.children.length >= 20;
            hinzufuegen.addEventListener('click', () => {
                liste.insertAdjacentHTML('beforeend', aufgabenSchritt(nummer++));
                hinzufuegen.disabled = liste.children.length >= 20;
            });
            liste.addEventListener('click', event => {
                if (!(event.target instanceof Element))
                    return;
                event.target.closest('[data-schritt-entfernen]')?.closest('[data-nr]')?.remove();
                hinzufuegen.disabled = liste.children.length >= 20;
            });
        }
        function fehlersucheDialog() {
            const e = projekt.entwurf;
            if (!e || !bearbeitbar())
                return;
            const adern = projekt.adern.filter(a => a.nach !== null);
            if (!adern.length) {
                lauftext('Verdrahte zuerst mindestens eine Ader für die Fehlersuche.');
                return;
            }
            const alt = e.auftrag?.fehlersuche;
            const optionen = [...modell.pinTeile.keys(), ...Object.keys(modell.knoten)];
            const klemmen = (aktiv) => optionen.map(pin => `<option value="${esc(pin)}" ${pin === aktiv ? 'selected' : ''}>${esc(modell.pinNamen(pin))}</option>`).join('');
            const block = (i, s) => `
        <fieldset data-messfolge="${i}"><legend>Messschritt ${i + 1}</legend>
          <label>Messart <select name="art-${i}"><option value="messen">Spannung</option>
            <option value="durchgang" ${s?.art === 'durchgang' ? 'selected' : ''}>Durchgang</option></select></label>
          <div class="ta-form-zeile">
            <label>Erste Messklemme <select name="von-${i}">${klemmen(s?.von)}</select></label>
            <label>Zweite Messklemme <select name="nach-${i}">${klemmen(s?.nach ?? optionen[1])}</select></label>
          </div>
          <label>Hinweis für Lernende <input name="hinweis-${i}" maxlength="150" value="${esc(s?.hinweis ?? '')}"></label>
          <button type="button" data-messung-entfernen>Messschritt entfernen</button>
        </fieldset>`;
            const artAktiv = alt?.art ?? 'unterbrochen';
            const adernOptionen = (aktiv) => adern.map(a => `<option value="${a.id}" ${a.id === aktiv ? 'selected' : ''}>${esc(aderName(a))}</option>`).join('');
            const kontaktOptionen = (aktiv) => werkstatt.kontaktPins(projekt).map(pin => `<option value="${esc(pin)}" ${pin === aktiv ? 'selected' : ''}>${esc(modell.pinNamen(pin))}</option>`).join('');
            const form = dialog('Fehlersuche bearbeiten', `
        <label>Aufgabenstellung <textarea name="text" rows="3" maxlength="1000">${esc(alt?.text ?? '')}</textarea></label>
        <label>Fehlerart <select name="art">
          <option value="unterbrochen" ${artAktiv === 'unterbrochen' ? 'selected' : ''}>Unterbrochene Ader</option>
          <option value="vertauscht" ${artAktiv === 'vertauscht' ? 'selected' : ''}>Vertauschte Klemmen</option>
          <option value="kontakt" ${artAktiv === 'kontakt' ? 'selected' : ''}>Defekter Kontakt</option></select></label>
        <label data-fehler-feld="unterbrochen vertauscht">Betroffene Ader <select name="ader">${adernOptionen(alt?.ader)}</select></label>
        <label data-fehler-feld="vertauscht">Zweite vertauschte Ader <select name="tausch">${adernOptionen(alt?.tausch?.[1])}</select></label>
        <label data-fehler-feld="kontakt">Kontakt, der nie schliesst <select name="kontakt">${kontaktOptionen(alt?.kontakt)}</select></label>
        <label data-fehler-feld="kontakt">Ader am Kontakt <select name="kontakt-ader">${adernOptionen(alt?.ader)}</select></label>
        <div data-messfolge-liste>${(alt?.schritte ?? [undefined]).map((s, i) => block(i, s)).join('')}</div>
        <button type="button" data-messung-neu>Messschritt hinzufügen</button>`, 'Fehlersuche speichern', daten => {
                const art = String(daten.get('art') ?? 'unterbrochen');
                if (art !== 'unterbrochen' && art !== 'vertauscht' && art !== 'kontakt')
                    return 'Wähle eine Fehlerart.';
                const adr = String(daten.get(art === 'kontakt' ? 'kontakt-ader' : 'ader') ?? '');
                const zweite = String(daten.get('tausch') ?? '');
                const kontakt = String(daten.get('kontakt') ?? '');
                if (art === 'kontakt' && !projekt.adern.some(a => a.id === adr && (a.von === kontakt || a.nach === kontakt)))
                    return 'Wähle die Ader, die an diesem Kontakt liegt.';
                if (art === 'vertauscht' && (!zweite || zweite === adr))
                    return 'Wähle zwei verschiedene Adern für die Vertauschung.';
                if (art === 'kontakt' && !kontakt)
                    return 'Wähle den Kontakt, der nie schliesst.';
                const schritte = [...form.querySelectorAll('[data-messfolge]')].map(feld => {
                    const i = feld.dataset.messfolge;
                    return {
                        art: daten.get('art-' + i) === 'durchgang' ? 'durchgang' : 'messen',
                        von: String(daten.get('von-' + i) ?? ''), nach: String(daten.get('nach-' + i) ?? ''),
                        hinweis: String(daten.get('hinweis-' + i) ?? '').trim()
                    };
                });
                if (!schritte.length || schritte.some(s => s.von === s.nach))
                    return 'Lege mindestens einen Messschritt mit zwei verschiedenen Klemmen an.';
                schreiben({ ...e, auftrag: { ...(e.auftrag ?? { text: '' }), fehlersuche: {
                            ader: adr, schritte, text: String(daten.get('text') ?? '').trim(), adern: structuredClone(projekt.adern),
                            art,
                            ...(art === 'vertauscht' ? { tausch: [adr, zweite] } : {}),
                            ...(art === 'kontakt' ? { kontakt } : {})
                        } } });
                hinweis = 'Fehlersuche gespeichert. Öffne eine Lernkopie, um sie durchzuspielen.';
                return undefined;
            });
            const artFeld = form.querySelector('select[name="art"]');
            const artFelderZeigen = () => form.querySelectorAll('[data-fehler-feld]').forEach(feld => {
                feld.hidden = !feld.dataset.fehlerFeld.split(' ').includes(artFeld.value);
            });
            artFeld.addEventListener('change', artFelderZeigen);
            artFelderZeigen();
            const liste = form.querySelector('[data-messfolge-liste]');
            const neu = form.querySelector('[data-messung-neu]');
            let n = alt?.schritte.length ?? 1;
            neu.disabled = liste.children.length >= 10;
            neu.addEventListener('click', () => {
                liste.insertAdjacentHTML('beforeend', block(n++));
                neu.disabled = liste.children.length >= 10;
            });
            liste.addEventListener('click', event => {
                if (!(event.target instanceof Element))
                    return;
                event.target.closest('[data-messung-entfernen]')?.closest('[data-messfolge]')?.remove();
                neu.disabled = liste.children.length >= 10;
            });
        }
        const aderName = (a) => 'Ader ' + a.id.slice(1) + ' · ' + modell.pinNamen(a.von)
            + (a.nach ? ' → ' + modell.pinNamen(a.nach) : '');
        function messungProtokollieren() {
            if (!ersterPin || !zweiterPin || modus === 'verdrahten') {
                hinweis = 'Wähle die Messart und setze beide Messspitzen.';
                return;
            }
            if (modus === 'durchgang' && versorgt) {
                hinweis = 'Schalte für die Durchgangsprüfung die Versorgung aus.';
                return;
            }
            if (modus === 'messen' && !versorgt) {
                hinweis = 'Schalte für diese Spannungsmessung die Versorgung ein.';
                return;
            }
            const messwert = modus === 'messen' ? modell.spannung(projekt, ergebnis, ersterPin, zweiterPin)
                : modell.durchgang(projekt, ergebnis, ersterPin, zweiterPin);
            const neu = messwert === null ? null : werkstatt.diagnoseMessung(projekt, modus, ersterPin, zweiterPin, messwert);
            if (!neu) {
                hinweis = 'Messart oder Messklemmen passen noch nicht zu diesem Schritt.';
                return;
            }
            setzen(neu);
            hinweis = 'Messung protokolliert.';
        }
        function diagnoseAbgeben() {
            const e = projekt.entwurf, fall = werkstatt.fehlerAktiv(projekt);
            if (!e?.diagnoseStand || !fall || e.diagnoseStand.messungen.length !== fall.schritte.length)
                return;
            const art = fall.art ?? 'unterbrochen';
            const frage = art === 'kontakt' ? 'Welcher Kontakt schliesst nie?'
                : art === 'vertauscht' ? 'Welche Ader ist vertauscht?' : 'Welche Ader ist unterbrochen?';
            const optionen = art === 'kontakt'
                ? werkstatt.kontaktPins(projekt).map(pin => `<option value="${esc(pin)}" ${pin === e.diagnoseStand?.vermutung ? 'selected' : ''}>${esc(modell.pinNamen(pin))}</option>`)
                : projekt.adern.filter(a => a.nach).map(a => `<option value="${a.id}" ${a.id === e.diagnoseStand?.vermutung ? 'selected' : ''}>${esc(aderName(a))}</option>`);
            dialog('Diagnose abgeben', `
        <label>${frage} <select name="ader">${optionen.join('')}</select></label>
      `, 'Diagnose prüfen', daten => {
                const vermutung = String(daten.get('ader') ?? '');
                schreiben({ ...e, diagnoseStand: { ...e.diagnoseStand, vermutung } });
                hinweis = werkstatt.fehlerStellen(fall).includes(vermutung) ? 'Die Diagnose stimmt. Das Messprotokoll bleibt in der Lernkopie.'
                    : art === 'unterbrochen' ? 'Diese Ader ist nicht unterbrochen. Vergleiche deine Messungen und prüfe erneut.'
                        : 'Das ist nicht die Fehlerstelle. Vergleiche deine Messungen und prüfe erneut.';
            });
        }
        function diagnoseLeiste() {
            const fall = werkstatt.fehlerAktiv(projekt);
            const d = projekt.entwurf?.diagnoseStand;
            if (!fall || !d)
                return '';
            const offen = fall.schritte[d.messungen.length];
            return `<h2>Fehlersuche</h2>
        ${fall.text ? `<p>${esc(fall.text)}</p>` : ''}
        <ol class="ta-pruefbericht">${fall.schritte.map((s, i) => {
                const messwert = d.messungen[i];
                const name = s.art === 'durchgang' ? 'Durchgang' : 'Spannung';
                if (messwert === undefined)
                    return i === d.messungen.length
                        ? `<li><b>${name}</b> · ${esc(s.hinweis || (modell.pinNamen(s.von) + ' → ' + modell.pinNamen(s.nach)))}</li>`
                        : '<li>Nach dem vorherigen Messschritt</li>';
                return `<li><b>${name}</b> · ${esc(modell.pinNamen(s.von))} ↔ ${esc(modell.pinNamen(s.nach))}
            · ${typeof messwert === 'boolean' ? (messwert ? 'Durchgang' : 'Unterbrochen') : wert(messwert, 'V')}</li>`;
            }).join('')}</ol>
        <div class="ta-reihe">${offen ? aktion('messung-protokoll', 'Messung protokollieren')
                : aktion('diagnose-abgeben', 'Diagnose abgeben')}
          ${aktion('fehler-hinweis', fehlerHinweis ? 'Hinweis ausblenden' : 'Hinweis im Plan zeigen', fall.ader, `aria-pressed="${!!fehlerHinweis}"`)}
        </div>
        ${d.vermutung === fall.ader ? aktion('reparatur', 'Ader in einer Kopie reparieren') : ''}
        ${d.vermutung ? `<p>${d.vermutung === fall.ader ? 'Diagnose richtig' : 'Diagnose noch offen'} · Ader ${d.vermutung.slice(1)}</p>` : ''}`;
        }
        function autorHtml() {
            const e = projekt.entwurf;
            if (!e)
                return '';
            if (werkstatt.fehlerAktiv(projekt))
                return diagnoseLeiste();
            const verbindungen = (pruefbericht?.verbindungen ?? []).map(z => `<li class="ta-verbindung"><b>${esc(z)}</b></li>`).join('');
            const bericht = pruefbericht && (pruefbericht.ergebnisse.length || verbindungen) ? `<ul class="ta-pruefbericht">${verbindungen}${pruefbericht.ergebnisse.map(f => `<li><b>${esc(f.name)}</b> · ${f.bestanden ? 'Erfüllt' : 'Offen'} · ${esc(f.meldung)}
          ${'hinweisPin' in f && f.hinweisPin ? aktion('lern-hinweis', 'Klemme zeigen', f.hinweisPin) : ''}</li>`).join('')}</ul>` : '';
            if (e.lernkopie) {
                const fehlend = werkstatt.fehlendeBauteile(projekt);
                const zuBeschriften = e.auftrag?.ohneBeschriftung ?? [];
                const antworten = zuBeschriften.map(id => {
                    const antwort = e.lernBeschriftungen?.[id] ?? '';
                    const bewertung = pruefbericht?.beschriftungen.find(b => b.id === id);
                    return `<li><b>${esc(id)}</b> · ${esc(antwort || 'Noch keine Antwort')}
            ${bewertung ? ' · ' + esc(bewertung.meldung) : ''}
            ${aktion('lern-beschriftung', 'Beschriftung eingeben', id, `aria-label="${esc(id + ' beschriften')}"`)}</li>`;
                }).join('');
                return `<div class="ta-reihe">${aktion('loesung-pruefen', 'Lösung prüfen')}
          ${lernvorschau ? aktion('lern-zurueck', 'Vorschau beenden') : ''}</div>
          ${fehlend.length ? `<h2>Bauteile einsetzen</h2><div class="ta-reihe">${fehlend.map(id => aktion('lern-teil', esc(id + ' · ' + modell.geraete[id]), id, `aria-pressed="${lernBauteil === id}"`)).join('')}</div>` : ''}
          ${zuBeschriften.length ? `<h2>Geräte beschriften · ${zuBeschriften.filter(id => !!e.lernBeschriftungen?.[id]).length}/${zuBeschriften.length}</h2><ul class="ta-kabelliste">${antworten}</ul>` : ''}
          ${bericht}`;
            }
            const a = e.auftrag;
            const faelle = werkstatt.faelleVon(a);
            const stand = [a?.text ? 'Aufgabe' : '', a?.muster ? 'Musterlösung' : '', a?.start ? 'Startverdrahtung' : ''].filter(Boolean);
            return `<h2>Lernaufgaben</h2><div class="ta-reihe">
        ${aktion('lern-assistent', 'Übung erstellen')}
        ${a?.muster && a?.start && faelle.length ? aktion('lern-vorschau', 'Als Lernende testen')
                + aktion('aufgabe-drucken', 'Aufgabenblatt als PDF') + aktion('loesung-drucken', 'Musterlösung als PDF') + aktion('blatt-a4', 'Übungsblatt A4 quer') + aktion('muster-a4', 'Musterblatt A4 quer') : ''}
        ${aktion('aufgabe-bearbeiten', 'Lernaufgabe bearbeiten')}
        ${aktion('fehler-bearbeiten', 'Fehlersuche bearbeiten')}
        ${a?.fehlersuche ? aktion('fehler-kopie', 'Fehlersuche als Lernkopie öffnen') : ''}
        ${aktion('muster-speichern', 'Als Musterlösung übernehmen')}${aktion('start-speichern', 'Als Startverdrahtung übernehmen')}
        ${aktion('lernkopie', 'Lernkopie erstellen', '', a?.muster && a?.start && faelle.length ? '' : 'disabled')}
        ${a?.muster ? aktion('muster-laden', 'Musterlösung laden') : ''}
        ${a?.start ? aktion('start-laden', 'Startverdrahtung laden') : ''}
        ${stand.length ? `<span>Gespeichert: ${stand.join(', ')}</span>` : ''}
      </div>
      ${faelle.length ? `<div class="ta-reihe ta-faelle">
        ${faelle.map((f, i) => aktion('prueffall-bearbeiten', esc(f.name || 'Prüffall ' + (i + 1)), String(i))).join('')}
        ${aktion('prueffall-neu', 'Prüffall hinzufügen', '', faelle.length >= 20 ? 'disabled' : '')}
        ${aktion('loesung-pruefen', 'Aktuelle Verdrahtung prüfen')}
      </div>` : ''}${bericht}`;
        }
        function speichern() {
            if (lernvorschau)
                return;
            const kopie = structuredClone(projekt);
            projekte = projekte.filter(p => p.id !== kopie.id).concat(kopie);
            zuletztMerken(kopie);
            const kopieJson = JSON.stringify(kopie);
            void Store.metaListeAendern(speicher, (liste) => liste.filter(p => !werkstatt.istProjekt(p) || p.id !== kopie.id).concat(kopie)).then(() => {
                gesichertJson = kopieJson;
                notsicherungMarkieren();
            }).catch(() => {
                hinweis = 'Die Änderungen konnten nicht dauerhaft gespeichert werden.';
                if (wurzel.isConnected)
                    ui('.ta-meldung').textContent = hinweis;
            });
        }
        let gesichertJson = '';
        let notsicherungOffen = false;
        let notsicherungTimer = 0;
        function notsicherungPlanen() {
            if (lernvorschau)
                return;
            notsicherungOffen = true;
            window.clearTimeout(notsicherungTimer);
            notsicherungTimer = window.setTimeout(notsichernJetzt, 800);
        }
        function notsichernJetzt() {
            window.clearTimeout(notsicherungTimer);
            if (!notsicherungOffen || lernvorschau)
                return;
            try {
                const aktuell = JSON.stringify(projekt);
                Store.setMeta(speicherNotsicherung, {
                    id: projekt.id, zeit: new Date().toISOString(), projekt: structuredClone(projekt),
                    uebernommen: aktuell === gesichertJson
                });
                notsicherungOffen = false;
            }
            catch {
                hinweis = 'Die Notsicherung konnte nicht geschrieben werden.';
                if (wurzel.isConnected)
                    ui('.ta-meldung').textContent = hinweis;
            }
        }
        function notsicherungMarkieren() {
            const n = notsicherungLesen();
            if (!n || n === 'ungueltig' || n.uebernommen || n.id !== projekt.id)
                return;
            const aktuell = JSON.stringify(projekt);
            if (aktuell !== gesichertJson || JSON.stringify(n.projekt) !== aktuell)
                return;
            Store.setMeta(speicherNotsicherung, { ...n, uebernommen: true });
        }
        function notsicherungAnbieten() {
            const n = notsicherungLesen();
            if (n === null)
                return;
            if (n === 'ungueltig') {
                balkenZeigen('<p>Die Notsicherung ist nicht lesbar. Sie wurde nicht geladen und nicht gelöscht.</p>');
                return;
            }
            if (n.uebernommen || n.id !== projekt.id)
                return;
            if (JSON.stringify(n.projekt) === JSON.stringify(projekt))
                return;
            const zeit = new Date(n.zeit).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
            const balken = balkenZeigen(`<p>Ungesicherte Änderungen von ${esc(zeit)} gefunden.</p>
        <div class="ta-reihe"><button type="button" data-notsicherung="wiederherstellen">Wiederherstellen</button>
        <button type="button" data-notsicherung="verwerfen">Verwerfen</button></div>`);
            balken.querySelector('[data-notsicherung=wiederherstellen]').addEventListener('click', () => {
                balken.remove();
                setzen(structuredClone(n.projekt), 'Notsicherung wiederhergestellt');
                aktualisieren();
            });
            balken.querySelector('[data-notsicherung=verwerfen]').addEventListener('click', () => {
                dialog('Notsicherung verwerfen?', `<p>Die ungesicherten Änderungen von ${esc(zeit)} werden gelöscht. Danach gibt es keinen Weg zurück.</p>`, 'Verwerfen', () => {
                    try {
                        Store.setMeta(speicherNotsicherung, null);
                    }
                    catch {
                        return 'Die Notsicherung konnte nicht gelöscht werden.';
                    }
                    balken.remove();
                    return undefined;
                });
            });
        }
        function balkenZeigen(inhalt) {
            const balken = document.createElement('div');
            balken.className = 'ta-notsicherung';
            balken.setAttribute('role', 'status');
            balken.innerHTML = inhalt;
            wurzel.prepend(balken);
            return balken;
        }
        function zuletztMerken(p) {
            if (lernvorschau || !p.entwurf)
                return;
            const ids = Store.getMeta(speicherZuletzt, []);
            const alt = Array.isArray(ids) ? ids.filter(id => typeof id === 'string' && id !== p.id) : [];
            if (!Array.isArray(ids) || ids[0] !== p.id)
                Store.setMeta(speicherZuletzt, [p.id, ...alt.slice(0, 4)]);
        }
        function standWechseln(naechstes) {
            pruefbericht = null;
            const strukturGeaendert = naechstes.entwurf !== projekt.entwurf;
            projekt = { ...naechstes, letzteAdernummer: Math.max(werkstatt.aderHochstand(projekt), werkstatt.aderHochstand(naechstes)) };
            if (aderGruppe.size) {
                const vorhanden = new Set(projekt.adern.map(a => a.id));
                for (const id of aderGruppe)
                    if (!vorhanden.has(id))
                        aderGruppe.delete(id);
            }
            if (strukturGeaendert) {
                modell = werkstatt.fuerProjekt(projekt);
                audio.melderStoppen();
                const bedienbar = new Set(modell.bedienung.map(b => b.id));
                for (const [id, timer] of tastTimer) {
                    if (bedienbar.has(id))
                        continue;
                    window.clearTimeout(timer);
                    tastTimer.delete(id);
                }
                stellungen = Object.fromEntries(Object.entries(stellungen).filter(([id]) => bedienbar.has(id)));
                const spulen = new Set(modell.teile.filter(t => t.zeichen.startsWith('spule')).map(t => t.bmk));
                uhren = Object.fromEntries(Object.entries(uhren).filter(([id]) => spulen.has(id) || id.startsWith('schutz:')));
                if (auswahl && !modell.istGeraet(auswahl))
                    auswahl = teilAuswahl = null;
                if (teilAuswahl && !modell.teile.some(t => t.id === teilAuswahl))
                    teilAuswahl = null;
            }
            if (fehlerfall) {
                const liegt = modell.teile.some(t => t.id === fehlerfall.schutz);
                fehlerfall = liegt ? fehlerfall : null;
                fehlerAdern = fehlerfall ? modell.fehlerStromkreis(projekt, ergebnis, fehlerfall) : new Set();
            }
            speichern();
        }
        function setzen(naechstes, text = 'Änderung') {
            if (!werkstatt.istProjekt(naechstes)) {
                hinweis = 'Diese Änderung enthält ungültige Bauteildaten.';
                return;
            }
            rueck.push({ stand: projekt, text });
            if (rueck.length > 60)
                rueck.shift();
            vor = [];
            standWechseln(naechstes);
            notsicherungPlanen();
        }
        function verlaufSchritt(zurueck) {
            const alt = (zurueck ? rueck : vor).pop();
            if (!alt)
                return false;
            (zurueck ? vor : rueck).push({ stand: projekt, text: alt.text });
            standWechseln(alt.stand);
            notsicherungPlanen();
            ersterPin = zweiterPin = offen = markiert = null;
            hinweis = (zurueck ? 'Rückgängig: ' : 'Wiederholt: ') + alt.text;
            return true;
        }
        function tonAktualisieren() {
            for (const { id, art } of modell.signale) {
                if (art === 'hupe' || art === 'summer' || art === 'glocke' || art === 'motor')
                    audio.melder(id, art, istAn(id));
            }
        }
        function tonDialog() {
            const vorher = tonkanaele.map(kanal => audio.pegel(kanal));
            let gespeichert = false;
            const form = dialog('Lautstärken', tonkanaele.map(kanal => `<label>${TemperaturalarmTon.kanaele[kanal]}
        <input name="${kanal}" type="range" min="0" max="100" value="${audio.pegel(kanal)}">
      </label>`).join(''), 'Lautstärken speichern', daten => {
                const values = Object.fromEntries(tonkanaele.map(kanal => [kanal, audio.pegel(kanal, Number(daten.get(kanal)))]));
                Store.setMeta(speicherTon, values);
                gespeichert = true;
            });
            form.addEventListener('input', e => {
                if (e.target instanceof HTMLInputElement) {
                    const kanal = tonkanaele.find(k => k === e.target.name);
                    if (kanal)
                        audio.pegel(kanal, e.target.valueAsNumber);
                }
            });
            form.closest('dialog')?.addEventListener('close', () => {
                if (!gespeichert)
                    tonkanaele.forEach((kanal, i) => audio.pegel(kanal, vorher[i]));
            });
        }
        function neuRechnen(delta = 0) {
            const relais = modell.signale.filter(a => a.art === 'relais');
            const vorher = new Map(relais.map(({ id }) => [id, relay(id)]));
            const spulenVorher = ergebnis.spulen;
            const kontakteVorher = new Map(modell.kontakte(ergebnis).map(k => [k.von + '|' + k.nach, k.zu]));
            const lasten = modell.signale.filter(s => s.art !== 'relais');
            const lastenVorher = new Map(lasten.map(s => [s.id, istAn(s.id)]));
            const letzterStand = ergebnis.ok && ergebnis.konvergiert !== false ? ergebnis.spulen : {};
            const vorherAusgeloest = !!fehlerfall && !!schutz[fehlerfall.schutz];
            const stand = modell.takt(projekt, temperatur, stellungen, letzterStand, uhren, delta, versorgt, schutz, fehlerfall?.art === 'ueberlast' ? [fehlerfall.schutz] : []);
            schutz = stand.schutz;
            if (fehlerfall && !vorherAusgeloest && schutz[fehlerfall.schutz]) {
                const bmk = modell.teile.find(t => t.id === fehlerfall.schutz)?.bmk ?? fehlerfall.schutz;
                hinweis = bmk + ' hat ausgelöst: ' + fehlerfall.name + '.';
            }
            uhren = stand.uhren;
            ergebnis = stand.ergebnis;
            stroeme = modell.aderstroeme(projekt, ergebnis);
            spannungsAdern = modell.adernMitPotential(projekt, ergebnis);
            const an = Object.fromEntries([...modell.bedienung.map(b => [b.id, !!stellungen[b.id]]),
                ...modell.signale.map(s => [s.id, s.art === 'relais' ? relay(s.id) : istAn(s.id)])]);
            if (!zeitspur.length || JSON.stringify(zeitspur.at(-1).an) !== JSON.stringify(an)) {
                zeitspur.push({ t: spurZeit(), an });
                if (zeitspur.length > 160)
                    zeitspur.shift();
            }
            if (ergebnis.ok && ergebnis.konvergiert !== false) {
                const ereignisse = relais.filter(s => !!spulenVorher[s.id] !== !!ergebnis.spulen[s.id])
                    .map(s => s.id + ' · Spule ' + (ergebnis.spulen[s.id] ? 'angezogen' : 'abgefallen'));
                for (const k of modell.kontakte(ergebnis)) {
                    if (kontakteVorher.get(k.von + '|' + k.nach) === k.zu)
                        continue;
                    ereignisse.push(modell.pinNamen(k.von) + ' ↔ ' + modell.pinNamen(k.nach) + (k.zu ? ' geschlossen' : ' offen'));
                }
                for (const s of lasten) {
                    if (lastenVorher.get(s.id) === istAn(s.id))
                        continue;
                    ereignisse.push(s.name + (istAn(s.id) ? (s.art === 'lampe' ? ' leuchtet' : s.art === 'motor' ? ' läuft' : ' ertönt') : ' aus'));
                }
                if (ereignisse.length)
                    schaltfolge = [{ t: spurZeit(), texte: ereignisse }, ...schaltfolge].slice(0, 8);
            }
            if (modell.zeitAngaben.some(([id]) => vorher.get(id) !== relay(id)))
                letzterTakt = performance.now();
            for (const { id } of relais) {
                const an = relay(id);
                if (vorher.get(id) === an)
                    continue;
                const klang = modell.teile.some(t => t.id === id && t.katalog === 'schuetz') ? 'schuetz' : 'relais';
                if (ton)
                    audio.impuls(klang, an ? 'an' : 'aus');
                else if (tonStart)
                    void tonStart.then(bereit => {
                        if (bereit && ton && wurzel.isConnected)
                            audio.impuls(klang, an ? 'an' : 'aus');
                    });
            }
            if (ton)
                tonAktualisieren();
        }
        function tonStarten() {
            if (!tonStart)
                tonStart = audio.start().then(() => {
                    if (!wurzel.isConnected || stumm) {
                        audio.stopp();
                        return false;
                    }
                    ton = true;
                    tonAktualisieren();
                    aktualisieren(false);
                    return true;
                }).catch(() => {
                    if (wurzel.isConnected)
                        lauftext('Ton ist in dieser Umgebung nicht verfügbar.');
                    return false;
                }).finally(() => { tonStart = null; });
            return tonStart;
        }
        function schalterKlang(art, an, rasten) {
            if (stumm)
                return;
            const wahlschalter = art === 'wahl' && rasten !== undefined;
            const typ = art === 'taster' ? 'taster' : wahlschalter ? 'wahl' : 'wippe';
            const phase = art === 'taster' ? (an ? 'druck' : 'los') : (an ? 'an' : 'aus');
            if (ton)
                audio.impuls(typ, phase, rasten);
            else
                void tonStarten().then(bereit => {
                    if (bereit && ton && wurzel.isConnected)
                        audio.impuls(typ, phase, rasten);
                });
        }
        function bedienen(id) {
            const bedienung = modell.bedienung.find(b => b.id === id);
            if (!bedienung || (bedienung.art === 'taster' && tastTimer.has(id)))
                return;
            const alt = stellungen[id] ?? 0;
            stellungen[id] = bedienung.stufen ? (alt + 1) % bedienung.stufen : alt ? 0 : 1;
            schalterKlang(bedienung.art, !!stellungen[id], bedienung.stufen ? Math.abs(stellungen[id] - alt) : undefined);
            aktualisieren();
            if (bedienung.art !== 'taster')
                return;
            tastTimer.set(id, window.setTimeout(() => {
                tastTimer.delete(id);
                stellungen[id] = 0;
                schalterKlang('taster', false);
                if (wurzel.isConnected)
                    aktualisieren();
            }, aufgabe === 'alarm' ? 160 : 650));
        }
        function simulationStoppen() {
            for (const timer of tastTimer.values())
                window.clearTimeout(timer);
            tastTimer.clear();
            rotoren.clear();
            if (gehalten)
                stellungen[gehalten.id] = 0;
            gehalten = null;
            audio.melderStoppen();
        }
        function geraetSichtbarIn(sicht, id) {
            if (sicht === 'verdrahtung')
                return projekt.adern.some(a => [a.von, a.nach ?? a.ziel].some(p => modell.pinTeile.get(p)?.bmk === id));
            return geraete().includes(id);
        }
        function aderSichtbarIn(sicht, id) {
            if (!projekt.adern.some(a => a.id === id) || sicht === 'grundriss')
                return false;
            if (sicht === 'installation')
                return projekt.kabel.some(k => kabelAdern(k).some(a => a.id === id));
            return true;
        }
        function auswahlNachAnsichtswechsel() {
            const geraetDa = !auswahl || geraetSichtbarIn(ansicht, auswahl);
            const aderDa = !markiert || aderSichtbarIn(ansicht, markiert);
            if (!geraetDa && auswahl)
                hinweis = `${auswahl} ist in dieser Ansicht nicht dargestellt.`;
            else if (!aderDa && markiert)
                hinweis = `Ader ${markiert.slice(1)} ist in dieser Ansicht nicht dargestellt.`;
            sichtZiel = auswahl && geraetDa && ansicht !== 'verdrahtung' ? `[data-aktion="geraet"][data-id="${auswahl}"]`
                : markiert && aderDa ? (ansicht === 'verdrahtung' ? `tr[data-ader="${markiert}"]` : `[data-aktion="ader"][data-id="${markiert}"]`)
                    : null;
        }
        function perspektive(next) {
            if (next !== ansicht) {
                const bild = ui('.ta-bild');
                sichtFokus.set(ansicht, [bild.scrollLeft, bild.scrollTop]);
                sichtWiederherstellen = sichtFokus.get(next) ?? [0, 0];
            }
            if (ansicht !== next) {
                ecken = [];
                aderGruppe.clear();
                aderAuswahlAktiv = false;
                planBedienen = false;
                if (vergleich === next)
                    vergleich = ansicht === 'verdrahtung' ? 'stromlauf' : ansicht;
                gruppe.clear();
                gruppenmodus = false;
                panoramamodus = false;
            }
            ansicht = next;
            if (next === 'grundriss' || next === 'installation')
                stromzange = false;
            palettenTeil = null;
            zielPin = null;
            platzieren = false;
            knotenEin = false;
            knickEinfuegen = false;
            zeichenwerkzeug = linienStart = null;
            weg = null;
        }
        function schalten(p) {
            simulationStoppen();
            planBedienen = false;
            stromwegZiel = null;
            projekt = p;
            schaltfolge = [];
            ecken = [];
            vergleichPin = null;
            aderGruppe.clear();
            zeitspur = [];
            zeitBasis = performance.now();
            zeitVersatz = 0;
            messspitze = null;
            stromzange = false;
            zangenAder = null;
            zangenVerlauf = [];
            messprotokollOffen = false;
            leiterFilter = null;
            kabelWahl = null;
            aderAuswahlAktiv = false;
            aderGruppe.clear();
            zuletztMerken(p);
            sichtFokus.clear();
            sichtWiederherstellen = [0, 0];
            versorgt = true;
            pausiert = false;
            fehlerHinweis = null;
            palettenTeil = null;
            zielPin = null;
            letzterSymbolklick = null;
            gruppe.clear();
            gruppenmodus = false;
            gruppengeste = null;
            inspektorOffen = false;
            lernBauteil = lernMarkierung = null;
            modus = werkstatt.fehlerAktiv(p) ? 'messen' : 'verdrahten';
            stromzange = false;
            pruefbericht = null;
            aufgabe = werkstatt.aufgabeVon(p);
            modell = werkstatt.fuerProjekt(p);
            stellungen = {};
            uhren = {};
            schutz = {};
            letzterTakt = performance.now();
            temperatur = 20;
            auswahl = teilAuswahl = null;
            knotenEin = false;
            markiert = offen = ersterPin = zweiterPin = null;
            weg = null;
            platzieren = false;
            rueck = [];
            vor = [];
            ergebnis = modell.takt(p, temperatur, stellungen, {}, {}).ergebnis;
        }
        function pinKlick(pin) {
            if (stromzange) {
                hinweis = 'Wähle die Ader für die Stromzange direkt auf dem Plan.';
                return;
            }
            if (!modell.istPin(pin))
                return;
            vergleichPin = pin;
            const teil = modell.pinTeile.get(pin);
            if (teil && !geraete().includes(teil.bmk))
                return;
            auswahl = teil?.bmk ?? null;
            teilAuswahl = teil?.id ?? null;
            if (modus !== 'verdrahten') {
                if (messspitze === 'rot')
                    ersterPin = pin;
                else if (messspitze === 'schwarz')
                    zweiterPin = pin;
                else if (!ersterPin || zweiterPin) {
                    ersterPin = pin;
                    zweiterPin = null;
                }
                else
                    zweiterPin = pin;
                messspitze = null;
                return;
            }
            if (werkstatt.fehlerAktiv(projekt))
                return;
            const lose = offen ? gespeicherteAder() : undefined;
            if (lose && !lose.nach && lose.von !== pin) {
                setzen({ ...projekt, adern: projekt.adern.map(a => a === lose ? { ...a, nach: pin, abgezogen: false } : a) }, 'Ader ' + lose.id + ' angeschlossen');
                ersterPin = offen = null;
                return;
            }
            if (!ersterPin || ersterPin === pin) {
                ecken = [];
                ersterPin = ersterPin === pin ? null : pin;
                markiert = null;
                return;
            }
            const alt = projekt.adern.find(a => a.nach === null && a.von === ersterPin && a.ziel === pin);
            const doppelt = projekt.adern.find(a => (a.von === ersterPin && a.nach === pin) || (a.nach === ersterPin && a.von === pin));
            if (doppelt) {
                markiert = doppelt.id;
                ersterPin = null;
                return;
            }
            if (alt) {
                setzen({ ...projekt, adern: projekt.adern.map(a => a === alt ? { ...a, nach: pin, abgezogen: false } : a) }, 'Ader ' + alt.id + ' umgesteckt');
                markiert = alt.id;
            }
            else {
                const id = werkstatt.naechsteAder(projekt);
                const wegpunkte = verbindungsKnicke(ersterPin, koordinaten(pin), pin);
                setzen({ ...projekt, adern: projekt.adern.concat({
                        id, von: ersterPin, nach: pin, ziel: pin, ...(neueAderfarbe ? { farbe: neueAderfarbe } : {}),
                        ...(neuesKennzeichen ? { kennzeichen: neuesKennzeichen } : {}), ...(wegpunkte.length ? { wegpunkte } : {})
                    }) }, 'Ader zeichnen');
                markiert = id;
            }
            ecken = [];
            ersterPin = null;
        }
        function geraetKlick(id) {
            if (zeichenWeg && (ansicht === 'installation' || ansicht === 'grundriss')) {
                const punkt = projekt.orte[id];
                if (punkt)
                    leitungspunktSetzen(punkt);
                return;
            }
            if (ansicht === 'installation' && weg) {
                if (!weg.von) {
                    weg = { von: id, punkte: [] };
                }
                else if (weg.von !== id) {
                    const kabel = { von: weg.von, nach: id, punkte: weg.punkte, name: werkstatt.neuesKabelKennzeichen(projekt) };
                    setzen({ ...projekt, kabel: projekt.kabel.concat(kabel) }, 'Kabelweg zeichnen');
                    weg = null;
                }
            }
            auswahl = id;
            streckeWahl = null;
            stromwegZiel = null;
            teilAuswahl = null;
            markiert = offen = null;
        }
        function punktBei(svg, event, frei = false) {
            const matrix = svg.getScreenCTM();
            if (!matrix)
                return null;
            const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
            const runde = (wert) => frei ? Math.round(wert * 10) / 10 : Math.round(wert / 10) * 10;
            const x = Math.max(50, Math.min(770, runde(p.x)));
            const y = Math.max(65, Math.min(410, runde(p.y)));
            return [x, y];
        }
        const alarmReihe = {
            T1: [80, 96], B1: [234, 96], K1: [377, 96], K2: [570, 96],
            S1: [145, 324], P1: [373, 324], P2: [622, 324]
        };
        function geraetePosition(id) {
            if (projekt.entwurf?.front[id])
                return projekt.entwurf.front[id];
            if (aufgabe === 'alarm')
                return alarmReihe[id];
            const i = geraete().indexOf(id);
            const spalten = aufgabe === 'besuch' ? 6 : 4;
            return [36 + (i % spalten) * (740 / spalten), 78 + Math.floor(i / spalten) * 228];
        }
        const rasterweite = (id) => projekt.entwurf && geraetPins(id).length > 6 ? 26 : id === 'K2' ? 36 : aufgabe === 'besuch' ? 31 : 40;
        function geraetPins(id) {
            return modell.teile.filter(t => t.bmk === id).flatMap(t => t.klemmen.map(n => t.id + ':' + n));
        }
        const SCHUETZ_OBEN = ['A1', '1', '3', '5', '13', '21', '31'];
        const SCHUETZ_UNTEN = ['A2', '2', '4', '6', '14', '22', '32'];
        const klemmenNr = (pin) => pin.split(':').at(-1) ?? pin;
        function istSchuetz(id) {
            return modell.teile.some(t => t.bmk === id && t.katalog === 'schuetz');
        }
        function schuetzReihen(id) {
            const pins = geraetPins(id);
            const oben = pins.filter(p => SCHUETZ_OBEN.includes(klemmenNr(p)))
                .sort((a, b) => SCHUETZ_OBEN.indexOf(klemmenNr(a)) - SCHUETZ_OBEN.indexOf(klemmenNr(b)));
            const unten = pins.filter(p => SCHUETZ_UNTEN.includes(klemmenNr(p)))
                .sort((a, b) => SCHUETZ_UNTEN.indexOf(klemmenNr(a)) - SCHUETZ_UNTEN.indexOf(klemmenNr(b)));
            const rest = pins.filter(p => !oben.includes(p) && !unten.includes(p));
            return { oben: [...oben, ...rest], unten };
        }
        function koordinaten(pin) {
            const teil = modell.pinTeile.get(pin);
            if (ansicht !== 'geraete')
                return modell.pinKoordinaten(pin);
            if (!teil) {
                const [x, y] = modell.knoten[pin];
                return projekt.entwurf ? [x, y] : [x, y === 447 ? 442 : y === 57 ? 39 : y === 190 ? 205 : 275];
            }
            const [x, y] = geraetePosition(teil.bmk);
            const pins = geraetPins(teil.bmk);
            if (anschlussseite) {
                if (istSchuetz(teil.bmk)) {
                    const reihen = schuetzReihen(teil.bmk);
                    const oben = reihen.oben.indexOf(pin);
                    return oben >= 0 ? [x + oben * 26, y + 6] : [x + reihen.unten.indexOf(pin) * 26, y + 40];
                }
                const i = pins.indexOf(pin);
                return [x + (i % 6) * 26, y + Math.floor(i / 6) * 28 + 6];
            }
            if (teil.katalog === 'reihenklemme')
                return [x, y + (pin.endsWith(':1') ? -23 : 23)];
            if (teil.katalog === 'motorschutz') {
                const i = pins.indexOf(pin);
                return [x + (i % 3) * 34, y + (i < 3 ? -25 : 63)];
            }
            if (teil.katalog === 'motorbrett') {
                const i = pins.indexOf(pin);
                return [x + (i < 3 ? i : i - 3) * 45, y + (i < 3 ? 2 : 49)];
            }
            return [x + rasterweite(teil.bmk) * pins.indexOf(pin), y + 69];
        }
        function leitungsweg(a) {
            const [x, y] = koordinaten(a.von);
            const [u, v] = koordinaten(a.nach ?? a.ziel);
            if (!a.nach) {
                const richtung = v < y ? -1 : 1;
                const spitze = a.abgezogen ? [u + 13, v - 17 * richtung] : [x + 18, y + 32 * richtung];
                const d = a.abgezogen
                    ? `M${x} ${y} V${spitze[1]} H${spitze[0]}`
                    : `M${x} ${y} V${y + 16 * richtung} L${spitze[0]} ${spitze[1]}`;
                return { d, spitze, richtung: a.abgezogen ? [Math.sign(spitze[0] - x) || 1, 0] : [18, 16 * richtung] };
            }
            if (a.bruecke && ansicht === 'geraete')
                return { d: `M${x} ${y} L${u} ${v}` };
            if (projekt.entwurf && ansicht === 'stromlauf') {
                return { d: pfadOrthogonal(a).map(([px, py], i) => (i ? 'L' : 'M') + px + ' ' + py).join(' ') };
            }
            if (ansicht === 'stromlauf' && /^(T1|G1):[LN]$/.test(a.von) && a.nach === a.ziel) {
                return { d: `M${x} ${y} V${v} H${u}` };
            }
            if (x === u || y === v)
                return { d: `M${x} ${y} L${u} ${v}` };
            if (ansicht === 'stromlauf' && aufgabe !== 'alarm') {
                if (a.von.startsWith('J') && !a.nach.startsWith('J'))
                    return { d: `M${x} ${y} H${u} V${v}` };
                if (a.nach.startsWith('J'))
                    return { d: `M${x} ${y} V${v} H${u}` };
                if (aufgabe === 'ruf' && (a.nach === 'S2:1' || a.nach === 'S2:2')) {
                    const hoehe = a.nach === 'S2:1' ? 169 : 185;
                    return { d: `M${x} ${y} V${hoehe} H${u} V${v}` };
                }
            }
            const mitte = ansicht === 'stromlauf' && a.nach === 'J7'
                ? v : Math.round((y + v) / 2) + (ansicht === 'geraete' ? (Number(a.id.slice(1)) % 7 - 3) * 4 : 0);
            return { d: `M${x} ${y} V${mitte} H${u} V${v}` };
        }
        const pfadOrthogonal = (a) => werkstatt.orthogonal(koordinaten(a.von), koordinaten(a.nach ?? a.ziel), a.wegpunkte);
        function automatischeKnicke(von, nach) {
            if (!projekt.entwurf || ansicht !== 'stromlauf')
                return [];
            const endteile = [modell.pinTeile.get(von), modell.pinTeile.get(nach)];
            const hindernisse = modell.teile.filter(t => !endteile.includes(t)).map(t => {
                const [x, y] = t.punkt;
                const punkte = t.klemmen.map(nr => modell.pinKoordinaten(t.id + ':' + nr));
                return { links: Math.min(x - 23, ...punkte.map(p => p[0] - 7)),
                    rechts: Math.max(x + 23, ...punkte.map(p => p[0] + 7)),
                    oben: Math.min(y - 23, ...punkte.map(p => p[1] - 7)),
                    unten: Math.max(y + 23, ...punkte.map(p => p[1] + 7)) };
            });
            return werkstatt.leitungsKnicke(koordinaten(von), koordinaten(nach), hindernisse);
        }
        function farbigeAder(a, d) {
            if (!a.farbe)
                return '';
            return `<g class="ta-isolation" fill="none" pointer-events="none">
        <path d="${d}" stroke="#91979d" stroke-width="6"/><path d="${d}" stroke="${werkstatt.aderfarben[a.farbe]}" stroke-width="5"/>
        ${a.farbe === 'Grün-Gelb' ? `<path d="${d}" stroke="#f4dc45" stroke-width="5" stroke-dasharray="7 6"/>` : ''}</g>`;
        }
        function kreuzungsSvg() {
            if (!projekt.entwurf || ansicht !== 'stromlauf')
                return '';
            const wege = projekt.adern.filter(a => a.nach).map(a => ({ a, weg: pfadOrthogonal(a) }));
            return wege.flatMap(({ a, weg }, i) => wege.slice(0, i).flatMap(andere => werkstatt.kreuzungen(weg, andere.weg)).map(({ punkt: [x, y], senkrecht }) => {
                const d = senkrecht ? `M${x} ${y - 5}v10` : `M${x - 5} ${y}h10`;
                return `<g class="ta-kreuzung${(stroeme.get(a.id) ?? 0) > 0 ? ' aktiv' : ''}" aria-hidden="true">
            <path class="ta-kreuzungsabstand" d="${d}"/>${farbigeAder(a, d)}<path class="ta-aderlinie" d="${d}"/></g>`;
            })).join('');
        }
        function bearbeiteteKnicke() {
            const a = gespeicherteAder();
            if (!a?.nach || !bearbeitbar() || ansicht !== 'stromlauf')
                return '';
            return (a.wegpunkte ?? []).map(([x, y], i) => `<g class="ta-knick" transform="translate(${x} ${y})"
        ${attrs('knick', String(i), 'Knickpunkt ' + (i + 1))}><circle class="ta-pintreffer" r="14"/><rect x="-4" y="-4" width="8" height="8" rx="2"/></g>`).join('');
        }
        const ausrichtungsLinien = () => `${ausrichtung.x === undefined ? '' : `<path class="ta-fuehrungslinie" d="M${ausrichtung.x} 0V490"/>`}
      ${ausrichtung.y === undefined ? '' : `<path class="ta-fuehrungslinie" d="M0 ${ausrichtung.y}H820"/>`}
      ${(ausrichtung.fuehrung?.x ?? []).map(x => `<path class="ta-fuehrungslinie" d="M${x} 0V490"/>`).join('')}
      ${(ausrichtung.fuehrung?.y ?? []).map(y => `<path class="ta-fuehrungslinie" d="M0 ${y}H820"/>`).join('')}`;
        function unterbrechung([x, y], [rx, ry]) {
            const laenge = Math.hypot(rx, ry);
            const [ux, uy] = [rx / laenge, ry / laenge];
            const [px, py] = [-uy, ux];
            const [cx, cy] = [x - ux * 7, y - uy * 7];
            const strich = (versatz) => {
                const [bx, by] = [cx + ux * versatz, cy + uy * versatz];
                return `M${(bx + px * 5).toFixed(1)} ${(by + py * 5).toFixed(1)}L${(bx - px * 5).toFixed(1)} ${(by - py * 5).toFixed(1)}`;
            };
            return `<path class="ta-unterbrechung" d="${strich(-2.2)}${strich(2.2)}"/>`;
        }
        function messspitzeSvg(farbe, name) {
            const rot = farbe === 'rot';
            return `<g class="ta-messspitze ta-messspitze-${farbe}" pointer-events="none"><title>${rot ? 'Rote' : 'Schwarze'} Messspitze an ${esc(name)}</title><path class="ta-messleitung" d="M8 -9 Q16 -22 28 -30"/><path class="ta-messspitze-stift" d="M1 -1l7-8"/><text class="ta-messspitze-zeichen" x="30" y="-34" text-anchor="middle">${rot ? '+' : 'COM'}</text></g>`;
        }
        function zangeSvg(d) {
            const pfad = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pfad.setAttribute('d', d);
            const laenge = pfad.getTotalLength();
            if (!laenge)
                return '';
            const ort = pfad.getPointAtLength(laenge / 2);
            return `<g class="ta-stromzange ta-stromzange-symbol" aria-hidden="true" transform="translate(${ort.x} ${ort.y})">
        <circle r="9"/><path d="M5 7l6 7"/><rect x="8" y="11" width="12" height="11" rx="2"/></g>`;
        }
        function aenderSvg(a) {
            const strom = stroeme.get(a.id);
            const aktiv = (strom ?? 0) > 0;
            const potential = strom === 0 && spannungsAdern.has(a.id);
            const { d, spitze, richtung } = leitungsweg(a);
            const fehler = (offen && a.id === markiert) || a.id === fehlerHinweis;
            const abgeblendet = fokusAdern.size > 0 && !fokusAdern.has(a.id);
            const zeichen = leiterVon(a);
            const gruppiert = aderGruppe.has(a.id);
            return `<g class="ta-ader${aktiv ? ' aktiv' : ''}${potential ? ' potential' : ''}${!a.nach ? ' lose' : ''}${a.bruecke ? ' ta-bruecke' : ''}${markiert === a.id ? ' markiert' : ''}${gruppiert ? ' gruppiert' : ''}${fehler ? ' fehler' : ''}${hinweisZiele.has(a.id) ? ' ta-hinweisziel' : ''}${abgeblendet ? ' abgeblendet' : ''}"
        ${attrs('ader', a.id, 'Ader ' + a.id.slice(1) + (zeichen ? ' · ' + zeichen : '') + ' · ' + modell.pinNamen(a.von) + (a.nach ? ' zu ' + modell.pinNamen(a.nach) : ' · lose') + (a.farbe ? ' · ' + a.farbe : '') + (aktiv ? ' · Strom fliesst' : '') + (gruppiert ? ' · in der Mehrfachauswahl' : ''), markiert === a.id)}>
        <title>${esc(modell.pinNamen(a.von))} → ${a.nach ? esc(modell.pinNamen(a.nach)) : 'Offen'} · ${wert(strom, 'A')}${zeichen ? ' · ' + zeichen : ''}${potential ? ' · Spannung zum Bezugspunkt' : ''}</title>
        <path class="ta-adertreffer" d="${d}"/>${markiert === a.id || gruppiert ? `<path class="ta-aderauswahl" d="${d}"/>` : ''}
        ${potential ? `<path class="ta-potentialsaum" d="${d}"/>` : ''}
        ${farbigeAder(a, d)}<path class="ta-aderlinie" d="${d}"/>
        ${spitze ? `<circle class="ta-loses-ende" cx="${spitze[0]}" cy="${spitze[1]}" r="3"/>${richtung ? unterbrechung(spitze, richtung) : ''}` : ''}${aktiv ? `<path class="ta-fluss ta-fluss-kontur" d="${d}"/><path class="ta-fluss" d="${d}"/>` : ''}${stromzange && modus === 'messen' && zangenAder === a.id ? zangeSvg(d) : ''}</g>`;
        }
        function kabelBezeichnungen() {
            const namen = new Map();
            if (ansicht !== 'stromlauf')
                return namen;
            projekt.kabel.forEach((k, i) => kabelAdern(k).forEach(w => namen.set(w.id, kabelName(k, i))));
            return namen;
        }
        function aderEtiketten(kennzeichen, nummern) {
            const pfad = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            const belegt = [];
            const punkte = ansicht === 'stromlauf' ? modell.teile.map(t => t.punkt) : geraete().map(geraetePosition);
            for (const [x, y] of punkte)
                belegt.push({ x, y, breite: 32, hoehe: 38 });
            const etiketten = [];
            const kabelNamen = kabelBezeichnungen();
            const sortiert = projekt.adern.filter(kreisSichtFilter().ader).map(ader => ({ ader, zeichen: kennzeichen ? leiterVon(ader) : undefined }))
                .sort((a, b) => Number(b.ader.id === markiert) - Number(a.ader.id === markiert));
            const eintraege = [
                ...sortiert.map(({ ader, zeichen }) => ({
                    ader, text: [nummern ? ader.id.slice(1) : '', zeichen].filter(Boolean).join(' · '),
                    anteile: [.46, .31, .65, .22, .77], kabel: false
                })),
                ...sortiert.flatMap(({ ader }) => {
                    const name = kabelNamen.get(ader.id);
                    return name ? [
                        { ader, text: name, anteile: [.1, .14, .18, .06, .22, .26, .3], kabel: true },
                        { ader, text: name, anteile: [.9, .86, .82, .94, .78, .74, .7], kabel: true }
                    ] : [];
                })
            ];
            return eintraege.map(({ ader, text, anteile, kabel }) => {
                if (!text)
                    return '';
                pfad.setAttribute('d', leitungsweg(ader).d);
                const laenge = pfad.getTotalLength();
                if (laenge < 12)
                    return '';
                const breite = Math.max(14, Math.ceil(text.length * 3.6 + 3));
                const hoehe = 9;
                for (const anteil of anteile) {
                    const punkt = pfad.getPointAtLength(laenge * anteil);
                    const danach = pfad.getPointAtLength(laenge * anteil + 3);
                    const waagrecht = Math.abs(punkt.x - danach.x) > Math.abs(punkt.y - danach.y);
                    for (const seite of [1, -1]) {
                        const x = Math.round(punkt.x + (waagrecht ? 0 : seite * (breite + 4)));
                        const y = Math.round(punkt.y + (waagrecht ? seite * (hoehe + 4) : 0));
                        const hindernisse = kabel ? etiketten : belegt;
                        if (x < breite || x > 820 - breite || y < hoehe || y > 490 - hoehe ||
                            hindernisse.some(b => Math.abs(x - b.x) < breite + b.breite + 3 && Math.abs(y - b.y) < hoehe + b.hoehe + 3))
                            continue;
                        belegt.push({ x, y, breite, hoehe });
                        etiketten.push({ x, y, breite, hoehe });
                        const randX = waagrecht ? x : x - seite * breite;
                        const randY = waagrecht ? y - seite * hoehe : y;
                        const dimmen = fokusAdern.size && !fokusAdern.has(ader.id);
                        if (kabel)
                            return `<g class="ta-kabeletikett${dimmen ? ' abgeblendet' : ''}" data-kabel-etikett="${esc(text)}" data-ader="${ader.id}">
              <path d="M${punkt.x.toFixed(1)} ${punkt.y.toFixed(1)}L${randX} ${randY}"/>
              <rect x="${x - breite}" y="${y - hoehe}" width="${breite * 2}" height="${hoehe * 2}" rx="4"/>
              <text x="${x}" y="${y + 4}" text-anchor="middle">${esc(text)}</text>
            </g>`;
                        const zeichen = kennzeichen ? leiterVon(ader) : undefined;
                        return `<g${zeichen ? ` data-leiter="${zeichen}"` : ''} data-ader="${ader.id}"
              class="${ader.id === markiert ? 'markiert' : ''}${dimmen ? ' abgeblendet' : ''}">
              <path d="M${punkt.x.toFixed(1)} ${punkt.y.toFixed(1)}L${randX} ${randY}"/>
              <rect x="${x - breite}" y="${y - hoehe}" width="${breite * 2}" height="${hoehe * 2}" rx="4"/>
              <text x="${x}" y="${y + 4}" text-anchor="middle">${text}</text>
            </g>`;
                    }
                }
                return '';
            }).join('');
        }
        function anschlussMoeglich(pin) {
            const von = ersterPin ?? (offen ? gespeicherteAder()?.von : null);
            return modus === 'verdrahten' && !werkstatt.fehlerAktiv(projekt) && !!von && pin !== von
                && !projekt.adern.some(a => (a.von === von && a.nach === pin) || (a.von === pin && a.nach === von));
        }
        function rechtwinkligerKnick(p, m) {
            const dx = Math.abs(m[0] - p[0]), dy = Math.abs(m[1] - p[1]);
            if (dx === 0 || dy === 0)
                return [];
            return dx >= dy ? [[m[0], p[1]]] : [[p[0], m[1]]];
        }
        function verbindungsKnicke(von, ziel, pin) {
            const letzter = ecken.at(-1) ?? koordinaten(von);
            if (freieLinie)
                return pin && !ecken.length ? automatischeKnicke(von, pin) : [...ecken];
            if (ecken.length)
                return [...ecken, ...rechtwinkligerKnick(letzter, ziel)].slice(0, 100);
            const auto = pin ? automatischeKnicke(von, pin) : [];
            return auto.length ? auto : rechtwinkligerKnick(letzter, ziel);
        }
        function anschlussVorschau(pin, maus) {
            const vorschau = wurzel.querySelector('.ta-drahtvorschau');
            if (!vorschau)
                return;
            const von = ersterPin ?? (offen ? gespeicherteAder()?.von : null);
            if (!von || (!pin && !maus) || (pin && !anschlussMoeglich(pin))) {
                vorschau.replaceChildren();
                return;
            }
            const [x, y] = koordinaten(von);
            const [u, v] = pin ? koordinaten(pin) : maus;
            const wegpunkte = ersterPin ? verbindungsKnicke(von, [u, v], pin) : gespeicherteAder()?.wegpunkte;
            const d = werkstatt.orthogonal([x, y], [u, v], wegpunkte)
                .map(([a, b], i) => (i ? 'L' : 'M') + a + ' ' + b).join(' ');
            const px = Math.min(749, Math.max(71, u));
            const py = v > 28 ? v - 15 : v + 28;
            if (!pin) {
                vorschau.innerHTML = `<path d="${d}"/>`;
                return;
            }
            const name = modell.pinNamen(pin);
            const breite = Math.min(140, Math.max(58, 18 + name.length * 7));
            vorschau.innerHTML = `<path d="${d}"/>
        <g transform="translate(${px} ${py})"><rect x="${-breite / 2}" y="-11" width="${breite}" height="22" rx="6"/>
          <text y="4" text-anchor="middle">${esc(name)}</text></g>`;
        }
        function verbindungspunkt(pin, klemme) {
            if (!klemme)
                return true;
            return projekt.adern.filter(w => w.nach && (w.von === pin || w.nach === pin)).length >= 3;
        }
        function pinSvg(pin, text) {
            const [x, y] = koordinaten(pin);
            const gewaehlterPin = (!!vergleich && vergleichPin === pin) || ersterPin === pin || zweiterPin === pin || offen === pin;
            const label = modell.pinNamen(pin);
            const klemmenleiste = ansicht === 'geraete' && modell.pinTeile.get(pin)?.katalog === 'reihenklemme';
            const messspitze = modus === 'verdrahten' ? '' : ersterPin === pin ? ' ta-rot' : zweiterPin === pin ? ' ta-schwarz' : '';
            const a = gespeicherteAder();
            const aderEnde = a && (a.von === pin || a.nach === pin);
            return `<g class="ta-pin${gewaehlterPin ? ' markiert' : ''}${offen === pin || lernMarkierung === pin ? ' fehler' : ''}${hinweisZiele.has(pin) ? ' ta-hinweisziel' : ''}${anschlussMoeglich(pin) ? ' ta-anschlussziel' : ''}${aderEnde ? ' ta-aderende' : ''}${messspitze}"
        transform="translate(${x} ${y})" ${attrs('pin', pin, label, gewaehlterPin)}>
        <title>${esc(label)}</title><circle class="ta-pintreffer" r="15"/><circle class="ta-klemme" r="${text ? 5 : 4}"/>${verbindungspunkt(pin, text) ? '<circle class="ta-verbindungspunkt" r="3.5"/>' : ''}
        ${ansicht === 'geraete' && anschlussseite && text ? `<path class="ta-klemmschlitz" d="M-3 2l6-4"/>${projekt.adern.filter(w => w.nach && (w.von === pin || w.nach === pin)).slice(0, 2).map((w, i) => `<g pointer-events="none" transform="translate(${i * 5 - 2} -5)"><rect x="-2" y="-7" width="4" height="7" fill="#b5bbc0"/><rect x="-2" y="-13" width="4" height="7" fill="${w.farbe ? werkstatt.aderfarben[w.farbe] : '#737d83'}"/></g>`).join('')}` : ''}
        ${messspitze ? messspitzeSvg(ersterPin === pin ? 'rot' : 'schwarz', label) : ''}
        ${text ? `<text x="${klemmenleiste ? 10 : ansicht === 'geraete' ? 0 : 11}" y="${ansicht === 'geraete' && !klemmenleiste ? 20 : 4}" ${ansicht === 'geraete' && !klemmenleiste ? 'text-anchor="middle"' : ''}>${esc(label.split(':').at(-1))}</text>` : ''}</g>`;
        }
        function zeichenSvg(t, nurZeichen = false) {
            const [x, y] = t.punkt;
            const st = ergebnis.stellungen[t.id] ?? 0;
            const aktiv = istAn(t.id);
            let bild = '';
            if (t.zeichen === 'wechselspannung' && projekt.entwurf && t.id !== 'T1')
                bild = `<circle r="18"/><path d="M0 -30V-18 M0 18V30 M-10 0q5-9 10 0t10 0"/><text x="22" y="5">${t.werte?.U ?? 24} V~</text>`;
            else if (t.zeichen === 'wechselspannung')
                bild = `<path d="M0 -30V-20 M0 20V30 M-9 -20v40 M-13 -20v40 M-18 -17v34 M0 -20c15 0 15 10 0 10c15 0 15 10 0 10c15 0 15 10 0 10c15 0 15 10 0 10"/><text x="17" y="4">${t.werte?.U} V~</text>`;
            else if (t.katalog === 'drehstromquelle') {
                bild = `<circle cy="-3" r="21"/><text y="2" text-anchor="middle">3 ~</text>
          <path d="M-54 28H54 M-54 28v10 M-27 28v10 M0 18v20 M27 28v10 M54 28v10"/>`;
            }
            else if (t.katalog === 'motorbrett') {
                bild = `<rect x="-74" y="-37" width="148" height="74" rx="4" class="ta-motorbrett"/>
          <circle r="19"/><text y="4" text-anchor="middle">M 3~</text>
          <path d="M-60 -47v10 M-15 -47v10 M30 -47v10 M-60 37v10 M-30 37v10 M15 37v10 M60 37v10"/>`;
            }
            else if (werkstatt.istDrehstromMotorschutz(t)) {
                bild = `<rect x="-43" y="-23" width="86" height="46" rx="3" class="ta-motorbrett"/>
          <path d="M-30 -33v10 M0 -33v10 M30 -33v10 M-30 23v10 M0 23v10 M30 23v10"/>
          ${[-30, 0, 30].map(u => `<path d="M${u} 16L${st ? u + 10 : u} -16"/>`).join('')}`;
            }
            else if (t.katalog === 'fi') {
                bild = `<rect x="-43" y="-23" width="86" height="46" rx="3" class="ta-motorbrett"/><text x="-22" y="4">I∆n</text>
          <path d="M-30 -33v10 M0 -33v10 M30 -33v10 M-30 23v10 M0 23v10 M30 23v10
          ${st ? 'M0 14L15 -14' : 'M0 14V-14'}"/>`;
            }
            else if (t.katalog === 'widerstand' || t.katalog === 'sicherung' || t.katalog === 'leitungsschutz') {
                bild = '<path d="M0 -30v14 M0 16v14 M-9 -16H9V16H-9Z"/>';
                if (t.katalog === 'sicherung' || t.katalog === 'leitungsschutz')
                    bild += st
                        ? '<path d="M0 16L11 -13"/>' : '<path d="M0 -16V16"/>';
            }
            else if (t.zeichen === 'klemme')
                bild = '<circle r="7"/><path d="M0 -30V-7 M0 7V30"/>';
            else if (t.zeichen === 'amperemeter' || t.zeichen === 'motor-wechselstrom')
                bild = `<circle r="18"/><path d="M0 -30V-18 M0 18V30"/><text y="4" text-anchor="middle">${t.zeichen === 'amperemeter' ? 'A' : 'M~'}</text>`;
            else if (t.zeichen === 'lampe')
                bild = '<circle class="ta-lampenscheibe" r="17"/><path d="M0 -30V-17 M0 17V30 M-11 -11L11 11 M11 -11L-11 11"/>';
            else if (t.zeichen === 'hupe')
                bild = '<path d="M0 -30V-14 M0 14V30 M-12 -14H10V14H-12Z M10 -7L30 -15L24 15L10 7"/>';
            else if (t.zeichen === 'klingel')
                bild = '<path d="M0 -30V-15 M0 15V30 M-18 0a18 15 0 0 0 36 0H-18Z M-8 8q4-6 8 0t8 0 M0 -15V0"/>';
            else if (t.zeichen === 'transformator')
                bild = '<path d="M-15 -35V-20 M-15 20V35 M15 -35V-20 M15 20V35 M-5 -20v40 M5 -20v40 M-15 -20q-17 7 0 14q-17 7 0 14q-17 6 0 12 M15 -20q17 7 0 14q17 7 0 14q17 6 0 12"/>';
            else if (t.zeichen === 'ch-schema3')
                bild = `<path d="M-20 -30V-10 M20 -30V-10 M0 30V13 L${st ? 20 : -20} -10"/>`;
            else if (t.zeichen === 'wahlschalter')
                bild = `<path d="M-20 -30V-12 M20 -30V-12 M0 30V13 L${st === 1 ? -20 : st === 2 ? 20 : 0} -12"/>`;
            else if (t.zeichen.startsWith('spule'))
                bild = '<path d="M0 -30V-11 M0 11V30 M-21 -11H21V11H-21Z"/>';
            else {
                const geschlossen = t.zeichen === 'schuetz-oeffner' ? st === 0 : st === 1;
                bild = `<path d="M0 -30V-12 M0 12V30 M0 12L${geschlossen ? 0 : -13} -12"/>`;
                if (t.zeichen === 'schuetz-oeffner')
                    bild += '<path d="M-7 -12H7"/>';
                if (t.zeichen === 'temperaturfuehler')
                    bild += '<path d="M-48 -9H-26V9H-48Z M-26 0H-10" stroke-dasharray="4 2"/><text x="-37" y="4" text-anchor="middle">ϑ</text>';
                if (t.zeichen.startsWith('taster'))
                    bild += '<path d="M-28 0H-12 M-29 -7V7" stroke-dasharray="4 2"/>';
                if (t.katalog === 'motorschutz')
                    bild += '<text x="23" y="4">t</text>';
            }
            if (t.eigen) {
                const typ = t.eigen.form ?? 'kasten';
                if (typ === 'schaltzeichen') {
                    bild += `<text x="28" y="4">${esc(t.eigen.symbol)}</text>`;
                }
                else {
                    const form = typ === 'kreis' ? '<circle r="15"/>' : '<path d="M-28 -14H28V14H-28Z"/>';
                    const anschluesse = t.eigen.basis === 'wechsler'
                        ? '<path d="M-20 -30L-8 -13 M20 -30L8 -13 M0 14v16"/>'
                        : '<path d="M0 -30v16 M0 14v16"/>';
                    bild = anschluesse + form
                        + `<text y="4" text-anchor="middle">${esc(t.eigen.symbol)}</text>`
                        + (['schalter', 'taster', 'wechsler'].includes(t.eigen.basis) ? `<circle cx="24" cy="-10" r="2" class="${st ? 'ta-eigen-ein' : ''}"/>` : '');
                }
            }
            if (nurZeichen)
                return bild;
            if (t.id === 'K2Tk')
                bild += '<path d="M-13 -14a12 12 0 0 0 0 24 M-27 -2H-8"/>';
            if (t.katalog === 'treppenautomat') {
                const rest = Math.ceil(uhren[t.bmk] ?? 0);
                const nachlauf = modell.zeitLaeuft(t.bmk, ergebnis, uhren);
                bild += nachlauf ? `<text class="ta-nachlauf" x="26" y="4">Nachlauf ${rest} s</text>` : '<text x="23" y="4">t</text>';
            }
            if (t.katalog === 'stromstoss')
                bild += '<path d="M-12 4h5v-8h8v8h6"/>';
            if (t.zeichen === 'spule-anzugsverzoegert')
                bild += '<path d="M-21 -11L-12 11L-12 -11L-21 11"/>';
            const bedienung = modell.bedienung.find(b => b.id === t.id);
            const geratename = modell.geraete[t.bmk] ?? t.bmk;
            const art = werkstatt.benutzbar(t);
            const definition = art ? werkstatt.katalog[art] : undefined;
            const beschriftung = projekt.entwurf && definition
                ? 'kontakt' in definition ? definition.name : geratename !== definition.name ? geratename : '' : '';
            const breitesSymbol = ['motorbrett', 'drehstromquelle', 'fi'].includes(t.katalog ?? '') || werkstatt.istDrehstromMotorschutz(t);
            const abgeblendet = geraetAbgeblendet(t.bmk) && !fehlerTeile.has(t.id);
            return `<g class="ta-symbol${auswahl === t.bmk ? ' markiert' : ''}${teilAuswahl === t.id ? ' ta-teilfokus' : ''}${gruppe.has(t.bmk) ? ' ta-gruppiert' : ''}${aktiv ? ' aktiv' : ''}${abgeblendet ? ' abgeblendet' : ''}${schutz[t.id] ? ' ta-ausgeloest' : ''}"
        data-teil="${t.id}" transform="translate(${x} ${y}) rotate(${t.drehung ?? 0})"
        ${planBedienen && bedienung ? attrs('bedienen', t.id, bedienung.name + ' bedienen', !!stellungen[t.id]) : bearbeitbar() ? attrs('teil', t.id, t.bmk + ' · ' + modell.geraete[t.bmk] + ' auswählen', gruppenmodus ? gruppe.has(t.bmk) : teilAuswahl === t.id)
                : bedienung ? attrs('bedienen', t.id, bedienung.name + ' bedienen') : attrs('geraet', t.bmk, t.bmk + ' · ' + modell.geraete[t.bmk], auswahl === t.bmk)}>
        <rect class="ta-symboltreffer" x="${breitesSymbol ? -74 : -27}" y="${breitesSymbol ? -36 : -21}" width="${breitesSymbol ? 148 : 59}" height="${breitesSymbol ? 72 : 42}" rx="7"/>
        <title>${esc(t.bmk + ' · ' + geratename)}${schutz[t.id] ? ' · ausgelöst' : ''}</title>
        ${bild}<g transform="rotate(${-(t.drehung ?? 0)})">
          <text class="ta-geraet-id" x="${breitesSymbol ? -77 : t.zeichen === 'temperaturfuehler' ? -54 : t.zeichen.startsWith('taster') ? -36 : -26}" y="4" text-anchor="end">${t.bmk}</text>
          ${beschriftung ? `<text x="-26" y="17" text-anchor="end" class="ta-symbolname">${esc(beschriftung.slice(0, 25))}</text>` : ''}
        </g></g>`;
        }
        function frontBedienung(b, x, y) {
            const an = !!stellungen[b.id];
            const stufe = stellungen[b.id] ?? 0;
            const stellung = b.art === 'taster' ? (an ? 'gedrückt' : 'losgelassen') : b.art === 'schalter' ? (an ? 'I' : '0')
                : b.stufen ? String(stufe) : (an ? '2' : '1');
            const zustand = b.art === 'taster' ? stellung : `Stellung ${stellung}`;
            const marke = (wert, x, y, anker = '') => `<text class="ta-front-markierung${stellung === wert ? ' ta-aktiv' : ''}" x="${x}" y="${y}"${anker ? ` text-anchor="${anker}"` : ''}>${wert}</text>`;
            const wahl = b.stufen
                ? `<circle class="ta-front-wahler" cx="20" cy="15" r="14"/>
          <path d="${['M20 15L20 28', 'M20 15L8 8', 'M20 15L32 8'][stufe] ?? 'M20 15L20 28'}"/>
          ${marke('0', 20, 8, 'middle')}${marke('1', 3, 9, 'end')}${marke('2', 37, 9)}`
                : `<circle class="ta-front-wahler" cx="20" cy="15" r="14"/>
            <path d="M20 15L${an ? 27 : 13} 8"/>${marke('1', 3, 9, 'end')}${marke('2', 37, 9)}`;
            const bild = b.art === 'schalter'
                ? `<rect class="ta-front-schalter" x="4" y="2" width="47" height="26" rx="7"/>
          <rect class="ta-front-wippe" x="${an ? 27 : 7}" y="5" width="21" height="20" rx="4"/>
          <text class="ta-front-markierung${an ? '' : ' ta-aktiv'}" x="17.5" y="19" text-anchor="middle">0</text>
          <text class="ta-front-markierung${an ? ' ta-aktiv' : ''}" x="37.5" y="19" text-anchor="middle">I</text>`
                : b.art === 'wahl'
                    ? wahl
                    : `<g class="ta-front-stoessel" transform="translate(0 ${an ? 3 : 0})"><circle class="ta-front-taster" cx="20" cy="15" r="14"/><circle class="ta-front-taster-rand" cx="20" cy="15" r="9"/></g>`;
            const name = b.name + ' bedienen' + (b.stufen ? ', Stellung ' + stufe : '');
            return `<g class="ta-frontbedienung ta-stellung-${b.art}" transform="translate(${x} ${y})" data-stellung="${stellung}" ${attrs('bedienen', b.id, name, an)}>
        <title>${esc(b.id + ' · ' + zustand)}</title>
        <rect class="ta-fronttreffer" x="-5" y="-8" width="62" height="46" rx="7"/>
        ${bild}</g>`;
        }
        function gehaeuseSvg(id, bedienung, direktBedienbar) {
            const [x, y] = geraetePosition(id);
            const pins = geraetPins(id);
            const abgeblendet = geraetAbgeblendet(id) ? ' abgeblendet' : '';
            if (anschlussseite) {
                const markiert = auswahl === id ? ' markiert' : '';
                const aktivAnschluss = geraetAktiv(id) ? ' aktiv' : '';
                const teileDort = modell.teile.filter(t => t.bmk === id);
                const melder = modell.signale.find(a => a.id === id);
                if (istSchuetz(id)) {
                    const reihen = schuetzReihen(id);
                    const breiteSchuetz = Math.max(100, Math.max(reihen.oben.length, reihen.unten.length) * 26 + 9);
                    return `<g class="ta-gehaeuse ta-anschlussseite ta-schuetz${markiert}${aktivAnschluss}" transform="translate(${x} ${y})"
          ${attrs('geraet', id, id + ' · Schütz · Anschlussseite', auswahl === id)}>
          <rect class="ta-koerper" x="-14" y="-26" width="${breiteSchuetz}" height="100" rx="4"/>
          <path class="ta-lueftung" d="M-14 33H${breiteSchuetz - 14} M-14 70H${breiteSchuetz - 14}"/>
          <text class="ta-geraet-id" y="-11">${id} · Schütz</text>
        </g>`;
                }
                const breite = Math.max(100, Math.min(6, pins.length) * 26 + 9);
                const hoehe = Math.max(67, Math.ceil(pins.length / 6) * 28 + 40);
                if (teileDort.some(t => t.katalog === 'schalter' || t.katalog === 'wechsler') || bedienung?.art === 'schalter') {
                    return `<g class="ta-gehaeuse ta-anschlussseite ta-unterputz${markiert}${aktivAnschluss}" transform="translate(${x} ${y})"
          ${attrs('geraet', id, id + ' · Schalter · Anschlussseite', auswahl === id)}>
          <rect class="ta-koerper" x="-14" y="-26" width="${breite}" height="${hoehe}" rx="7"/>
          <rect class="ta-einsatz" x="${breite - 50}" y="-16" width="30" height="${hoehe - 22}" rx="4"/>
          <path class="ta-wippe" d="M${breite - 45} ${geraetAktiv(id) ? -8 : 8} L${breite - 25} ${geraetAktiv(id) ? -8 : 8}" transform="rotate(${geraetAktiv(id) ? -12 : 12} ${breite - 35} ${geraetAktiv(id) ? -8 : 8})"/>
          <text class="ta-geraet-id" y="-11">${id}</text>
        </g>`;
                }
                if (melder?.art === 'motor' || teileDort.some(t => t.katalog === 'motorbrett')) {
                    const breiteMotor = Math.max(breite, 140);
                    return `<g class="ta-gehaeuse ta-anschlussseite ta-motor-anschluss${markiert}${aktivAnschluss}" transform="translate(${x} ${y})"
          ${attrs('geraet', id, id + ' · Motor · Anschlussseite', auswahl === id)}>
          <rect class="ta-koerper" x="-14" y="-26" width="${breiteMotor}" height="${hoehe}" rx="7"/>
          <rect class="ta-einsatz" x="-9" y="-2" width="${Math.min(6, pins.length) * 26 - 8}" height="${Math.ceil(pins.length / 6) * 28 + 4}" rx="3"/>
          <path class="ta-lueftung" d="M${breiteMotor - 44} -20H${breiteMotor - 16} M${breiteMotor - 44} -14H${breiteMotor - 16} M${breiteMotor - 44} -8H${breiteMotor - 16}"/>
          <text class="ta-geraet-id" y="-11">${id} · 3~</text>
        </g>`;
                }
                return `<g class="ta-gehaeuse ta-anschlussseite${markiert}" transform="translate(${x} ${y})"
          ${attrs('geraet', id, id + ' · Anschlussseite', auswahl === id)}>
          <rect class="ta-koerper" x="-14" y="-26" width="${breite}" height="${hoehe}" rx="7"/>
          <path class="ta-lueftung" d="M-13 -11 H${breite - 15}"/>
          <text class="ta-geraet-id" y="-13">${id}</text>
        </g>`;
            }
            const breite = Math.max(119, pins.length * rasterweite(id) + 13);
            const teile = modell.teile.filter(t => t.bmk === id);
            const signal = modell.signale.find(a => a.id === id);
            const motorschutz = teile.find(t => t.katalog === 'motorschutz' || werkstatt.istDrehstromMotorschutz(t));
            if (motorschutz) {
                const ausgeloest = !!schutz[motorschutz.id];
                return `<g class="ta-gehaeuse${abgeblendet} ta-motorschutz-front${ausgeloest ? ' ausgeloest' : ''}${auswahl === id ? ' markiert' : ''}"
          transform="translate(${x} ${y})" ${attrs('geraet', id, id + ' · Motorschutzschalter', auswahl === id)}>
          <rect class="ta-koerper" x="-15" y="-31" width="98" height="100" rx="8"/>
          <rect class="ta-motorschutz-blende" x="-9" y="-12" width="86" height="60" rx="5"/>
          <text x="9" y="8">${esc(id)}</text>
          <text x="43" y="8">${motorschutz.werte?.In ?? 4} A</text>
          <rect class="ta-motorschutz-hebel" x="15" y="16" width="39" height="24" rx="5"/>
          <text x="34" y="33" text-anchor="middle">${ausgeloest ? '0' : 'I'}</text>
        </g>`;
            }
            if (teile.some(t => t.katalog === 'reihenklemme'))
                return `<g class="ta-gehaeuse${abgeblendet} ta-reihenklemme${auswahl === id ? ' markiert' : ''}" transform="translate(${x} ${y})"
          ${attrs('geraet', id, id + ' · Reihenklemme', auswahl === id)}>
          <rect class="ta-koerper" x="-13" y="-34" width="33" height="68" rx="4"/>
          <text class="ta-geraet-id" y="5" text-anchor="middle">${id}</text></g>`;
            const aktiv = geraetAktiv(id);
            const motorbrett = teile.find(t => t.katalog === 'motorbrett');
            if (motorbrett) {
                const richtung = werkstatt.fehlerAktiv(projekt) ? null : modell.motorwerte(projekt, ergebnis, motorbrett).phasefolge;
                return `
        <g class="ta-gehaeuse${abgeblendet} ta-motor-front${auswahl === id ? ' markiert' : ''}${aktiv ? ' aktiv' : ''}" transform="translate(${x} ${y})"
          ${attrs('geraet', id, id + ' · Motorenklemmenbrett' + zustandsText(id), auswahl === id)}>
          <rect class="ta-koerper" x="-17" y="-33" width="171" height="110" rx="7"/>
          <text x="-3" y="-15" class="ta-geraet-id">${id} · 3~</text>
          <text x="-3" y="56" class="ta-drehrichtung">${werkstatt.fehlerAktiv(projekt) ? '' : richtung === 'rechts' ? 'Rechtslauf' : richtung === 'links' ? 'Linkslauf' : 'Drehfeld: —'}</text>
        </g>`;
            }
            const minuterie = teile.find(t => t.katalog === 'treppenautomat');
            const dauer = minuterie?.werte?.dauer ?? 30;
            const eigen = teile[0]?.eigen;
            const element = bedienung && direktBedienbar && !eigen?.bild ? '' : eigen?.bild
                ? `<image x="1" y="-4" width="${breite - 36}" height="43" href="${eigen.bild}" preserveAspectRatio="xMinYMid meet"/>`
                : signal?.art === 'motor' ? `<g transform="translate(24 15)"><circle class="ta-einsatz" r="18"/>
            <g class="ta-laeufer${motorZustand(id) === 'laeuft' ? ' ta-laeuft' : motorZustand(id) === 'auslauf' ? ' ta-auslauf' : ''}" data-rotor="${id}" data-drehrichtung="rechts" style="animation-delay:-${motorVerzoegerung(id)}ms">
              <circle r="14" fill="none"/>
              <path class="ta-fluegel" d="M-2 -2Q-12 -16 1 -15L4 -3Q20 -3 13 7L2 4Q-6 19 -12 9Z"/></g></g>
            <text x="50" y="18" data-motorstand="${id}">${motorZustand(id) === 'laeuft' ? 'Läuft' : motorZustand(id) === 'auslauf' ? 'Auslauf' : 'Still'}</text>
            <text class="ta-drehrichtung" x="46" y="31" aria-hidden="true">↻</text><text class="ta-drehrichtung" x="56" y="31">Rechtslauf</text>`
                    : teile.some(t => t.katalog === 'schuetz') ? `<g class="ta-schuetzfenster" data-angezogen="${aktiv}">
          <rect class="ta-einsatz" x="4" y="1" width="40" height="23" rx="4"/>
          <path d="M10 5v4m12-4v4m12-4v4" fill="none" stroke="currentColor" stroke-width="3"/>
          <rect class="ta-anker" x="8" y="15" width="32" height="5" rx="1"/>
          <g class="ta-kontaktfenster" aria-hidden="true"><rect x="46" y="1" width="18" height="23" rx="3"/><text x="55" y="17" text-anchor="middle">${aktiv ? 'I' : '0'}</text></g>
          <text x="70" y="17">${aktiv ? 'Angezogen' : 'Abgefallen'}</text></g>`
                        : minuterie ? `<g class="ta-zeitknopf" ${bearbeitbar() ? attrs('zeitrad', minuterie.id, 'Nachlaufzeit einstellen') : ''}>
            <circle class="ta-einsatz" cx="20" cy="15" r="15"/><path d="M20 15v-11" transform="rotate(${Math.log10(dauer) * 70 - 120} 20 15)"/>
            <text x="42" y="19">${dauer} s</text></g>`
                            : bedienung || signal?.art === 'lampe'
                                ? '<circle class="ta-einsatz" cx="20" cy="15" r="13"/>'
                                : signal && ['hupe', 'glocke', 'summer'].includes(signal.art)
                                    ? '<rect class="ta-einsatz" x="7" y="1" width="27" height="28" rx="5"/><path class="ta-lueftung" d="M12 8H29M12 15H29M12 22H29"/>'
                                    : '<rect class="ta-einsatz" x="7" y="2" width="25" height="25" rx="3"/><path class="ta-lueftung" d="M12 8H27M12 15H27M12 22H27"/>';
            return `<g class="ta-gehaeuse${abgeblendet} ta-typ-${bedienung ? 'taster' : signal?.art ?? 'grundgeraet'}${auswahl === id ? ' markiert' : ''}${aktiv ? ' aktiv' : ''}" transform="translate(${x} ${y})"
        ${bedienung && !bearbeitbar() ? attrs('bedienen', bedienung.id, bedienung.name + ' bedienen') : attrs('geraet', id, id + ' · ' + modell.geraete[id], auswahl === id)}>
        <rect class="ta-koerper" x="-18" y="-31" width="${breite}" height="112" rx="9"/>
        <path class="ta-lueftung" d="M-11 49H${breite - 25} M-11 55H${breite - 25}"/>
        <title data-zustand="${id}">${esc(id + ' · ' + (modell.geraete[id] ?? id))}${zustandsText(id)}</title>
        <text x="-4" y="-11" class="ta-geraet-id">${id}</text><text x="-4" y="43" class="ta-geraet-name">${esc((modell.geraete[id] ?? id).slice(0, Math.floor(breite / 6)))}</text>
        ${element}</g>`;
        }
        function messleitungenSvg() {
            if (modus === 'verdrahten' || !ersterPin || !zweiterPin)
                return '';
            const [x, y] = koordinaten(ersterPin);
            const [u, v] = koordinaten(zweiterPin);
            return `<g class="ta-plan-messung" aria-hidden="true">
        <path class="ta-messleitung-rot" d="M${x} ${y}L${(x + u) / 2} ${(y + v) / 2}"/>
        <path class="ta-messleitung-schwarz" d="M${(x + u) / 2} ${(y + v) / 2}L${u} ${v}"/>
      </g>`;
        }
        function kreisSichtFilter() {
            const karte = modell.kreisKarte(projekt.adern);
            const filter = ansicht === 'stromlauf' ? kreisFilter : 'alles';
            return {
                teil: (id) => modell.kreisZeigt(karte.get(id) ?? 'steuer', filter),
                ader: (a) => modell.kreisZeigt(modell.kreisVonAder(a, karte), filter)
            };
        }
        function stromBild(raster = 'ta-raster', zeigenKennzeichen = beschriften, zeigenNummern = adernummern) {
            const real = ansicht === 'geraete';
            const sichtbar = new Set(geraete());
            const sicht = kreisSichtFilter();
            const bedienungen = new Map(real ? modell.bedienung.map(b => [modell.teile.find(t => t.id === b.id)?.bmk, b]) : []);
            const direktBedienbar = real && (planBedienen || bearbeitbar()) && !anschlussseite && !platzieren && !panoramamodus;
            const schienen = real ? '<path class="ta-tragschiene" d="M43 116H780 M43 343H780"/>' : `<text class="ta-svg-titel" x="34" y="30">${modell.spannungen}</text>`;
            return `<svg class="ta-plan${real ? ' ta-geraete' : ''}" viewBox="0 0 820 490" data-drag="${bearbeitbar()}" data-pausiert="${pausiert}" data-adernummern="${zeigenNummern}" role="group" aria-label="${ansichten[ansicht].label}">
        <defs><pattern id="${raster}" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20"/></pattern></defs>
        <rect class="ta-raster" width="820" height="490" fill="url(#${raster})"/>
        ${real && projekt.entwurf?.plan?.marken.some(m => m.art === 'schiene') ? '' : schienen}
        <g class="ta-schaltungsinhalt">
        ${real ? planMarken(true) : modell.teile.filter(t => t.abschnitt && sichtbar.has(t.bmk)).map(t => `<text class="ta-abschnitt" x="${t.punkt[0]}" y="${Math.max(52, t.punkt[1] - 104)}" text-anchor="middle">${esc(t.abschnitt)}</text>`).join('')}
        ${real && anschlussseite ? [...sichtbar].map(id => gehaeuseSvg(id, bedienungen.get(id), direktBedienbar)).join('') : ''}
        ${projekt.adern.filter(sicht.ader).map(aenderSvg).join('')}
        <g class="ta-kreuzungen">${kreuzungsSvg()}</g>${bearbeiteteKnicke()}
        ${real && !anschlussseite ? [...sichtbar].map(id => gehaeuseSvg(id, bedienungen.get(id), direktBedienbar)).join('') : ''}
        ${real ? '' : modell.teile.filter(t => sichtbar.has(t.bmk) && sicht.teil(t.id)).map(t => zeichenSvg(t)).join('')}
        ${Object.keys(modell.knoten).map(p => pinSvg(p, false)).join('')}
        ${[...modell.pinTeile].filter(([, t]) => sichtbar.has(t.bmk) && sicht.teil(t.id)).map(([p]) => pinSvg(p, true)).join('')}
        <g class="ta-aderetiketten" aria-hidden="true">${aderEtiketten(zeigenKennzeichen, zeigenNummern)}</g>
        ${direktBedienbar ? [...sichtbar].map(id => {
                const b = bedienungen.get(id);
                return b ? frontBedienung(b, ...geraetePosition(id)) : '';
            }).join('') : ''}
        </g>
        <g class="ta-ausrichtung">${ausrichtungsLinien()}</g>
        <g class="ta-drahtvorschau" aria-hidden="true"></g>
        <rect class="ta-gruppenrahmen" width="0" height="0" aria-hidden="true"/>
        ${messleitungenSvg()}
      </svg>`;
        }
        function kabelAdern(kabel) {
            return projekt.adern.filter(a => {
                if (kabel.adern)
                    return kabel.adern.includes(a.id);
                const von = modell.pinTeile.get(a.von)?.bmk, nach = modell.pinTeile.get(a.nach ?? '')?.bmk;
                return (von === kabel.von && nach === kabel.nach) || (nach === kabel.von && von === kabel.nach);
            });
        }
        function kabelName(kabel, index) {
            return kabel.name?.trim() || 'W' + (index + 1);
        }
        function kabelFuerAderSetzen(aderId, index) {
            if (!bearbeitbar() || (index !== null && !projekt.kabel[index]))
                return;
            const kabel = projekt.kabel.map((k, i) => {
                const ids = kabelAdern(k).map(w => w.id);
                const hat = ids.includes(aderId);
                if (i === index && !hat)
                    return { ...k, adern: [...ids, aderId] };
                if (i !== index && hat)
                    return { ...k, adern: ids.filter(id => id !== aderId) };
                return k;
            });
            setzen({ ...projekt, kabel });
        }
        function grundrissBild() {
            const installation = ansicht === 'installation';
            const kabelPfad = (punkte) => punkte.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
            const kabel = installation ? projekt.kabel.map((k, i) => {
                const start = projekt.orte[k.von], ende = projekt.orte[k.nach];
                const d = kabelPfad([start, ...k.punkte, ende]);
                const laenge = werkstatt.kabellaenge(projekt, k);
                const ausgewaehlt = kabelWahl === i || (!!markiert && kabelAdern(k).some(a => a.id === markiert));
                const name = kabelName(k, i);
                const etikett = ([x, y]) => `<text class="ta-kabel-beschriftung"
          x="${Math.max(58, Math.min(762, x))}" y="${Math.max(48, Math.min(452, y - 19))}"
          text-anchor="middle" aria-hidden="true">${esc(name)}</text>`;
                return `<g class="ta-kabelweg" ${attrs('kabel-waehlen', String(i), name + ' · ' + k.von + ' bis ' + k.nach, kabelWahl === i)}>
          <title>${esc(name)} · ${k.von} bis ${k.nach}${laenge === null ? '' : ' · ' + meter(laenge)}</title>
          <path class="ta-kabeltreffer" d="${d}"/>
          <path class="ta-kabel${ausgewaehlt ? ' markiert' : ''}" data-kabel="${i}" d="${d}"/>
          ${etikett(start)}${etikett(ende)}</g>`;
            }).join('') : '';
            const kal = projekt.entwurf?.plan?.kalibrierung;
            const referenz = !installation && kal ? `<path class="ta-massstab" d="M${kal.von.join(' ')}L${kal.nach.join(' ')}"/>
        <text class="ta-masszahl" x="${(kal.von[0] + kal.nach[0]) / 2}" y="${(kal.von[1] + kal.nach[1]) / 2 - 7}">${meter(kal.meter)} als Referenz</text>` : '';
            const vorschau = installation && weg?.von
                ? `<path class="ta-kabel ta-kabel-offen" d="${kabelPfad([projekt.orte[weg.von], ...weg.punkte])}"/>` : '';
            const strecken = installation || ansicht === 'grundriss' ? (projekt.leitungswege ?? []).map(w => {
                const name = w.name?.trim() || w.id;
                const teile = w.punkte.slice(1).map((punkt, i) => {
                    const d = `M${w.punkte[i][0]} ${w.punkte[i][1]} L${punkt[0]} ${punkt[1]}`;
                    const gewaehlt = streckeWahl?.weg === w.id && streckeWahl.index === i;
                    const sichtbar = `<path class="ta-strecke${gewaehlt ? ' markiert' : ''}${streckeWahl && !gewaehlt ? ' abgeblendet' : ''}" d="${d}" aria-hidden="true"/>`;
                    return zeichenWeg ? sichtbar
                        : `<path class="ta-streckentreffer" d="${d}" ${attrs('strecke-waehlen', w.id + ':' + i, 'Strecke ' + (i + 1) + ' von Leitungsweg ' + name + ' auswählen', gewaehlt)}/>${sichtbar}`;
                }).join('');
                return teile + `<text class="ta-streckenname" x="${w.punkte[0][0] + 6}" y="${w.punkte[0][1] - 8}">${esc(name)}</text>`;
            }).join('') : '';
            const vorschauWeg = installation || ansicht === 'grundriss' ? (zeichenWeg?.length ?? 0) >= 2
                ? `<path class="ta-strecke ta-kabel-offen" d="${kabelPfad(zeichenWeg)}" aria-hidden="true"/>` : '' : '';
            return `<svg class="ta-plan ta-grundriss" viewBox="0 0 820 475" role="group" data-drag="${bearbeitbar() && !installation}" aria-label="${ansichten[ansicht].label}">
        <rect class="ta-raum" x="35" y="30" width="750" height="412"/>
        ${projekt.entwurf?.plan?.hintergrund ? `<image class="ta-planhintergrund" x="35" y="30" width="750" height="412" href="${projekt.entwurf.plan.hintergrund}"/>` : ''}
        ${modell.raeume.map((raum, i) => {
                const x = 35 + i * 750 / modell.raeume.length;
                return `${i && !projekt.entwurf?.plan?.marken.some(m => m.art === 'wand') && !projekt.entwurf?.plan?.hintergrund ? `<path class="ta-wand" d="M${x} 31V167 M${x} 252V442"/><path class="ta-tuer" d="M${x} 252h83 a83 83 0 0 0 -83 -83"/>` : ''}
            <text class="ta-raumtitel" x="${x + 24}" y="60">${esc(raum)}</text>`;
            }).join('')}
        ${planMarken(false)}${referenz}${kabel}${strecken}${vorschauWeg}${vorschau}
        ${geraete().map(id => {
                const [x, y] = projekt.orte[id];
                const aktiv = geraetAktiv(id);
                return `<g transform="translate(${x} ${y})" class="ta-ort${auswahl === id ? ' markiert' : ''}${aktiv ? ' aktiv' : ''}"
            ${attrs('geraet', id, id + ' · ' + modell.geraete[id], auswahl === id)}>
            <title>${id} · ${esc(modell.geraete[id] ?? id)}</title><circle r="17"/>
            <text x="0" y="4" text-anchor="middle">${id}</text>
            <text class="ta-ortname" x="0" y="35" text-anchor="middle">${id === 'T1' && !projekt.entwurf ? 'Verteiler / T1' : esc(modell.geraete[id] ?? id)}</text>
          </g>`;
            }).join('')}
        <g class="ta-ausrichtung">${ausrichtungsLinien()}</g>
      </svg>`;
        }
        const passtZuGeraet = (a) => auswahl && [a.von, a.nach ?? a.ziel]
            .some(p => modell.pinTeile.get(p)?.bmk === auswahl);
        function verdrahtungBild() {
            const arten = new Set(projekt.adern.map(leiterVon));
            if (leiterFilter && !arten.has(leiterFilter))
                leiterFilter = null;
            const sichtbar = leiterFilter ? projekt.adern.filter(a => a.id === markiert || leiterVon(a) === leiterFilter) : projekt.adern;
            const filter = arten.size > 1 && Array.from(arten).some(Boolean) ? `<div class="ta-leiterfilter" role="group" aria-label="Adern nach Kennzeichen filtern">
        ${aktion('leiter-filter', 'Alle Adern', '', `aria-pressed="${!leiterFilter}"`)}
        ${Object.keys(werkstatt.leiter).filter(art => arten.has(art)).map(art => aktion('leiter-filter', art, art, `aria-pressed="${leiterFilter === art}" title="${werkstatt.leiter[art]}"`)).join('')}
      </div>` : '';
            const auswahlWerkzeuge = bearbeitbar() && !stromzange && !werkstatt.fehlerAktiv(projekt)
                ? `<div class="ta-aderwahl" role="group" aria-label="Adern gemeinsam bearbeiten">
          ${aktion('aderwahl', 'Adern auswählen', '', `aria-pressed="${aderAuswahlAktiv}"`)}
          ${aderAuswahlAktiv ? `<span>${aderGruppe.size} ausgewählt</span>
            ${aktion('aderwahl-farben', 'Farbe ändern', '', aderGruppe.size ? '' : 'disabled')}
            ${aktion('aderwahl-kennzeichen', 'Kennzeichen ändern', '', aderGruppe.size ? '' : 'disabled')}` : ''}
        </div>` : '';
            return `${filter}${auswahlWerkzeuge}<div class="ta-tabelle"><table><caption>Adern und Klemmen</caption>
        <thead><tr><th scope="col">Ader</th><th scope="col">Von</th><th scope="col">Nach</th><th scope="col">Leiter</th><th scope="col">Kabel</th><th scope="col">Strom</th></tr></thead>
        <tbody>${sichtbar.map(a => `<tr data-ader="${a.id}" class="${a.id === markiert || passtZuGeraet(a) ? 'markiert' : ''}">
          <th scope="row">${aderAuswahlAktiv ? aktion('aderwahl-ader', a.id.slice(1), a.id, `role="checkbox" aria-checked="${aderGruppe.has(a.id)}" aria-label="Ader ${a.id.slice(1)} auswählen"`) : aktion('ader', a.id.slice(1), a.id, `aria-label="Ader ${a.id.slice(1)}"`)}</th>
          <td>${aktion('pin', esc(modell.pinNamen(a.von)), a.von)}</td>
          <td>${a.nach ? aktion('pin', esc(modell.pinNamen(a.nach)), a.nach) : '<span class="ta-offen">Offen</span>'}</td>
          <td>${leiterMarke(leiterVon(a))}${a.farbe ? farbpunkt(a.farbe) + esc(a.farbe) : ''}</td>
          <td>${projekt.kabel.flatMap((k, i) => kabelAdern(k).some(w => w.id === a.id) ? [esc(kabelName(k, i))] : []).join(', ') || '–'}</td>
          <td>${wert(stroeme.get(a.id), 'A')}</td></tr>`).join('')}</tbody></table></div>${klemmenBild()}`;
        }
        const kenn = (t) => t.klemmennummer === undefined ? t.id : 'Klemme ' + t.klemmennummer;
        function klemmenBild() {
            const leisten = werkstatt.klemmenLeisten(projekt);
            if (!leisten.length)
                return '';
            const bearb = bearbeitbar();
            const zelle = (pin) => {
                const liste = projekt.adern.filter(a => !a.bruecke && (a.von === pin || a.nach === pin));
                if (!liste.length)
                    return '<span class="ta-offen">Frei</span>';
                return liste.map(a => {
                    const gegen = a.von === pin ? a.nach : a.von;
                    return aktion('ader', 'Ader ' + esc(a.id.slice(1)) + ' zu ' + esc(gegen ? modell.pinNamen(gegen) : 'Offen'), a.id);
                }).join('<br>');
            };
            const bruecke = (t, naechste) => {
                const pin = t.id + ':1';
                const br = projekt.adern.find(a => a.bruecke && (a.von === pin || a.nach === pin));
                if (br) {
                    const partner = modell.teile.find(k => k.id === (br.von === pin ? br.nach : br.von).split(':')[0]);
                    const text = 'Brücke zu ' + esc(partner ? kenn(partner) : '');
                    return bearb ? aktion('klemme-bruecke', text + ' lösen', t.id, `aria-pressed="true" aria-label="${esc(kenn(t))}: ${text} lösen"`) : text;
                }
                if (!naechste)
                    return '–';
                return bearb ? aktion('klemme-bruecke', 'Brücke zur nächsten Klemme', t.id, `aria-pressed="false" aria-label="${esc(kenn(t))}: Brücke zur nächsten Klemme"`) : '–';
            };
            return `<section class="ta-klemmenleisten"><h2>Klemmenleisten</h2>${leisten.map(({ name, klemmen }) => `
        <h3>Leiste ${esc(name)}</h3>
        ${bearb ? `<div class="ta-reihe">${aktion('klemme-nummerieren', 'Klemmen nummerieren', name, `aria-label="Klemmen der Leiste ${esc(name)} nummerieren"`)}</div>` : ''}
        <div class="ta-tabelle"><table><caption>Leiste ${esc(name)}</caption>
          <thead><tr><th scope="col">Klemme</th><th scope="col">Von (Anschluss 1)</th><th scope="col">Nach (Anschluss 2)</th><th scope="col">Brücke</th>${bearb ? '<th scope="col">Reihenfolge</th><th scope="col">Leiste</th>' : ''}</tr></thead>
          <tbody>${klemmen.map((t, i) => `<tr data-klemme="${esc(t.id)}" class="${auswahl === t.bmk ? 'markiert' : ''}">
            <th scope="row">${aktion('klemme', esc(kenn(t)), t.id, `aria-label="${esc(kenn(t))} anzeigen" aria-pressed="${auswahl === t.bmk}"`)}</th>
            <td>${zelle(t.id + ':1')}</td>
            <td>${zelle(t.id + ':2')}</td>
            <td>${bruecke(t, klemmen[i + 1])}</td>
            ${bearb ? `<td>${aktion('klemme-hoch', 'nach oben', t.id, `aria-label="${esc(kenn(t))} nach oben"${i === 0 ? ' disabled' : ''}`)}
              ${aktion('klemme-runter', 'nach unten', t.id, `aria-label="${esc(kenn(t))} nach unten"${i === klemmen.length - 1 ? ' disabled' : ''}`)}</td>
              <td>${aktion('klemme-leiste', 'Leiste', t.id, `aria-label="Leiste von ${esc(kenn(t))} ändern"`)}</td>` : ''}
          </tr>`).join('')}</tbody></table></div>`).join('')}</section>`;
        }
        function klemmeInspektor(t) {
            const leiste = werkstatt.klemmenLeisten(projekt).find(g => g.klemmen.some(k => k.id === t.id));
            const anschluss = (nr) => {
                const pin = t.id + ':' + nr;
                const liste = projekt.adern.filter(a => a.von === pin || a.nach === pin);
                if (!liste.length)
                    return '<span class="ta-offen">frei</span>';
                return liste.map(a => {
                    const gegen = a.von === pin ? a.nach : a.von;
                    const text = gegen ? modell.pinNamen(gegen) : 'Offen';
                    return aktion('ader', (a.bruecke ? 'Brücke zu ' : 'Ader ' + esc(a.id.slice(1)) + ' zu ') + esc(text), a.id);
                }).join('<br>');
            };
            return `<h2>${esc(kenn(t))} · Leiste ${esc(leiste?.name ?? '')}</h2>
        <ul class="ta-kabelliste"><li>Anschluss 1: ${anschluss('1')}</li><li>Anschluss 2: ${anschluss('2')}</li></ul>`;
        }
        const neueAderOffen = () => !!ersterPin && modus === 'verdrahten' && bearbeitbar() && ansicht === 'stromlauf';
        const aderGruppeIds = () => [...aderGruppe].filter(id => projekt.adern.some(a => a.id === id));
        function neueAderLeiste() {
            if (!neueAderOffen())
                return '';
            const nummer = werkstatt.naechsteAder(projekt).slice(1);
            const farben = Object.keys(werkstatt.aderfarben).filter(werkstatt.istAderfarbe);
            return `<span class="ta-neue-ader-nummer">Ader ${esc(nummer)}</span>
        <label>Aderfarbe <select name="farbe">
          <option value="">Automatisch</option>${farben.map(f => `<option value="${esc(f)}"${f === neueAderfarbe ? ' selected' : ''}>${esc(f)}</option>`).join('')}
        </select></label>
        <label>Kennzeichen <select name="kennzeichen">
          <option value="">Automatisch</option>${Object.entries(werkstatt.leiter).map(([zeichen, name]) => `<option value="${zeichen}"${zeichen === neuesKennzeichen ? ' selected' : ''}>${zeichen} · ${esc(name)}</option>`).join('')}
        </select></label>`;
        }
        function aderGruppeLeiste() {
            const ids = aderGruppeIds();
            if (!ids.length || aderAuswahlAktiv)
                return '';
            return `<div class="ta-gruppenwerkzeuge ta-adergruppe" role="group" aria-label="Ausgewählte Adern">
        <span>${ids.length === 1 ? '1 Ader ausgewählt' : ids.length + ' Adern ausgewählt'}</span>
        ${bearbeitbar() ? aktion('ader-gruppe-farbe', 'Farbe …') + aktion('ader-gruppe-kennzeichen', 'Kennzeichen …') : ''}
      </div>`;
        }
        function werkzeuge() {
            const rueckText = rueck.length ? 'Rückgängig: ' + rueck[rueck.length - 1].text : 'Rückgängig';
            const vorText = vor.length ? 'Wiederholen: ' + vor[vor.length - 1].text : 'Wiederholen';
            const undo = aktion('undo', symbol('undo', 16), '', `aria-label="Rückgängig" title="${esc(rueckText)}" aria-description="${esc(rueckText)}" ${rueck.length ? '' : 'disabled'}`)
                + (projekt.entwurf ? aktion('redo', symbol('redo', 16), '', `aria-label="Wiederholen" title="${esc(vorText)}" aria-description="${esc(vorText)}" ${vor.length ? '' : 'disabled'}`) : '');
            const passt = eingepasst.has(ansicht);
            const formatLabel = passt ? 'Ganze Zeichenfläche' : 'Plan einpassen';
            const format = ansicht !== 'verdrahtung' ? aktion('einpassen', symbol('maximize', 18) + `<span>${passt ? 'Zeichenfläche' : 'Einpassen'}</span>`, '', `class="ta-einpassen" aria-label="${formatLabel}" title="${formatLabel}" aria-pressed="${passt}"`) : '';
            const zeichnenAktiv = modus === 'verdrahten' && !planBedienen && !stromzange;
            const bauteilDirekt = istGrafik() && zeichnenAktiv;
            const neu = bearbeitbar()
                ? aktion('teil-neu', symbol('plus', 16) + 'Bauteil', '', 'class="ta-hauptaktion" aria-label="Bauteil hinzufügen" title="Bauteil hinzufügen"') : '';
            const plan = planWerkzeuge();
            const verschieben = aktion('platzieren', 'Gerät verschieben', '', `aria-pressed="${platzieren}"`);
            let direkt, fach;
            const tatigkeitsAnsicht = ansicht === 'stromlauf' || ansicht === 'geraete';
            const tatigkeit = planBedienen ? 'bedienen' : zeichnenAktiv ? 'zeichnen' : 'messen';
            const bedienbar = tatigkeitsAnsicht && modell.bedienung.length > 0 && !(ansicht === 'geraete' && anschlussseite) && !werkstatt.fehlerAktiv(projekt);
            const wahlEintraege = [
                { id: 'zeichnen', name: 'verdrahten', label: 'Zeichnen', gesperrt: false },
                { id: 'bedienen', name: 'bedienen', label: 'Bedienen', gesperrt: !bedienbar },
                { id: 'messen', name: 'messen', label: 'Messen', gesperrt: false },
            ];
            const tabZiel = (wahlEintraege.find(w => w.id === tatigkeit && !w.gesperrt) ?? wahlEintraege.find(w => !w.gesperrt))?.id;
            const segment = tatigkeitsAnsicht ? `<div class="ta-taetigkeit" role="radiogroup" aria-label="Tätigkeit">
        ${wahlEintraege.map(w => aktion('modus', w.label, w.name, `role="radio" aria-checked="${tatigkeit === w.id}" tabindex="${tabZiel === w.id ? 0 : -1}"${w.gesperrt ? ' disabled' : ''}`)).join('')}
      </div>` : '';
            if (ansicht === 'grundriss') {
                direkt = verschieben + (bearbeitbar()
                    ? aktion('leitungsweg', zeichenWeg ? 'Leitungsweg abbrechen' : 'Leitungsweg zeichnen', '', `aria-pressed="${!!zeichenWeg}"`)
                        + (zeichenWeg ? aktion('leitungsweg-fertig', 'Leitungsweg fertig') : '') : '');
                fach = `${bearbeitbar() ? aktion('raeume', 'Räume beschriften') : ''}${plan}`;
            }
            else if (ansicht === 'installation') {
                direkt = aktion('kabel', weg ? 'Kabelweg abbrechen' : 'Kabelweg zeichnen', '', `aria-pressed="${!!weg}"`)
                    + aktion('leitungsweg', zeichenWeg ? 'Leitungsweg abbrechen' : 'Leitungsweg zeichnen', '', `aria-pressed="${!!zeichenWeg}"`)
                    + (zeichenWeg ? aktion('leitungsweg-fertig', 'Leitungsweg fertig') : '');
                fach = aktion('material', 'Materialliste öffnen');
            }
            else {
                const edit = bearbeitbar() && istGrafik() && zeichnenAktiv ? verschieben : '';
                const knoten = bearbeitbar() && ansicht === 'stromlauf' && zeichnenAktiv
                    ? aktion('abzweig', 'Abzweigung setzen', '', `aria-pressed="${knotenEin}"`) : '';
                const knick = bearbeitbar() && ansicht === 'stromlauf' && zeichnenAktiv && gespeicherteAder()?.nach
                    ? aktion('knick-setzen', 'Knickpunkt setzen', '', `aria-pressed="${knickEinfuegen}"`) : '';
                const farbname = neueAderfarbe ?? 'Automatisch';
                const farbwahl = !planBedienen && bearbeitbar() && modus === 'verdrahten' && !werkstatt.fehlerAktiv(projekt)
                    ? aktion('ader-farbe', farbpunkt(neueAderfarbe) + farbname, '', `aria-label="Aderfarbe für neue Adern: ${farbname}" title="Farbe für neue Adern"`) : '';
                const verdrahten = werkstatt.fehlerAktiv(projekt) ? ''
                    : aktion('modus', 'Verdrahten', 'verdrahten', `aria-pressed="${zeichnenAktiv}"`);
                const messen = aktion('modus', 'Spannung', 'messen', `aria-label="Spannung messen" title="Spannung messen" aria-pressed="${modus === 'messen' && !stromzange}"`);
                const durchgang = aktion('modus', 'Durchgang prüfen', 'durchgang', `aria-pressed="${modus === 'durchgang'}"`);
                const zange = werkstatt.fehlerAktiv(projekt) ? ''
                    : aktion('modus', 'Stromzange', 'stromzange', `aria-pressed="${stromzange}"`);
                const klemme = ansicht === 'geraete' && anschlussseite && ersterPin ? aktion('klemme-schema', 'Klemme im Schema') : '';
                const messwerkzeuge = messen + durchgang + zange;
                if (!tatigkeitsAnsicht) {
                    direkt = verdrahten + farbwahl + messwerkzeuge;
                    fach = plan;
                }
                else {
                    direkt = tatigkeit === 'zeichnen' ? farbwahl + klemme
                        : tatigkeit === 'messen' ? messwerkzeuge + klemme
                            : '<span class="ta-taetigkeit-hinweis">Schalter und Taster im Plan anklicken.</span>';
                    fach = (tatigkeit === 'messen' ? '' : messwerkzeuge) + edit + knoten + knick + plan;
                }
            }
            const zoomLeiste = ansicht === 'verdrahtung' ? '' : aktion('zoom', '−', 'minus', 'aria-label="Zoom verkleinern"')
                + aktion('zoom', '+', 'plus', 'aria-label="Zoom vergrössern"')
                + aktion('pan', 'Plan verschieben', '', `aria-pressed="${panoramamodus}"`);
            const mehr = bearbeitbar() && ansicht === 'stromlauf' && zeichnenAktiv
                ? aktion('gruppe', 'Mehrfachauswahl', '', `aria-pressed="${gruppenmodus}"`) : '';
            const gruppenLeiste = gruppenmodus && gruppe.size ? `<div class="ta-gruppenwerkzeuge" role="group" aria-label="Ausgewählte Bauteile">
        <span>${gruppe.size} ausgewählt</span>
        ${aktion('gruppenaktion', 'Gruppe kopieren', 'kopieren', 'title="Duplizieren (Strg+D)"')}
        ${aktion('gruppenaktion', 'Links ausrichten', 'links')}${aktion('gruppenaktion', 'Oben ausrichten', 'oben')}${aktion('gruppenaktion', 'Rechts ausrichten', 'rechts')}${aktion('gruppenaktion', 'Unten ausrichten', 'unten')}
        ${gruppe.size >= 3 ? aktion('gruppenaktion', 'Waagrecht verteilen', 'waagrecht') + aktion('gruppenaktion', 'Senkrecht verteilen', 'senkrecht') : ''}
      </div>` : '';
            const fokus = aktion('planfokus', symbol('panelL', 17) + '<span>Planfokus</span>', '', `class="ta-fokusknopf" aria-label="Planfokus" aria-pressed="${planfokus}" title="Mehr Platz für den Plan (Esc zum Beenden)"`);
            return {
                '.ta-werkzeuggruppe': segment + (bauteilDirekt ? neu : '') + (bearbeitbar() && ansicht === 'stromlauf'
                    ? aktion('schnellzeichnen', 'Schnell zeichnen', '', `aria-pressed="${schnellzeichnen}" title="Direkte Bauteilsuche und stabile Zeichenfläche"`) : '') + direkt + (ansicht === 'geraete'
                    ? aktion('anschlussseite', anschlussseite ? 'Gerätefront' : 'Anschlussseite', '', `aria-pressed="${anschlussseite}"`) : ''),
                '.ta-weitere-werkzeuge': `<div class="ta-menuegruppe">${bauteilDirekt ? '' : neu}${fach}${mehr}
            ${ansicht === 'stromlauf' && bearbeitbar() && zeichnenAktiv ? aktion('palette', 'Bauteilpalette', '', `aria-pressed="${paletteOffen}" aria-controls="ta-bauteilpalette" title="Bauteilpalette (Alt+1)" aria-keyshortcuts="Alt+1"`) : ''}
          </div>
          ${istGrafik() ? `<div class="ta-menuegruppe">
            ${aktion('leiter-sichtbar', 'Aderkennzeichen', '', `aria-pressed="${beschriften}"`)}
            ${aktion('adernummern', 'Adernummern', '', `aria-pressed="${adernummern}"`)}
          </div>` : ''}
          <div class="ta-menuegruppe">${zoomLeiste}${schnellAktiv() ? '' : undo}
            ${ansicht === 'stromlauf' ? aktion('schema-anschluss', 'Schema und Anschlussseite') : ''}
            ${aktion('vergleich', vergleich ? 'Vergleich schliessen' : 'Zweite Ansicht', '', `aria-pressed="${!!vergleich}"`)}
          </div>`,
                '.ta-verlauf': (schnellAktiv() ? undo : '') + format + fokus + aktion('inspektor', symbol('panelR', 16) + '<span>Anschlüsse</span>', '', `class="ta-anschlussknopf" aria-label="Anschlüsse" title="Anschlüsse und Messwerte (Alt+2)" aria-expanded="${inspektorOffen}"`),
                '.ta-gruppenleiste': gruppenLeiste + aderGruppeLeiste(),
                '.ta-neue-ader': neueAderLeiste()
            };
        }
        const simGueltig = () => ergebnis.ok && ergebnis.konvergiert !== false;
        function messErgebnis() {
            if (modus === 'durchgang' && versorgt)
                return 'Strom ausschalten';
            if (!ersterPin || !zweiterPin)
                return '';
            if (!simGueltig())
                return 'Messwert nicht bestimmbar';
            if (modus === 'messen')
                return wert(modell.spannung(projekt, ergebnis, ersterPin, zweiterPin), 'V');
            return modell.durchgang(projekt, ergebnis, ersterPin, zweiterPin) ? 'Durchgang' : 'Unterbrochen';
        }
        function schaltzustand() {
            const bedient = modell.bedienung.filter(b => !!stellungen[b.id]).map(b => b.id + ' gedrückt');
            const relais = Object.entries(ergebnis.spulen).filter(([, an]) => an).map(([id]) => id + ' angezogen');
            return [...bedient, ...relais].join(', ').slice(0, 120) || 'alles in Ruhe';
        }
        function protokollEintraege() {
            const schritte = werkstatt.fehlerAktiv(projekt)?.schritte ?? [];
            const diagnose = projekt.entwurf?.diagnoseStand?.messungen.map((wert, i) => ({
                art: schritte[i].art, von: schritte[i].von, nach: schritte[i].nach, wert
            })) ?? [];
            return [...(projekt.messungen ?? []), ...diagnose];
        }
        function zangeAnlegen(ader) {
            if (!versorgt) {
                hinweis = 'Schalte die Versorgung ein, um Strom zu messen.';
                return;
            }
            if (!ergebnis.ok || ergebnis.konvergiert === false) {
                hinweis = 'Kein gültiger Simulationszustand für die Strommessung.';
                return;
            }
            const eintrag = { ader: ader.id, leiter: leiterVon(ader), strom: stroeme.get(ader.id) ?? null,
                zustand: schaltzustand(), zeit: new Date().toISOString() };
            zangenAder = ader.id;
            zangenVerlauf = [...zangenVerlauf.filter(z => z.ader !== ader.id), eintrag].slice(-5);
            hinweis = `${eintrag.leiter ?? 'Ader ' + ader.id.slice(1)}: ${wert(eintrag.strom, 'A')}`;
        }
        function messanzeigeInhalt() {
            const zange = modus === 'messen' && stromzange;
            const gewaehlt = projekt.adern.find(a => a.id === zangenAder);
            const ergebnis = messErgebnis();
            const hauptwert = zange
                ? (!versorgt ? 'Schalte die Versorgung ein, um Strom zu messen.'
                    : !simGueltig() ? 'Messwert nicht bestimmbar' : gewaehlt ? `${leiterVon(gewaehlt) ?? 'Ader ' + gewaehlt.id.slice(1)}: ${wert(stroeme.get(gewaehlt.id) ?? null, 'A')} (live)` : 'Ader mit der Stromzange anklicken')
                : ergebnis === 'Unterbrochen' ? 'OL · Unterbrochen' : (ergebnis || 'Spitzen setzen');
            const spitzen = zange ? 'Stromzange · einen Leiter wählen' : `rot: ${ersterPin ? esc(modell.pinNamen(ersterPin)) : '—'} · schwarz: ${zweiterPin ? esc(modell.pinNamen(zweiterPin)) : '—'}`;
            const tabelle = zange && zangenVerlauf.length ? `<table class="ta-zangen"><caption>Vergleich · Werte zum Messzeitpunkt</caption>
        <thead><tr><th scope="col">Leiter</th><th scope="col">Ader</th><th scope="col">Strom</th><th scope="col">Schaltzustand</th></tr></thead>
        <tbody>${zangenVerlauf.map(z => `<tr><td>${esc(z.leiter ?? '—')}</td><td>${esc(z.ader.slice(1))}</td><td>${esc(wert(z.strom, 'A'))}</td><td>${esc(z.zustand)} · ${esc(new Date(z.zeit).toLocaleTimeString('de-CH'))}</td></tr>`).join('')}</tbody>
        </table>${aktion('zangen-leeren', 'Vergleich leeren')}` : '';
            return `<p class="ta-anzeige-wert">${esc(hauptwert)}</p><p class="ta-anzeige-spitzen">${spitzen}</p>${tabelle}`;
        }
        function multimeterMalen(aktiv) {
            const geraet = ui('.ta-messgeraet');
            const verlauf = ui('.ta-messverlauf');
            const anzeige = ui('.ta-messanzeige');
            geraet.hidden = !aktiv;
            verlauf.hidden = !aktiv || !messprotokollOffen;
            anzeige.hidden = !aktiv;
            if (aktiv) {
                const inhalt = messanzeigeInhalt();
                if (anzeige.innerHTML !== inhalt)
                    anzeige.innerHTML = inhalt;
            }
            if (!aktiv)
                return;
            const messbar = !stromzange && simGueltig() && !!ersterPin && !!zweiterPin && ersterPin !== zweiterPin && !(modus === 'durchgang' && versorgt);
            const bild = `${stromzange ? '' : aktion('messspitze', 'Rot', 'rot', `aria-label="Rote Messspitze setzen" aria-pressed="${messspitze === 'rot'}"`)
                + aktion('messspitze', 'Schwarz', 'schwarz', `aria-label="Schwarze Messspitze setzen" aria-pressed="${messspitze === 'schwarz'}"`)
                + aktion('messung-merken', 'Messwert übernehmen', '', messbar ? '' : 'disabled')}
        ${aktion('messverlauf', 'Messprotokoll', '', `aria-expanded="${messprotokollOffen}"`)}`;
            if (geraet.innerHTML !== bild)
                geraet.innerHTML = bild;
            if (!messprotokollOffen)
                return;
            const liste = protokollEintraege();
            const eigene = projekt.messungen?.length ?? 0;
            const name = (pin) => modell.istPin(pin) ? modell.pinNamen(pin) : pin;
            const zeilen = liste.map((m, i) => {
                const nr = i + 1;
                const wertText = typeof m.wert === 'boolean' ? (m.wert ? 'Durchgang' : 'Unterbrochen') : wert(m.wert, 'V');
                const zeit = m.zeit ? new Date(m.zeit).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }) : '';
                const zustand = [m.zustand ?? '', zeit].filter(Boolean).join(' · ') || '–';
                const aktionZelle = i < eigene
                    ? aktion('messung-entfernen', 'Entfernen', String(i), `aria-label="Messung ${nr} entfernen"`)
                    : '<span>Teil der Diagnose</span>';
                return `<tr><th scope="row">${nr}</th>
          <td>${aktion('messung-zeigen', esc(name(m.von) + ' ↔ ' + name(m.nach)), String(i), modell.istPin(m.von) && modell.istPin(m.nach) ? '' : 'disabled')}</td>
          <td>${m.art === 'durchgang' ? 'Durchgang' : 'Spannung'}</td>
          <td>${esc(wertText)}</td><td>${esc(zustand)}</td><td>${aktionZelle}</td></tr>`;
            }).join('');
            const inhalt = `<h2>Messprotokoll</h2>${liste.length ? `<table class="ta-messtabelle">
        <caption>Gespeicherte Messwerte</caption>
        <thead><tr><th scope="col">Nr.</th><th scope="col">Messstelle</th><th scope="col">Art</th>
          <th scope="col">Wert</th><th scope="col">Schaltzustand</th><th scope="col">Aktion</th></tr></thead>
        <tbody>${zeilen}</tbody></table>`
                : '<p>Übernimm einen Messwert, um ihn hier wiederzufinden.</p>'}
        <div class="ta-reihe">${aktion('messung-leeren', 'Protokoll leeren', '', eigene ? '' : 'disabled')}</div>`;
            if (verlauf.innerHTML !== inhalt)
                verlauf.innerHTML = inhalt;
        }
        function planstatusMalen() {
            const sichtbar = istGrafik() || ansicht === 'verdrahtung';
            const messung = sichtbar && modus !== 'verdrahten';
            const ader = stromzange ? projekt.adern.find(a => a.id === zangenAder) : !messung ? gespeicherteAder() : undefined;
            const strom = ader && stroeme.get(ader.id);
            const leiter = ader && leiterVon(ader);
            const zustand = ader && ((strom ?? 0) > 0 ? 'Strom fliesst'
                : strom === 0 && spannungsAdern.has(ader.id) ? 'Nur Spannung' : !ader.nach ? 'Offenes Ende' : strom === 0 ? 'Kein Stromfluss' : '');
            const direkterPfad = !!auswahl && (planBedienen || modus === 'messen') && verbraucherBmk(auswahl);
            const pfad = istGrafik() && !stromzange && !markiert && !ersterPin && !werkstatt.fehlerAktiv(projekt)
                && (fokusAdern.size > 0 || stromwegZiel === auswahl || direkterPfad) ? auswahl : null;
            const kontakt = pfad && versorgt && !fokusAdern.size && !werkstatt.fehlerAktiv(projekt)
                ? modell.offenerVersorgungskontakt(projekt, ergebnis, pfad) : null;
            const kontaktTeil = kontakt && modell.pinTeile.get(kontakt.von);
            let pfadInfo = pfad ? modell.geraete[pfad] ?? pfad : '';
            if (pfad && !fokusAdern.size) {
                pfadInfo = !versorgt ? 'Versorgung ist ausgeschaltet.'
                    : !ergebnis.ok || ergebnis.konvergiert === false ? 'Stromweg ist nicht bestimmbar.'
                        : 'Für dieses Gerät ist kein geschlossener Stromweg sichtbar.';
            }
            const spitzen = ersterPin
                ? `<span class="ta-messpunkt ta-rot">${esc(modell.pinNamen(ersterPin))}</span> → ` +
                    (zweiterPin ? `<span class="ta-messpunkt ta-schwarz">${esc(modell.pinNamen(zweiterPin))}</span>` : 'Zweite Klemme wählen')
                : 'Erste Klemme wählen';
            const kabel = ansicht === 'installation' && kabelWahl !== null ? projekt.kabel[kabelWahl] : undefined;
            const inhalt = stromzange && ader ? `<div><b>Stromzange · Ader ${esc(ader.id.slice(1))}${leiter ? ' · ' + leiter : ''}</b>
        <p>${esc(modell.pinNamen(ader.von))} → ${ader.nach ? esc(modell.pinNamen(ader.nach)) : 'Offen'}</p></div>
        <strong class="ta-wert">${esc(versorgt && simGueltig() ? wert(strom, 'A') : '—')}</strong>` : stromzange ? '' : kabel ? `<div><b>${esc(werkstatt.kabelName(kabel, kabelWahl))}</b>
        <span>${esc(kabel.von)} → ${esc(kabel.nach)} · ${meter(werkstatt.kabellaenge(projekt, kabel))}</span>
        ${kabel.typ ? `<p>${esc(kabel.typ)}</p>` : ''}
        ${kabelAdern(kabel).length ? '<ul class="ta-kabelzuordnung">' + kabelAdern(kabel).map(a => '<li>' + farbpunkt(a.farbe) + esc(aderName(a)) + '</li>').join('') + '</ul>' : '<p>Keine Adern zugeordnet.</p>'}</div>`
                : messung && !pfad ? `<div><b>${modus === 'messen' ? 'Spannungsmessung' : 'Durchgangsprüfung'}</b>
        <p>${spitzen}</p></div><strong class="ta-wert">${esc(messErgebnis())}</strong>`
                    : ader ? `<div><b>Ader ${esc(ader.id.slice(1))}${leiter ? ' · ' + leiter : ''}</b>
          ${zustand ? `<span>${zustand}</span>` : ''}
          ${bearbeitbar() ? aktion('ader-farbe', farbpunkt(ader.farbe) + 'Ader ' + esc(ader.id.slice(1)) + ' umfärben', ader.id) : ''}
          <p>${esc(modell.pinNamen(ader.von))} → ${ader.nach ? esc(modell.pinNamen(ader.nach)) : 'Offen'}
            ${ansicht === 'installation' && !projekt.kabel.some(k => kabelAdern(k).includes(ader)) ? ' · Kein Kabelweg zugeordnet' : ''}</p></div>
          <strong class="ta-wert${(strom ?? 0) > 0 ? ' ta-stromwert' : ''}">${esc(wert(strom, 'A'))}</strong>`
                        : pfad ? `<div><b>${direkterPfad ? 'Strompfad von ' : 'Stromweg · '}${esc(pfad)}</b><span>${esc(pfadInfo)}</span>${kontakt && kontaktTeil ? aktion('kontakt-sprung', 'Offener Kontakt · ' + esc(modell.pinNamen(kontakt.von)) + ' → ' + esc(modell.pinNamen(kontakt.nach)), kontaktTeil.id, 'class="ta-planaktion"') : ''}</div>`
                            : '';
            const leiste = ui('.ta-planstatus');
            const meldung = ui('.ta-planmeldung');
            const mehrfach = aderGruppeIds().length;
            const text = inhalt || (mehrfach ? '<div><b>Mehrfachauswahl</b><span>Esc hebt die Auswahl auf</span></div>' : '');
            leiste.hidden = !text;
            if (meldung.innerHTML !== text)
                meldung.innerHTML = text;
            const leeren = ui('[data-aktion="plan-auswahl-leeren"]');
            leeren.hidden = (messung && !ersterPin && !pfad) || (stromzange && !ader);
            const name = messung && !pfad ? 'Messpunkte zurücksetzen' : 'Auswahl aufheben';
            leeren.setAttribute('aria-label', name);
            leeren.title = name;
            multimeterMalen(messung);
        }
        function planAuswahlLeeren() {
            auswahl = teilAuswahl = markiert = offen = ersterPin = zweiterPin = zielPin = null;
            aderGruppe.clear();
            kabelWahl = stromwegZiel = null;
            messspitze = null;
            aktualisieren(false);
            const ziel = modus === 'verdrahten'
                ? ui('.ta-haupt') : wurzel.querySelector(`.ta-werkzeuggruppe [data-id="${modus}"][aria-pressed="true"]`) ?? ui('.ta-haupt');
            ziel.focus({ preventScroll: true });
        }
        function kabelWahlFeld(a) {
            if (!projekt.kabel.length)
                return '<p><small>Lege im Installationsplan einen Kabelweg an, um die Ader zuzuordnen.</small></p>';
            const aktuell = projekt.kabel.findIndex(k => kabelAdern(k).some(w => w.id === a.id));
            return `<label class="ta-kabelwahl"><span>Kabel</span> <select data-kabel-ader="${a.id}" aria-label="Kabel">
        <option value="">Kein Kabel</option>
        ${projekt.kabel.map((k, i) => `<option value="${i}"${i === aktuell ? ' selected' : ''}>${esc(kabelName(k, i))} · ${esc(k.von)} → ${esc(k.nach)}</option>`).join('')}
      </select></label>`;
        }
        function warumBlock() {
            if (!auswahl || gespeicherteAder() || werkstatt.fehlerAktiv(projekt) || !verbraucherBmk(auswahl) || geraetAktiv(auswahl))
                return '';
            if (warumAuswahl !== auswahl)
                return aktion('warum', 'Warum läuft ' + auswahl + ' nicht?', auswahl);
            const ausgeloest = Object.keys(schutz).filter(id => schutz[id]);
            const befund = modell.warumOhne(projekt, ergebnis, auswahl, ausgeloest);
            if (!befund)
                return '<h2>Warum läuft ' + esc(auswahl) + ' nicht?</h2><p>Keine Unterbrechung gefunden.</p>';
            return `<h2>Warum läuft ${esc(auswahl)} nicht?</h2><p class="ta-befund">${esc(befund.satz)}</p>
        ${aktion('warum-zeigen', 'Zeigen', befund.ziele.join(','))}`;
        }
        function inspektor() {
            const gewaehlterWeg = streckeWahl ? projekt.leitungswege?.find(w => w.id === streckeWahl.weg) : undefined;
            if (gewaehlterWeg)
                return streckenInspektor(gewaehlterWeg);
            const a = gespeicherteAder();
            const t = teilGewahlt();
            const spule = t && modell.teile.find(k => k.bmk === t.bmk && k.zeichen.startsWith('spule'));
            const kontaktspiegel = spule && modell.kontakte(ergebnis).filter(k => modell.pinTeile.get(k.von)?.bmk === spule.bmk && modell.pinTeile.get(k.von)?.zeichen.startsWith('schuetz-'));
            const teilAktionen = bearbeitbar() && t && !stromzange ? `<div class="ta-bauteile">
        ${aktion('teil-bearbeiten', 'Bauteil bearbeiten')}
        ${aktion('teil-ersetzen', 'Bauteil ersetzen')}
        ${aktion('kennzeichen', 'Kennzeichen ändern', t.bmk)}
        ${werkstatt.austauschErsatz(t).length ? aktion('austauschen', 'Gerät austauschen') : ''}
        ${ansicht === 'stromlauf' ? aktion('teil-drehen', '90° drehen') : ''}
        ${istGrafik() || ansicht === 'grundriss' ? aktion('position', 'Position eingeben') : ''}
        ${ansicht === 'stromlauf' ? `<label class="ta-kreis-wahl">Stromkreis <select data-kreis-teil="${esc(t.id)}">${[['', 'Automatisch'], ['haupt', 'Hauptstromkreis'], ['steuer', 'Steuerstromkreis']].map(([wert, text]) => `<option value="${wert}"${(t.kreis ?? '') === wert ? ' selected' : ''}>${text}</option>`).join('')}</select></label>` : ''}
        ${aktion('teil-loeschen', 'Bauteil entfernen')}</div>` : '';
            const abzweigAktion = bearbeitbar() && ersterPin && Object.hasOwn(modell.knoten, ersterPin)
                ? aktion('knoten-loeschen', 'Abzweigung entfernen', ersterPin) : '';
            const diagnose = [];
            const belegt = new Set(projekt.adern.filter(k => k.nach).flatMap(k => [k.von, k.nach]));
            const lose = new Map();
            for (const k of projekt.adern) {
                if (k.nach)
                    continue;
                if (!belegt.has(k.ziel) && !lose.has(k.ziel))
                    lose.set(k.ziel, k);
            }
            for (const [pin, k] of lose) {
                diagnose.push(aktion('pruefe', esc(modell.pinNamen(pin)) + ' ist offen', k.id));
            }
            for (const k of projekt.adern) {
                if (!k.nach)
                    continue;
                const soll = modell.vorlagenZiel(k);
                if (soll && k.nach !== soll) {
                    diagnose.push(aktion('pruefe', 'Ader ' + k.id.slice(1) + ' · Vorlage: ' + esc(modell.pinNamen(soll)), k.id));
                }
            }
            const messen = modus !== 'verdrahten' && (istGrafik() || ansicht === 'verdrahtung');
            const lernfehler = werkstatt.fehlerAktiv(projekt);
            const fehlersuche = !lernfehler && t && (istGrafik() || ansicht === 'verdrahtung') ? modell.diagnose(projekt, ergebnis, t) : null;
            const messPaar = (a, b) => a + '|' + b;
            const motor = t?.katalog === 'motorbrett' ? modell.motorwerte(projekt, ergebnis, t) : null;
            const pe = motor && t && !lernfehler ? modell.schutzleiterPruefung(projekt, t.id + ':PE', versorgt) : null;
            const peTexte = { versorgung: 'Versorgung ausschalten, um die PE-Verbindung zu prüfen.',
                unbekannt: 'Kein geeignetes PE-Bezugsnetz im Modell.',
                verbunden: 'PE-Verbindung zur Quelle vorhanden.',
                unterbrochen: 'Keine durchgehende PE-Verbindung zur Quelle.',
                fehlverbindung: 'Fehlverbindung: PE ist mit einem anderen Anschluss der Quelle oder des Motors verbunden.',
                mehrdeutig: 'Mehrere PE-Bezugsnetze verbunden; Zuordnung nicht eindeutig.' };
            const bemerkung = t?.katalog === 'motorbrett' ? 'Drei gleich grosse ohmsche Wicklungen. Die Übung nach Kapitel 15.1 zeigt Strangspannung und Aderstrom.'
                : t?.katalog === 'fi' ? 'Auslösung bei Überschreiten des Differenzstroms. Die Zeigersumme aller belegten FI-Pole wird ausgewertet.'
                    : t?.katalog === 'sicherung' || t?.katalog === 'leitungsschutz' ? 'Vereinfachte Sofortauslösung bei Überschreiten der eingestellten Stromschwelle.'
                        : t && werkstatt.istDrehstromMotorschutz(t) ? 'Das Übungsmodell trennt alle drei Phasen, sobald eine Phase die eingestellte Schwelle überschreitet.'
                            : t?.katalog === 'motor' ? 'Motor als Wirkwiderstand. Drehzahl und Anlaufstrom werden nicht berechnet.'
                                : t?.katalog === 'treppenautomat' ? '24-V-Modell mit getrenntem Ausgangskontakt. Die Nachlaufzeit beginnt beim Loslassen.'
                                    : t?.katalog === 'stromstoss' ? 'Jeder neue Tastimpuls wechselt den Kontaktzustand.'
                                        : t?.katalog === 'motorschutz' ? 'Thermisch verzögert: löst erst aus, wenn der Strom länger als die Verzögerung über In liegt.'
                                            : t?.katalog === 'wahlschalter' ? 'Drei Stellungen: in Stellung 1 verbindet C mit 1, in Stellung 2 mit 2, in 0 mit nichts.'
                                                : t?.katalog === 'endschalter' ? 'Positionsschalter: bleibt in seiner Stellung stehen, bis man ihn von Hand umlegt.' : '';
            const klemmeInfo = !a && !messen && t?.katalog === 'reihenklemme' ? klemmeInspektor(t) : '';
            return `
        ${aktion('zum-plan', symbol('arrowL', 16) + 'Zum Plan', '', 'class="ta-sprung"')}
        <h2>${messen ? (modus === 'messen' ? 'Spannungsmessung' : 'Durchgangsprüfung') : 'Auswahl'}</h2>
        ${messen ? (modus === 'durchgang' && versorgt ? '<p>Schalte zuerst die Versorgung aus.</p>'
                : zweiterPin ? (modus === 'messen' ? '<small>Effektivwert</small>' : '<small>Adern und geschlossene Kontakte</small>') : '')
                : a && !stromzange ? `${leiterVon(a) ? `<p class="ta-aderart">${leiterMarke(leiterVon(a))} ${a.kennzeichen === undefined ? 'Automatisch' : 'Manuell'}</p>` : ''}
          ${offen && a.nach && offen !== a.nach ? `<p class="ta-fehlerziel">Vorlage: ${esc(modell.pinNamen(offen))}</p>` : ''}
          ${lernfehler ? '' : a.nach ? aktion('abziehen', 'Ader abziehen') : aktion('anschliessen', 'Lose Ader anschliessen')}
          ${bearbeitbar() ? aktion('ader-kennzeichen', 'Aderkennzeichen ändern', a.id) : ''}
          ${bearbeitbar() && (ansicht === 'stromlauf' || ansicht === 'verdrahtung') ? kabelWahlFeld(a) : ''}
          ${a.nach && bearbeitbar() ? aktion('strommesser', 'Amperemeter in Ader einsetzen') : ''}
          ${projekt.entwurf && !lernfehler ? aktion('ader-loeschen', 'Ader entfernen') : ''}`
                    : auswahl ? `<p><b>${auswahl}</b> · ${esc(modell.geraete[auswahl] ?? auswahl)}</p>`
                        : '<p>Wähle ein Gerät oder eine Ader.</p>'}
        <div class="ta-bauteile" role="group" aria-label="Geräte">
          ${geraete().map(id => aktion('geraet', id, id, `aria-pressed="${id === auswahl}" title="${esc(modell.geraete[id] ?? id)}"`)).join('')}
        </div>
        ${auswahl && (istGrafik() || ansicht === 'verdrahtung')
                ? `<div class="ta-bauteile" role="group" aria-label="Klemmen von ${auswahl}">
              ${geraetPins(auswahl).map(p => aktion('pin', esc(modell.pinNamen(p)), p, `aria-pressed="${p === ersterPin || p === zweiterPin}"`)).join('')}</div>` : ''}
        ${!a && !messen && t?.katalog === 'amperemeter' ? `<strong class="ta-wert">${wert(ergebnis.werte[t.id]?.Ibetrag, 'A')}</strong><small>Strom in Reihe</small>` : ''}
        ${motor ? `<h2>Motorenklemmenbrett · ${motor.art}</h2><ul class="ta-kabelliste">
          ${motor.wicklungen.map(w => `<li>${w.nr}1–${w.nr}2 · ${wert(w.volt, 'V')} · ${wert(w.ampere, 'A')}</li>`).join('')}</ul>
          ${!lernfehler ? `<p><b>Drehfeld:</b> ${motor.phasefolge === 'rechts' ? 'Rechtslauf' : motor.phasefolge === 'links' ? 'Linkslauf' : 'Nicht bestimmt'}</p>
            <p>${motor.einspeisung.map(v => esc(v.phase + ' → ' + (v.nr ?? '—'))).join(' · ')}</p>
            <small>Modell aus Phasenfolge und Verdrahtung; keine berechnete mechanische Drehzahl.</small>` : ''}
          ${!lernfehler && motor.fehlt ? `<p>${motor.fehlt.phase} fehlt am Klemmenbrett oder ist nicht eindeutig zugeordnet.</p>` : ''}
          ${aktion('messpaar', 'Wicklung U messen', messPaar(t.id + ':U1', t.id + ':U2'))}
          ${aktion('messpaar', 'Wicklung V messen', messPaar(t.id + ':V1', t.id + ':V2'))}
          ${aktion('messpaar', 'Wicklung W messen', messPaar(t.id + ':W1', t.id + ':W2'))}
          ${pe ? `<section aria-label="Virtuelle Schutzleiterprüfung"><h3>PE-Verbindungsprüfung</h3>
            <p role="status" data-pe-status="${pe.status}">${esc(peTexte[pe.status])}</p>
            ${pe.quellen.length === 1 && pe.status === 'verbunden' ? aktion('pe-messpaar', 'PE-Durchgang prüfen', messPaar(pe.quellen[0], t.id + ':PE')) : ''}
            <small>Nur Topologie des Lernmodells. Kein Messwert in Ohm und kein Nachweis für eine reale Installation.</small></section>` : ''}` : ''}
        ${spule && kontaktspiegel?.length ? `<h2>Spule und Kontakte · ${esc(spule.bmk)}</h2>
          <div class="ta-bauteile">${aktion('kontakt-sprung', 'Spule zeigen', spule.id)}
          ${kontaktspiegel.map(k => aktion('kontakt-sprung', esc(modell.pinNamen(k.von) + ' ↔ ' + modell.pinNamen(k.nach) + (k.zu ? ' · geschlossen' : ' · offen')), modell.pinTeile.get(k.von).id)).join('')}</div>` : ''}
        ${bemerkung ? `<small>${bemerkung}</small>` : ''}
        ${t && !a && !messen && werteAnzeige(teilWerte(t)) ? `<p class="ta-geraetewerte">${esc(werteAnzeige(teilWerte(t)))}</p>` : ''}
        ${klemmeInfo}${teilAktionen}${abzweigAktion}${warumBlock()}
        ${fehlersuche && !messen && !a ? `<h2>Fehlersuche am Bauteil</h2>
          <p>${!versorgt ? 'Versorgung ist ausgeschaltet.' : fehlersuche.versorgt ? 'Strom fliesst durch das Bauteil.'
                : fehlersuche.offen ? 'Eine lose Ader liegt am Anschlussweg dieses Bauteils.'
                    : fehlersuche.kontakt ? 'Ein offener Kontakt liegt am Anschlussweg dieses Bauteils.'
                        : 'Kein Laststrom. Miss die Spannung an den Bauteilklemmen.'}</p>
          <div class="ta-reihe">${aktion('messpaar', 'Spannung am Bauteil messen', messPaar(...fehlersuche.pins))}
          ${fehlersuche.offen && !fehlersuche.versorgt ? aktion('pruefe', 'Lose Ader zeigen', fehlersuche.offen.id)
                : fehlersuche.kontakt && !fehlersuche.versorgt ? aktion('messpaar', 'Am offenen Kontakt messen', messPaar(fehlersuche.kontakt.von, fehlersuche.kontakt.nach))
                    + aktion('kontakt-zeigen', 'Offenen Kontakt zeigen', messPaar(fehlersuche.kontakt.von, fehlersuche.kontakt.nach)) : ''}</div>` : ''}
        ${ansicht === 'installation' && projekt.kabel.length ? `<h2>Kabelwege</h2><ul class="ta-kabelliste">
          ${projekt.kabel.map((k, i) => `<li class="${kabelWahl === i ? 'markiert' : ''}"><b>${esc(kabelName(k, i))}</b> · ${k.von} → ${k.nach} · ${meter(werkstatt.kabellaenge(projekt, k))}${k.typ ? ' · ' + esc(k.typ) : ''}
            <small>Adern: ${kabelAdern(k).map(w => esc(aderName(w))).join('; ') || 'keine zugeordnet'}</small>
            ${aktion('kabel-name', 'Kabel benennen', String(i), `aria-label="Kabel benennen: ${esc(kabelName(k, i))}"`)}
            ${aktion('kabel-adern', 'Adern zuordnen', String(i), `aria-label="Adern dem Kabelweg ${k.von} bis ${k.nach} zuordnen"`)}
            ${aktion('kabel-typ', 'Kabeltyp', String(i), `aria-label="Kabeltyp von ${k.von} bis ${k.nach}"`)}${aktion('kabel-loeschen', 'Entfernen', String(i), `aria-label="Kabelweg ${k.von} bis ${k.nach} entfernen"`)}</li>`).join('')}</ul>` : ''}
        ${(!lernfehler && diagnose.length) || (!lernfehler && ergebnis.anschlussfehler.length) || !ergebnis.ok || ergebnis.konvergiert === false
                ? `<h2>Anschlussprüfung</h2>${!ergebnis.ok ? `<p>${esc(ergebnis.fehler)}</p>` : ''}
             ${!lernfehler ? ergebnis.anschlussfehler.map(f => {
                    const teileIds = f.teile.map(n => modell.teile.find(t => t.bmk === n || t.id === n)).filter(t => !!t);
                    const ids = teileIds.flatMap(t => {
                        const adern = projekt.adern.filter(k => k.nach && teileIds.length && (k.von.startsWith(t.id + ':') || k.nach.startsWith(t.id + ':'))).map(k => k.id);
                        return adern.length ? adern : t.klemmen.map(nr => t.id + ':' + nr);
                    });
                    return `<p>${esc(f.was)}</p>${ids.length ? aktion('warum-zeigen', 'Zeigen', [...new Set(ids)].join(',')) : ''}`;
                }).join('') : ''}
             ${ergebnis.konvergiert === false ? '<p>Die Schaltung hat keinen stabilen Zustand erreicht.</p>' : ''}
             ${!lernfehler && diagnose.length ? `<details ${offen || projekt.art === 'fehler' ? 'open' : ''}><summary>${diagnose.length} Anschluss-Hinweise</summary><div class="ta-diagnose">${diagnose.join('')}</div></details>` : ''}` : ''}`;
        }
        function anleitung() {
            if (stromzange)
                return '';
            if (lernBauteil)
                return 'Tippe auf den Plan, um ' + lernBauteil + ' einzusetzen.';
            if (gruppenmodus)
                return gruppe.size ? 'Zieh ein markiertes Bauteil, um die Auswahl zu verschieben.'
                    : 'Zieh einen Rahmen auf oder tippe die gewünschten Bauteile an.';
            if (palettenTeil)
                return schnellAktiv() ? 'Bauteil platzieren · Umschalt: mehrfach einsetzen · Esc: abbrechen.' : 'Tippe auf die Zeichenfläche, um das Bauteil einzusetzen.';
            if (zeichenwerkzeug === 'kalibrierung')
                return linienStart
                    ? 'Wähle das Ende der bekannten Strecke.' : 'Wähle den Anfang einer Strecke mit bekannter Länge.';
            if (zeichenwerkzeug)
                return linienStart ? 'Wähle den Endpunkt der Linie.' : 'Wähle den Startpunkt der Linie.';
            if (knickEinfuegen)
                return 'Tippe auf den Ort des Knickpunkts. Danach kannst du ihn ziehen oder antippen.';
            if (knotenEin)
                return 'Tippe auf eine Ader zum Verzweigen oder auf eine freie Stelle für einen neuen Knoten.';
            if (platzieren && istGrafik())
                return auswahl ? 'Tippe auf den neuen Standort.' : 'Wähle zuerst ein Bauteil.';
            if (bearbeitbar() && !modell.teile.length)
                return 'Wähle «Bauteil hinzufügen», um deine Schaltung zu beginnen.';
            if (ansicht === 'grundriss')
                return platzieren
                    ? auswahl ? 'Tippe auf den neuen Standort im Grundriss.' : 'Wähle ein Gerät zum Verschieben.'
                    : 'Wähle ein Gerät, um seinen Standort zu sehen.';
            if (ansicht === 'installation')
                return weg
                    ? weg.von ? 'Setze Wegpunkte im Grundriss und wähle das Zielgerät.' : 'Wähle den Start des Kabelwegs.'
                    : 'Kabelwege zeigen die Verlegung im Gebäude.';
            if (modus !== 'verdrahten')
                return '';
            if (offen && gespeicherteAder()?.nach === null)
                return 'Wähle die Zielklemme für das lose Aderende.';
            if (ersterPin)
                return 'Wähle die zweite Klemme.';
            return '';
        }
        function aktualisieren(rechnen = true) {
            if (rechnen)
                neuRechnen();
            const aktiv = document.activeElement;
            const fokus = aktiv && wurzel.contains(aktiv) ? aktiv.dataset : undefined;
            const imBild = !!aktiv?.closest('.ta-bild');
            const warOffen = !!wurzel.querySelector('.ta-inspektor details[open]');
            const scroll = ui('.ta-bild');
            const [scrollLinks, scrollOben] = sichtWiederherstellen ?? [scroll.scrollLeft, scroll.scrollTop];
            sichtWiederherstellen = null;
            const gruppe = projekte.filter(p => werkstatt.aufgabeVon(p) === aufgabe);
            const waehle = gruppe.some(p => p.id === projekt.id) ? gruppe : gruppe.concat(projekt);
            aufgabenFeld.value = aufgabe;
            ui('.ta-projektmenue').inert = !!lernvorschau;
            ui('h1').textContent = modell.titel;
            ui('.ta-beschreibung').textContent = modell.beschreibung;
            ui('.ta-temp').hidden = ui('.ta-temp-knopfe').hidden = !modell.temperatur;
            ui('.ta-zeit').hidden = !modell.zeitAngaben.length;
            const label = modell.zeitAngaben.map(([id, dauer]) => (modell.teile.some(t => t.bmk === id && t.katalog === 'treppenautomat') ? 'Restzeit ' : '')
                + Math.floor(uhren[id] ?? 0) + ' / ' + dauer + ' s · ' + id).join(' | ');
            if (ui('#ta-zeitstand').textContent !== label)
                ui('#ta-zeitstand').textContent = label;
            ui('[data-aktion="zeit"]').disabled = !modell.zeitAngaben.some(([id]) => modell.zeitLaeuft(id, ergebnis, uhren));
            ui('.ta-temp small').textContent = projekt.entwurf ? 'Temperaturkontakte verwenden ihre eingestellte Schwelle.' : 'Beispielschwelle 50 °C';
            ui('.ta-vorlagen').hidden = !!projekt.entwurf;
            ui('[data-aktion="projekt-name"]').hidden = !bearbeitbar();
            ui('[data-aktion="geraet-erstellen"]').hidden = !bearbeitbar();
            const startWerkstatt = ui('[data-aktion="start-werkstatt"]');
            const istStart = Store.getMeta('startAnsicht') === 'elektro-werkstatt';
            startWerkstatt.textContent = istStart ? 'Werkstatt beim Start ✓' : 'Werkstatt beim Start öffnen';
            startWerkstatt.setAttribute('aria-pressed', String(istStart));
            const autorBereich = ui('.ta-autor');
            const autorPosition = ui(projekt.entwurf?.lernkopie ? '.ta-ansichtsbereich' : '.ta-quellen');
            if (autorBereich.nextElementSibling !== autorPosition)
                autorPosition.before(autorBereich);
            autorBereich.hidden = !projekt.entwurf;
            const autor = autorHtml();
            if (autorBereich.innerHTML !== autor)
                autorBereich.innerHTML = autor;
            const schalter = modell.bedienung.map(b => {
                const an = !!stellungen[b.id];
                const name = b.art === 'wahl' ? b.name + ' · ' + (aufgabe === 'ruf' ? (an ? 'Werkstatt' : 'Büro') : (an ? '2' : '1')) : b.name;
                return aktion('bedienen', esc(name), b.id, `aria-pressed="${an}"`);
            }).join('');
            if (ui('.ta-schalter').innerHTML !== schalter)
                ui('.ta-schalter').innerHTML = schalter;
            const eintraege = waehle.map((p, i) => `<option value="${p.id}">${esc(titel(p))}${p.entwurf ? '' : ' · Projekt ' + (i + 1)}</option>`).join('');
            if (projektFeld.innerHTML !== eintraege)
                projektFeld.innerHTML = eintraege;
            projektFeld.value = projekt.id;
            const letzteIds = Store.getMeta(speicherZuletzt, []);
            const letzte = Array.isArray(letzteIds) ? letzteIds.slice(0, 5).flatMap(id => projekte.filter(p => p.id === id && p.entwurf)) : [];
            const zuletztHtml = letzte.length ? '<span>Zuletzt geöffnet</span>' + letzte.map(p => aktion('zuletzt', esc(titel(p)), esc(p.id), `aria-label="Projekt wieder öffnen: ${esc(titel(p))}"`)).join('') : '';
            const zuletztElement = ui('.ta-zuletzt');
            if (zuletztElement.innerHTML !== zuletztHtml)
                zuletztElement.innerHTML = zuletztHtml;
            zuletztElement.hidden = !zuletztHtml;
            wurzel.querySelector('#ta-temperatur').value = String(temperatur);
            ui('output').textContent = temperatur + ' °C';
            const versorgungsKnopf = ui('[data-aktion="versorgung"]');
            const schutzAusgeloest = Object.keys(schutz).length > 0;
            const stromzustand = !versorgt ? 'aus' : schutzAusgeloest ? 'schutz' : pausiert ? 'pause' : 'an';
            versorgungsKnopf.dataset.stromzustand = stromzustand;
            wurzel.dataset.zustand = { aus: 'aus', an: 'ein', pause: 'pausiert', schutz: 'schutz' }[stromzustand];
            const stromanzeige = ui('#ta-stromzustand');
            const stromHtml = `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">${stromSymbol[stromzustand]}</svg><span>${stromText[stromzustand]}</span>`;
            if (stromanzeige.innerHTML !== stromHtml)
                stromanzeige.innerHTML = stromHtml;
            versorgungsKnopf.setAttribute('aria-label', versorgt ? 'Versorgung ausschalten' : 'Versorgung einschalten');
            versorgungsKnopf.title = versorgungsKnopf.getAttribute('aria-label');
            versorgungsKnopf.setAttribute('aria-pressed', String(versorgt));
            const pauseKnopf = ui('[data-aktion="sim-pause"]');
            pauseKnopf.textContent = pausiert ? 'Simulation fortsetzen' : 'Simulation pausieren';
            pauseKnopf.setAttribute('aria-pressed', String(pausiert));
            const tonKnopf = ui('[data-aktion="ton"]');
            tonKnopf.textContent = ton ? 'Ton ausschalten' : 'Ton einschalten';
            tonKnopf.setAttribute('aria-pressed', String(ton));
            const status = modell.signale.map(({ id, name, art }) => {
                const an = art === 'relais' ? relay(id) : istAn(id);
                const text = art === 'relais' ? (an ? 'angezogen' : 'abgefallen') : art === 'lampe'
                    ? (an ? 'leuchtet' : 'aus') : art === 'motor' ? (an ? 'in Betrieb' : 'aus') : (an ? 'ertönt' : 'still');
                const teil = modell.teile.find(t => t.id === id);
                const bmk = teil?.bmk ?? id;
                if ((art === 'motor' || art === 'lampe') && modell.istGeraet(bmk) && !werkstatt.fehlerAktiv(projekt)) {
                    return aktion('stromweg', `<b>${esc(name)}</b> ${text}`, bmk, `class="ta-stromweg${an ? ' aktiv' : ''}" aria-label="Stromweg für ${esc(bmk)}" title="Stromweg für ${esc(bmk)}" aria-pressed="${stromwegZiel === bmk}"`);
                }
                return `<span class="${an ? 'aktiv' : ''}"><b>${esc(name)}</b> ${text}</span>`;
            }).join('');
            const schutzStatus = modell.schutzteile.map(t => {
                const aus = schutz[t.id];
                const name = esc(t.id + ' · ' + (modell.geraete[t.bmk] ?? t.bmk));
                return aus ? `<span class="ta-schutz-aus"><b>${name}</b> ausgelöst · ${aus.art}${aus.ampere === undefined ? '' : ' ' + wert(aus.ampere, 'A')}
          ${aktion('schutz-reset', t.katalog === 'sicherung' ? t.id + ' ersetzen' : t.id + ' zurücksetzen', t.id)}</span>`
                    : `<span><b>${name}</b> bereit</span>`;
            }).join('');
            ui('[data-aktion="fehlerfall"]').hidden = !bearbeitbar() || modell.schutzteile.length === 0 || !!werkstatt.fehlerAktiv(projekt);
            const fehlerZeile = fehlerfall ? `<span class="ta-fehlerfall"><b>${esc(fehlerfallText())}</b> ${aktion('fehler-beheben', 'Fehler beheben')}</span>` : '';
            const signaleElement = ui('.ta-signale');
            if (signaleElement.innerHTML !== status + schutzStatus + fehlerZeile)
                signaleElement.innerHTML = status + schutzStatus + fehlerZeile;
            ui('[data-aktion="schaltfolge"]').setAttribute('aria-pressed', String(folgeSichtbar));
            const folge = ui('.ta-schaltfolge');
            folge.hidden = !folgeSichtbar;
            if (folgeSichtbar)
                schaltfolgeMalen(folge);
            kreisMalen();
            kontaktspiegelMalen();
            wurzel.querySelectorAll('[data-aktion="ansicht"]').forEach(e => {
                const aktiv = e.dataset.id === ansicht;
                e.setAttribute('aria-pressed', String(aktiv));
                e.tabIndex = aktiv ? 0 : -1;
                if (aktiv && !e.hasAttribute('aria-current')) {
                    e.setAttribute('aria-current', 'page');
                    const leiste = e.parentElement;
                    const platz = leiste.getBoundingClientRect();
                    const taste = e.getBoundingClientRect();
                    if (taste.left < platz.left)
                        leiste.scrollLeft -= platz.left - taste.left;
                    else if (taste.right > platz.right)
                        leiste.scrollLeft += taste.right - platz.right;
                }
                else if (!aktiv)
                    e.removeAttribute('aria-current');
            });
            for (const [selector, html] of Object.entries(werkzeuge())) {
                const feld = ui(selector);
                if (feld.innerHTML !== html)
                    feld.innerHTML = html;
            }
            const schnell = schnellAktiv();
            wurzel.dataset.schnellzeichnen = String(schnell);
            wurzel.dataset.planfokus = String(planfokus);
            const aderleiste = ui('.ta-neue-ader');
            const platz = schnell ? ui('.ta-legende') : ui('.ta-werkzeugoptionen');
            if (aderleiste.nextElementSibling !== platz)
                platz.before(aderleiste);
            aderleiste.hidden = !neueAderOffen();
            schnellwahlMalen();
            ui('.ta-arbeit').classList.toggle('ta-mit-inspektor', inspektorOffen);
            paletteMalen();
            flaecheMalen();
            planstatusMalen();
            anschlussVorschau(zielPin);
            scroll.scrollLeft = scrollLinks;
            scroll.scrollTop = scrollOben;
            if (sichtZiel) {
                wurzel.querySelector(sichtZiel)?.scrollIntoView({ block: 'center', inline: 'center' });
                sichtZiel = null;
            }
            const legende = ui('.ta-legende');
            const anweisung = anleitung();
            const muster = (inhalt) => `<svg class="ta-legende-muster" viewBox="0 0 30 12" aria-hidden="true" focusable="false">${inhalt}</svg>`;
            const linie = '<path class="ta-legende-base" d="M2 6H28"/>';
            const legendeHtml = istGrafik() ? `<div class="ta-stromlegende" aria-label="Stromlegende">
        <span>${muster(linie + '<path class="ta-fluss ta-fluss-kontur" d="M2 6H28"/><path class="ta-fluss" d="M2 6H28"/>')}Strom fliesst</span>
        <span title="Spannung zum simulierten Bezugspunkt, ohne Aderstrom">${muster(linie + '<path class="ta-potentialsaum" d="M2 6H28"/>')}Spannung ohne Strom</span>
        <span title="Die Ader ist an dieser Stelle unterbrochen">${muster('<path class="ta-legende-base" d="M2 6H22"/><circle class="ta-loses-ende" cx="22" cy="6" r="3"/><path class="ta-unterbrechung" d="M11 1.5V10.5M15 1.5V10.5"/>')}Offenes Ende</span>
        <span>${muster(linie)}Inaktiv</span>
      </div>` : '';
            if (legende.innerHTML !== legendeHtml)
                legende.innerHTML = legendeHtml;
            legende.hidden = !legendeHtml;
            const plananleitung = ui('.ta-plananleitung');
            plananleitung.hidden = !anweisung;
            if (plananleitung.textContent !== anweisung)
                plananleitung.textContent = anweisung;
            const seitenpanel = ui('.ta-inspektor');
            seitenpanel.classList.toggle('ta-inspektor-offen', inspektorOffen);
            const panelInhalt = inspektor();
            if (seitenpanel.innerHTML !== panelInhalt)
                seitenpanel.innerHTML = panelInhalt;
            const details = wurzel.querySelector('.ta-inspektor details');
            if (details && warOffen)
                details.open = true;
            ui('.ta-meldung').textContent = hinweis;
            if (fokus?.aktion && aktiv && !aktiv.isConnected) {
                const bereich = imBild ? scroll : wurzel;
                const ersatz = Array.from(bereich.querySelectorAll('[data-aktion]'))
                    .find(el => el.dataset.aktion === fokus.aktion && el.dataset.id === fokus.id);
                ersatz?.focus({ preventScroll: true });
            }
        }
        const menues = Array.from(wurzel.querySelectorAll('[data-werkstattmenue]'));
        const menueereignisse = new AbortController();
        for (const menue of menues)
            menue.addEventListener('toggle', () => {
                if (menue.open)
                    for (const anderes of menues)
                        if (anderes !== menue)
                            anderes.open = false;
            });
        document.addEventListener('pointerdown', e => {
            if (!(e.target instanceof Node))
                return;
            for (const menue of menues)
                if (menue.open && !menue.contains(e.target))
                    menue.open = false;
        }, { signal: menueereignisse.signal });
        const abschnittZeigen = (name) => {
            const abschnitt = ui(name);
            abschnitt.focus({ preventScroll: true });
            abschnitt.scrollIntoView({ block: 'start', behavior: 'instant' });
        };
        wurzel.addEventListener('click', (event) => {
            if (!(event.target instanceof Element))
                return;
            freieLinie = event.shiftKey;
            if (event.target.closest('.ta-bild') && gruppenklickUnterdrueckt && event.detail !== 0) {
                gruppenklickUnterdrueckt = false;
                return;
            }
            const ziel = event.target.closest('[data-aktion]');
            const id = ziel?.dataset.id ?? '';
            if (ziel)
                for (const menue of menues) {
                    if (!menue.open)
                        continue;
                    if (!menue.contains(ziel))
                        menue.open = false;
                    else if (!menue.matches('.ta-simmenue') || ['tonpegel', 'schaltfolge'].includes(ziel.dataset.aktion ?? '')) {
                        menue.open = false;
                        menue.querySelector('summary')?.focus({ preventScroll: true });
                    }
                }
            hinweis = '';
            if (bearbeitbar() && !planBedienen && ziel?.dataset.aktion !== 'bedienen'
                && !gruppenmodus && !panoramamodus && ziel?.matches('.ta-symbol, .ta-gehaeuse, .ta-ort')
                && event.detail > 0 && id && !palettenTeil && !platzieren && !knotenEin && !zeichenwerkzeug) {
                const alt = letzterSymbolklick;
                if (alt?.id === id && event.timeStamp - alt.zeit < 450
                    && Math.hypot(event.clientX - alt.x, event.clientY - alt.y) <= 8) {
                    letzterSymbolklick = null;
                    const bmk = ziel.dataset.aktion === 'teil' ? modell.teile.find(t => t.id === id)?.bmk : id;
                    if (bmk) {
                        kennzeichenDialog(bmk);
                        return;
                    }
                }
                letzterSymbolklick = { id, zeit: event.timeStamp, x: event.clientX, y: event.clientY };
            }
            else
                letzterSymbolklick = null;
            if ((lernBauteil || palettenTeil || zeichenwerkzeug || knickEinfuegen) && event.detail !== 0) {
                const svg = event.target.closest('.ta-plan');
                const punkt = svg && punktBei(svg, event);
                if (punkt) {
                    if (lernBauteil)
                        lernTeilEinsetzen(lernBauteil, punkt);
                    else if (palettenTeil) {
                        const art = palettenTeil;
                        if (platzierePalettenTeil(art, punkt) && schnellAktiv() && event.shiftKey)
                            palettenTeil = art;
                    }
                    else if (zeichenwerkzeug)
                        zeichneMarke(punkt);
                    else
                        knickSetzen(null, punkt);
                    aktualisieren();
                    return;
                }
            }
            if (ersterPin && modus === 'verdrahten' && ansicht === 'stromlauf' && !planBedienen && !knotenEin
                && !ziel && event.target.closest('.ta-bild svg') && ecken.length < 100) {
                const punkt = punktBei(event.target.closest('svg'), event, event.shiftKey);
                if (punkt) {
                    freieLinie = event.shiftKey;
                    const letzter = ecken.at(-1) ?? koordinaten(ersterPin);
                    const neu = freieLinie || (punkt[0] === letzter[0] && punkt[1] === letzter[1]) ? [punkt]
                        : [...rechtwinkligerKnick(letzter, punkt), punkt];
                    if (ecken.length + neu.length <= 100)
                        ecken.push(...neu);
                    anschlussVorschau(null, punkt);
                }
                return;
            }
            switch (ziel?.dataset.aktion) {
                case 'zurueck':
                    Elektrostart.oeffne();
                    return;
                case 'eigen-neu':
                    eigeneKopie(werkstatt.leer(Ids.long()), 'Leeres Projekt angelegt.');
                    break;
                case 'zuletzt': {
                    const p = projekte.find(k => k.id === id);
                    if (p && !lernvorschau) {
                        schalten(p);
                        Store.setMeta(speicher + ':aufgabe', aufgabe);
                    }
                    break;
                }
                case 'projekt-kopie': {
                    const front = Object.fromEntries(geraete().map(id => [id, geraetePosition(id)]));
                    eigeneKopie(werkstatt.kopie(Ids.long(), projekt, front), 'Eigene Kopie angelegt.');
                    break;
                }
                case 'projekt-name':
                    projektName();
                    return;
                case 'stand-speichern':
                    standSpeichern();
                    return;
                case 'staende':
                    staendeListe();
                    return;
                case 'start-werkstatt': {
                    const bisher = Store.getMeta('startAnsicht', 'dokument');
                    if (bisher === 'elektro-werkstatt')
                        Store.setMeta('startAnsicht', Store.getMeta('elektro:vorherigerStart', 'dokument'));
                    else {
                        Store.setMeta('elektro:vorherigerStart', bisher);
                        Store.setMeta('startAnsicht', 'elektro-werkstatt');
                    }
                    break;
                }
                case 'palette':
                    paletteOffen = !paletteOffen;
                    palettenTeil = null;
                    aktualisieren(false);
                    if (paletteOffen)
                        ui('.ta-katalog-suche').focus({ preventScroll: true });
                    else
                        ui('.ta-werkzeugmenue summary').focus({ preventScroll: true });
                    return;
                case 'schnellzeichnen':
                    schnellzeichnen = !schnellzeichnen;
                    Store.setMeta('elektro:schnellzeichnen:v1', schnellzeichnen);
                    if (schnellzeichnen) {
                        planfokus = true;
                        wurzel.dataset.planfokus = 'true';
                        paletteOffen = inspektorOffen = false;
                        vergleich = null;
                        palettenTeil = null;
                        zoom.delete(ansicht);
                        eingepasst.delete(ansicht);
                        sichtWiederherstellen = [0, 0];
                    }
                    else
                        palettenTeil = null;
                    break;
                case 'schnell-teil':
                case 'palette-teil':
                    platzierungWaehlen(id);
                    break;
                case 'teil-neu':
                    katalogDialog();
                    return;
                case 'geraet-erstellen':
                    eigenesGeraetDialog();
                    return;
                case 'material':
                    materialDialog();
                    return;
                case 'lehrmittel':
                    lehrmittelDialog();
                    return;
                case 'beispiele': {
                    const reihe = werkstatt.uebungsreihe;
                    const inReihe = new Set(reihe.map(r => r.art));
                    const reiheOptionen = reihe.map((r, i) => `<option value="${r.art}">${i + 1} · ${esc(werkstatt.beispiele[r.art])}</option>`).join('');
                    const weitereOptionen = Object.entries(werkstatt.beispiele).filter(([key]) => !inReihe.has(key))
                        .map(([key, name]) => `<option value="${key}">${esc(name)}</option>`).join('');
                    const reiheListe = `<section class="ta-uebungsreihe" aria-label="Übungsreihe"><h3>Übungsreihe</h3><ol>${reihe
                        .map(r => `<li>${esc(r.lernziel)}</li>`).join('')}</ol></section>`;
                    const form = dialog('Beispiel öffnen', `${reiheListe}<label>Schaltung <select name="beispiel">
            <optgroup label="Übungsreihe">${reiheOptionen}</optgroup><optgroup label="Weitere Beispiele">${weitereOptionen}</optgroup></select></label><div data-startform hidden><label>Startform<select name="startform">
            <option value="fertig">Fertiger Plan</option><option value="teilweise">Teilweise verdrahtet</option>
            <option value="selbst">Selbst zeichnen</option><option value="fehler">Fehlersuche S2</option>
          </select></label></div>`, 'Beispiel als Projekt öffnen', daten => {
                        const beispiel = String(daten.get('beispiel') ?? '');
                        if (!werkstatt.istBeispiel(beispiel))
                            return 'Wähle eine Schaltung.';
                        const p = werkstatt.beispiel(Ids.long(), beispiel);
                        const startform = beispiel === 'motorMinuterie' ? daten.get('startform') : 'fertig';
                        const a = p.entwurf.auftrag;
                        if (startform === 'selbst') {
                            a.start = [];
                            a.freieBauteile = Object.keys(p.entwurf.namen);
                        }
                        const start = startform === 'fehler' ? werkstatt.diagnoseKopie(p.id, p)
                            : startform === 'teilweise' || startform === 'selbst' ? werkstatt.lernkopie(p.id, p) : p;
                        if (!start)
                            return 'Die Übung konnte nicht geöffnet werden.';
                        eigeneKopie(start, 'Beispiel als eigenes Projekt geöffnet.');
                        return undefined;
                    });
                    const beispielFeld = form.querySelector('[name="beispiel"]');
                    beispielFeld.addEventListener('change', () => {
                        form.querySelector('[data-startform]').hidden = beispielFeld.value !== 'motorMinuterie';
                    });
                    return;
                }
                case 'zeitrad': {
                    const t = modell.teile.find(t => t.id === id && t.katalog === 'treppenautomat');
                    const e = projekt.entwurf;
                    if (!t || !e || !bearbeitbar())
                        return;
                    const form = dialog('Nachlaufzeit einstellen', `<p>Funktionsvorbild: Finder 80.01, Funktion BE. Nach dem Loslassen beginnt die eingestellte Zeit. Erneutes Drücken startet den Nachlauf beim nächsten Loslassen neu.</p>
            <label>Sekunden <input type="number" name="dauer" min="1" max="3600" step="1" required value="${t.werte?.dauer ?? 30}"></label>
            <label>Schnelleinstellung <input type="range" min="1" max="120" value="${Math.min(120, t.werte?.dauer ?? 30)}"></label>`, 'Übernehmen', daten => {
                        const dauer = Number(daten.get('dauer'));
                        if (!Number.isInteger(dauer) || dauer < 1 || dauer > 3600)
                            return 'Wähle 1 bis 3600 Sekunden.';
                        schreiben({ ...e, teile: e.teile.map(k => k.id === id ? { ...k, werte: { ...k.werte, dauer } } : k) });
                        return undefined;
                    });
                    const zahl = form.querySelector('[name="dauer"]');
                    const regler = form.querySelector('[type="range"]');
                    regler.oninput = () => { zahl.value = regler.value; };
                    zahl.oninput = () => { regler.value = zahl.value; };
                    return;
                }
                case 'teil-bearbeiten':
                    teilDialog();
                    return;
                case 'teil-ersetzen':
                    bauteiltauschDialog();
                    return;
                case 'kennzeichen':
                    kennzeichenDialog(id);
                    return;
                case 'austauschen':
                    austauschDialog();
                    return;
                case 'fehler-bearbeiten':
                    fehlersucheDialog();
                    return;
                case 'fehler-kopie': {
                    const kopie = werkstatt.diagnoseKopie(Ids.long(), projekt);
                    if (!kopie) {
                        lauftext('Speichere zuerst eine Fehlersuche mit Musterverdrahtung.');
                        return;
                    }
                    eigeneKopie(kopie, 'Fehlersuche als Lernkopie geöffnet.');
                    break;
                }
                case 'reparatur': {
                    const fall = werkstatt.fehlerAktiv(projekt);
                    const vermutung = projekt.entwurf?.diagnoseStand?.vermutung;
                    if (!fall || !projekt.entwurf || vermutung === undefined || !werkstatt.fehlerStellen(fall).includes(vermutung))
                        return;
                    const p = werkstatt.kopie(Ids.long(), projekt, projekt.entwurf.front);
                    if (!fall.art || fall.art === 'unterbrochen')
                        p.adern = p.adern.map(a => a.id === fall.ader ? { ...a, nach: null } : a);
                    eigeneKopie(p, 'Schliesse die offene Ader an und prüfe die Lösung.');
                    break;
                }
                case 'fehler-hinweis':
                    if (!werkstatt.fehlerAktiv(projekt))
                        return;
                    fehlerHinweis = fehlerHinweis ? null : id;
                    if (fehlerHinweis && !istGrafik())
                        perspektive('stromlauf');
                    break;
                case 'kontakt-zeigen': {
                    const [a, b] = id.split('|');
                    if (!modell.istPin(a) || !modell.istPin(b))
                        return;
                    ersterPin = a;
                    zweiterPin = b;
                    modus = 'messen';
                    offen = a;
                    if (!istGrafik())
                        perspektive('stromlauf');
                    break;
                }
                case 'messung-protokoll':
                    messungProtokollieren();
                    break;
                case 'diagnose-abgeben':
                    diagnoseAbgeben();
                    return;
                case 'position':
                    positionDialog();
                    return;
                case 'raeume':
                    raeumeDialog();
                    return;
                case 'plan-zeichnen':
                    if (id === 'wand' || id === 'tuer' || id === 'mass' || id === 'raum' || id === 'schiene' || id === 'kanal' || id === 'kalibrierung' || id === 'messstrecke')
                        waehleWerkzeug(id);
                    break;
                case 'planmarke-entfernen': {
                    const e = projekt.entwurf;
                    const plan = e?.plan;
                    if (!e || !plan || !bearbeitbar())
                        return;
                    const geraeteansicht = ansicht === 'geraete';
                    const marken = plan.marken.filter(m => geraeteansicht === (m.art === 'schiene' || m.art === 'kanal'));
                    const namen = { wand: 'Wand', tuer: 'Tür', mass: 'Masslinie', schiene: 'Hutschiene', kanal: 'Kabelkanal', raum: 'Raum' };
                    dialog('Zeichenelement entfernen', `<label>Element <select name="marke">${marken.map(m => `<option value="${m.id}">${namen[m.art]} · ${m.von.join(', ')} bis ${m.nach.join(', ')}</option>`).join('')}</select></label>`, 'Element entfernen', daten => {
                        schreiben({ ...e, plan: { ...plan, marken: plan.marken.filter(m => m.id !== daten.get('marke')) } });
                    });
                    return;
                }
                case 'pdf-entfernen': {
                    const e = projekt.entwurf;
                    if (e?.plan && bearbeitbar())
                        schreiben({ ...e, plan: { marken: e.plan.marken } });
                    break;
                }
                case 'pdf-hintergrund':
                    pdfDialog();
                    return;
                case 'blatt-a4':
                    uebungsblattDialog();
                    return;
                case 'muster-a4':
                    blattDrucken('loesung', blattWahl);
                    return;
                case 'in-seite':
                    inSeiteDialog();
                    return;
                case 'plan-drucken':
                case 'aufgabe-drucken':
                case 'loesung-drucken': {
                    lauftext('Der Plan wird als PDF erstellt.');
                    const aktion = ziel?.dataset.aktion;
                    void druckPDF(aktion === 'aufgabe-drucken' ? 'aufgabe' : aktion === 'loesung-drucken' ? 'loesung' : 'plan', false)
                        .then(() => lauftext('Plan-PDF erstellt.'))
                        .catch(() => lauftext('Das Plan-PDF konnte nicht erstellt werden.'));
                    return;
                }
                case 'knick':
                    knickDialog(Number(id));
                    return;
                case 'knick-setzen':
                    knickEinfuegen = !knickEinfuegen;
                    knotenEin = platzieren = false;
                    zeichenwerkzeug = linienStart = null;
                    break;
                case 'aufgabe-bearbeiten':
                    auftragDialog();
                    return;
                case 'lern-assistent':
                    uebungsAssistent();
                    return;
                case 'lern-vorschau': {
                    const kopie = werkstatt.lernkopie(Ids.long(), projekt);
                    if (!kopie) {
                        lauftext('Speichere und prüfe zuerst die Musterlösung und Startverdrahtung.');
                        return;
                    }
                    lernvorschau = projekt;
                    schalten(kopie);
                    perspektive('stromlauf');
                    hinweis = 'Vorschau aus Lernendensicht.';
                    break;
                }
                case 'lern-zurueck': {
                    const original = lernvorschau;
                    if (!original)
                        return;
                    lernvorschau = null;
                    schalten(original);
                    hinweis = 'Zurück zur Musterlösung.';
                    break;
                }
                case 'lern-teil':
                    if (!werkstatt.fehlendeBauteile(projekt).includes(id))
                        return;
                    perspektive('stromlauf');
                    lernBauteil = lernBauteil === id ? null : id;
                    break;
                case 'lern-beschriftung':
                    lernBeschriftungDialog(id);
                    return;
                case 'lern-hinweis':
                    if (!modell.istPin(id))
                        return;
                    zeigeStelle([id], 'Kontrolliere ' + modell.pinNamen(id) + '.');
                    return;
                case 'warum':
                    warumAuswahl = id;
                    break;
                case 'warum-zeigen':
                    zeigeStelle(id.split(','), 'Hier unterbricht die Stelle den Stromkreis.');
                    return;
                case 'prueffall-bearbeiten':
                    auftragDialog(Number(id));
                    return;
                case 'prueffall-neu':
                    auftragDialog(werkstatt.faelleVon(projekt.entwurf?.auftrag).length);
                    return;
                case 'export': {
                    const name = titel(projekt).replace(/[^a-z0-9äöüéà -]/gi, '-').trim() || 'elektro-uebung';
                    const datei = new Blob([werkstatt.exportieren(projekt, staendeVon(projekt.id))], { type: 'application/json' });
                    if (datei.size > projektDateiLimit) {
                        lauftext('Die Projektdatei ist grösser als 16 MB.');
                        return;
                    }
                    const erweitert = typeof globalThis.RedionNativeDateien !== 'undefined';
                    void dateien.speichern(datei, name + (erweitert ? '.redion-elektro' : '.redion-elektro.json'))
                        .catch(() => lauftext('Die Projektdatei konnte nicht gespeichert werden.'));
                    return;
                }
                case 'aderetiketten-export': {
                    const feld = (text) => '"' + (/^[=+@\-\t\r]/.test(text) ? "'" : '') + text.replace(/"/g, '""') + '"';
                    const zeilen = projekt.adern.map(a => [a.id.slice(1), leiterVon(a) ?? '', modell.pinNamen(a.von),
                        a.nach ? modell.pinNamen(a.nach) : 'Offen'].map(feld).join(';'));
                    const csv = new Blob(['\uFEFFAdernummer;Leiter;Von;Nach\r\n', zeilen.join('\r\n')], { type: 'text/csv;charset=utf-8' });
                    void dateien.speichern(csv, 'Aderetiketten.csv').catch(() => lauftext('Die Aderetiketten konnten nicht gespeichert werden.'));
                    return;
                }
                case 'listen-export':
                    listenDialog();
                    return;
                case 'import':
                    importFeld.click();
                    return;
                case 'muster-speichern':
                case 'start-speichern': {
                    const e = projekt.entwurf;
                    if (!e || !bearbeitbar())
                        return;
                    const a = e.auftrag ?? { text: '' };
                    const muster = ziel?.dataset.aktion === 'muster-speichern';
                    const adern = structuredClone(projekt.adern);
                    const { fehlersuche, ...rest } = a;
                    const behalten = fehlersuche && (fehlersuche.adern || !muster || adern.some(k => k.id === fehlersuche.ader && k.nach));
                    schreiben({ ...e, auftrag: { ...rest, ...(behalten ? { fehlersuche } : {}),
                            ...(muster ? { muster: adern } : { start: adern }) } });
                    hinweis = muster ? 'Musterlösung gespeichert.' : 'Startverdrahtung gespeichert.';
                    break;
                }
                case 'muster-laden':
                case 'start-laden': {
                    const auftrag = projekt.entwurf?.auftrag;
                    const adern = ziel?.dataset.aktion === 'muster-laden' ? auftrag?.muster : auftrag?.start;
                    if (!adern || !bearbeitbar())
                        return;
                    setzen({ ...projekt, adern: structuredClone(adern) });
                    ersterPin = zweiterPin = offen = markiert = null;
                    break;
                }
                case 'lernkopie': {
                    const kopie = werkstatt.lernkopie(Ids.long(), projekt);
                    if (!kopie) {
                        lauftext('Die Musterlösung muss den eingestellten Soll-Zustand erfüllen.');
                        return;
                    }
                    eigeneKopie(kopie, 'Lernkopie geöffnet. Ergänze die Verdrahtung und prüfe deine Lösung.');
                    break;
                }
                case 'loesung-pruefen':
                    pruefbericht = werkstatt.pruefen(projekt);
                    hinweis = pruefbericht.meldung;
                    break;
                case 'teil-drehen': {
                    const e = projekt.entwurf;
                    const t = teilGewahlt();
                    if (!e || !t || !bearbeitbar())
                        return;
                    schreiben({ ...e, teile: e.teile.map(k => k.id === t.id ? { ...k, drehung: ((k.drehung ?? 0) + 90) % 360 } : k) }, 'Bauteil gedreht');
                    break;
                }
                case 'teil-loeschen':
                case 'knoten-loeschen': {
                    const knoten = ziel?.dataset.aktion === 'knoten-loeschen';
                    const bezeichnung = knoten ? id : teilGewahlt()?.id;
                    const neu = bezeichnung ? werkstatt.entfernen(projekt, bezeichnung, knoten) : null;
                    if (!neu)
                        return;
                    setzen(neu, knoten ? 'Abzweigung entfernen' : 'Bauteil entfernen');
                    ersterPin = zweiterPin = offen = markiert = null;
                    break;
                }
                case 'klemme':
                    gruppeZeigen(id);
                    break;
                case 'klemme-hoch':
                case 'klemme-runter': {
                    const neu = bearbeitbar() ? werkstatt.klemmeVerschieben(projekt, id, ziel?.dataset.aktion === 'klemme-hoch' ? -1 : 1) : null;
                    if (!neu)
                        return;
                    setzen(neu);
                    ersterPin = zweiterPin = offen = markiert = null;
                    break;
                }
                case 'klemme-nummerieren': {
                    const neu = bearbeitbar() ? werkstatt.klemmenNummerieren(projekt, id) : null;
                    if (!neu)
                        return;
                    setzen(neu);
                    break;
                }
                case 'klemme-bruecke': {
                    const neu = bearbeitbar() ? werkstatt.klemmeBruecke(projekt, id) : null;
                    if (!neu) {
                        lauftext('Eine Brücke braucht eine nächste Klemme in derselben Leiste.');
                        return;
                    }
                    setzen(neu);
                    ersterPin = zweiterPin = offen = markiert = null;
                    break;
                }
                case 'klemme-leiste': {
                    const t = modell.teile.find(k => k.id === id);
                    if (!t || !bearbeitbar())
                        return;
                    dialog('Leiste ändern', `<p>Alle Reihenklemmen mit demselben Leistennamen bilden eine Leiste.</p>
            <label>Leistenname <input name="leiste" maxlength="12" value="${esc(t.leiste ?? t.bmk)}" required></label>`, 'Speichern', daten => {
                        const neu = werkstatt.klemmeLeisteSetzen(projekt, t.id, String(daten.get('leiste') ?? ''));
                        if (!neu)
                            return 'Der Leistenname braucht 1 bis 12 Zeichen.';
                        setzen(neu);
                        return undefined;
                    });
                    return;
                }
                case 'ader-loeschen': {
                    if (!projekt.entwurf || !markiert || werkstatt.fehlerAktiv(projekt))
                        return;
                    setzen({ ...projekt, adern: projekt.adern.filter(a => a.id !== markiert) }, 'Ader ' + String(markiert) + ' gelöscht');
                    markiert = offen = ersterPin = zweiterPin = null;
                    break;
                }
                case 'abzweig':
                    knotenEin = !knotenEin;
                    platzieren = false;
                    break;
                case 'neu': {
                    if (id !== 'fertig' && id !== 'uebung' && id !== 'fehler')
                        return;
                    if (!projekte.some(p => p.id === projekt.id))
                        speichern();
                    schalten(modell.fabrik(Ids.long(), id));
                    speichern();
                    break;
                }
                case 'ansicht':
                    if (Object.hasOwn(ansichten, id)) {
                        perspektive(id);
                        auswahlNachAnsichtswechsel();
                    }
                    break;
                case 'plan-auswahl-leeren':
                    planAuswahlLeeren();
                    return;
                case 'planfokus':
                    planfokus = !planfokus;
                    wurzel.dataset.planfokus = String(planfokus);
                    if (planfokus) {
                        inspektorOffen = paletteOffen = false;
                        palettenTeil = null;
                    }
                    break;
                case 'einpassen':
                    zoom.delete(ansicht);
                    sichtWiederherstellen = [0, 0];
                    if (ansicht === 'stromlauf')
                        schaltAusschnitt = null;
                    if (eingepasst.has(ansicht))
                        eingepasst.delete(ansicht);
                    else
                        eingepasst.add(ansicht);
                    break;
                case 'zoom':
                    bildZoom((zoom.get(ansicht) ?? 1) * (id === 'plus' ? 1.35 : 1 / 1.35));
                    return;
                case 'pan':
                    panoramamodus = !panoramamodus;
                    gruppe.clear();
                    gruppenmodus = false;
                    break;
                case 'gruppe':
                    gruppenmodus = !gruppenmodus;
                    gruppe.clear();
                    panoramamodus = false;
                    palettenTeil = null;
                    platzieren = knotenEin = knickEinfuegen = false;
                    zeichenwerkzeug = linienStart = ersterPin = zweiterPin = markiert = null;
                    break;
                case 'gruppenaktion':
                    gruppenAktion(id);
                    break;
                case 'schema-anschluss':
                    vergleich = 'geraete';
                    break;
                case 'vergleich':
                    vergleich = vergleich ? null : ansicht === 'installation' ? 'stromlauf' : 'installation';
                    break;
                case 'vergleich-pin':
                    vergleichPin = id;
                    hinweis = 'Klemme ' + modell.pinNamen(id);
                    break;
                case 'vergleich-geraet':
                    if (modell.istGeraet(id))
                        geraetKlick(id);
                    break;
                case 'stromweg':
                    if (!modell.istGeraet(id))
                        return;
                    if (stromwegZiel === id) {
                        planAuswahlLeeren();
                        return;
                    }
                    if (!istGrafik())
                        perspektive('stromlauf');
                    modus = 'verdrahten';
                    stromzange = false;
                    planBedienen = false;
                    gruppenmodus = platzieren = knotenEin = knickEinfuegen = panoramamodus = false;
                    gruppe.clear();
                    palettenTeil = lernBauteil = zeichenwerkzeug = null;
                    weg = null;
                    ersterPin = zweiterPin = zielPin = null;
                    messspitze = null;
                    ecken = [];
                    geraetKlick(id);
                    stromwegZiel = id;
                    aktualisieren(false);
                    ui('.ta-planstatus').scrollIntoView({ block: 'nearest' });
                    return;
                case 'kontakt-sprung': {
                    perspektive('stromlauf');
                    gruppeZeigen(id);
                    aktualisieren(false);
                    const teil = wurzel.querySelector(`.ta-bild [data-teil="${id}"]`);
                    teil?.scrollIntoView({ block: 'center', inline: 'center' });
                    teil?.focus({ preventScroll: true });
                    return;
                }
                case 'klemme-schema':
                    perspektive('stromlauf');
                    hinweis = ersterPin ? 'Klemme ' + modell.pinNamen(ersterPin) : '';
                    break;
                case 'anschlussseite':
                    anschlussseite = !anschlussseite;
                    if (anschlussseite)
                        planBedienen = false;
                    break;
                case 'inspektor':
                    inspektorOffen = !inspektorOffen;
                    aktualisieren(false);
                    if (inspektorOffen)
                        ui('.ta-inspektor').focus({ preventScroll: true });
                    else
                        ui('[data-aktion="inspektor"]').focus({ preventScroll: true });
                    return;
                case 'zum-plan':
                    inspektorOffen = false;
                    aktualisieren(false);
                    abschnittZeigen('.ta-haupt');
                    return;
                case 'geraet':
                    if (modell.istGeraet(id))
                        geraetKlick(id);
                    break;
                case 'teil': {
                    const t = modell.teile.find(t => t.id === id);
                    if (!gruppenmodus || !t) {
                        gruppeZeigen(id);
                        break;
                    }
                    if (gruppe.has(t.bmk))
                        gruppe.delete(t.bmk);
                    else
                        gruppe.add(t.bmk);
                    break;
                }
                case 'pin':
                    if (!planBedienen)
                        pinKlick(id);
                    break;
                case 'ader-farbe':
                    aderfarbeDialog(id);
                    return;
                case 'aderwahl':
                    if (ansicht !== 'verdrahtung' || !bearbeitbar() || werkstatt.fehlerAktiv(projekt))
                        return;
                    aderAuswahlAktiv = !aderAuswahlAktiv;
                    aderGruppe.clear();
                    markiert = offen = ersterPin = zweiterPin = null;
                    break;
                case 'aderwahl-ader':
                    if (!aderAuswahlAktiv || !projekt.adern.some(a => a.id === id))
                        return;
                    if (aderGruppe.has(id))
                        aderGruppe.delete(id);
                    else
                        aderGruppe.add(id);
                    break;
                case 'aderwahl-farben':
                    if (aderAuswahlAktiv)
                        aderfarbeDialog('', true);
                    return;
                case 'aderwahl-kennzeichen':
                    if (aderAuswahlAktiv)
                        aderKennzeichenDialog('', true);
                    return;
                case 'ader-gruppe-farbe':
                    aderGruppeFarbeDialog();
                    return;
                case 'ader-gruppe-kennzeichen':
                    aderGruppeKennzeichenDialog();
                    return;
                case 'ader-kennzeichen':
                    aderKennzeichenDialog(id);
                    return;
                case 'leiter-sichtbar':
                    beschriften = !beschriften;
                    break;
                case 'adernummern':
                    adernummern = !adernummern;
                    break;
                case 'leiter-filter':
                    leiterFilter = werkstatt.istKennzeichen(id) ? id : null;
                    markiert = null;
                    break;
                case 'ader': {
                    const a = projekt.adern.find(k => k.id === id);
                    if (!a)
                        return;
                    if (stromzange && modus === 'messen') {
                        zangeAnlegen(a);
                        break;
                    }
                    if (!ersterPin && (event.ctrlKey || event.metaKey || event.shiftKey) && bearbeitbar() && ansicht === 'stromlauf') {
                        if (aderGruppe.has(a.id))
                            aderGruppe.delete(a.id);
                        else
                            aderGruppe.add(a.id);
                        break;
                    }
                    if (ersterPin && a.nach && modus === 'verdrahten' && !knotenEin && bearbeitbar() && ansicht === 'stromlauf' && ziel?.closest('.ta-bild')) {
                        const start = ersterPin;
                        const punkt = punktBei(ziel.closest('svg'), event);
                        if (!punkt)
                            return;
                        const pfad = pfadOrthogonal(a);
                        let index = 1, dist = Infinity, ort = punkt;
                        for (let i = 1; i < pfad.length; i++) {
                            const u = pfad[i - 1], v = pfad[i];
                            const q = [0, 1].map(k => Math.max(Math.min(u[k], v[k]), Math.min(Math.max(u[k], v[k]), punkt[k])));
                            const d = Math.hypot(q[0] - punkt[0], q[1] - punkt[1]);
                            if (d < dist) {
                                index = i;
                                dist = d;
                                ort = q;
                            }
                        }
                        dialog('Ader kreuzen oder verbinden', `<label>Verbindung <select name="art"><option value="kreuzen">Kreuzen ohne Verbindung</option><option value="abzweig">Abzweig mit Verbindungspunkt</option></select></label>`, 'Übernehmen', daten => {
                            if (daten.get('art') === 'kreuzen') {
                                if (ecken.length < 100)
                                    ecken.push(ort);
                                return;
                            }
                            if (start === a.von || start === a.nach)
                                return 'Diese Ader ist bereits mit der Startklemme verbunden.';
                            const neu = werkstatt.abzweigen(projekt, ort, a.id);
                            if (!neu)
                                return;
                            const halb = neu.projekt.adern.at(-1);
                            const adern = neu.projekt.adern.map(w => w.id === a.id ? { ...w, wegpunkte: pfad.slice(1, index) }
                                : w.id === halb.id ? { ...w, wegpunkte: pfad.slice(index, -1) } : w);
                            adern.push({ id: werkstatt.naechsteAder(neu.projekt), von: start, nach: neu.id, ziel: neu.id, wegpunkte: ecken,
                                ...(neueAderfarbe ? { farbe: neueAderfarbe } : {}) });
                            setzen({ ...neu.projekt, adern }, 'Abzweigung einsetzen und anschliessen');
                            ersterPin = null;
                            ecken = [];
                            return undefined;
                        });
                        return;
                    }
                    if (knotenEin && a.nach && ansicht === 'stromlauf') {
                        const svg = ziel?.closest('svg');
                        const p = svg && punktBei(svg, event);
                        if (p)
                            abzweigSetzen(p, a.id);
                        break;
                    }
                    markiert = id;
                    stromwegZiel = null;
                    const t = modell.pinTeile.get(a.von);
                    auswahl = t?.bmk ?? null;
                    teilAuswahl = t?.id ?? null;
                    offen = null;
                    if (!werkstatt.fehlerAktiv(projekt))
                        modus = 'verdrahten';
                    ersterPin = zweiterPin = null;
                    break;
                }
                case 'abziehen': {
                    if (werkstatt.fehlerAktiv(projekt))
                        return;
                    const a = gespeicherteAder();
                    if (!a?.nach)
                        return;
                    setzen({ ...projekt, adern: projekt.adern.map(k => k === a ? { ...k, ziel: modell.vorlagenZiel(a) ?? a.nach, nach: null, abgezogen: true } : k) }, 'Ader ' + a.id + ' gezogen');
                    offen = a.ziel;
                    ersterPin = null;
                    break;
                }
                case 'anschliessen': {
                    if (werkstatt.fehlerAktiv(projekt))
                        return;
                    const a = gespeicherteAder();
                    if (!a)
                        return;
                    offen = a.ziel;
                    ersterPin = null;
                    if (!istGrafik() && ansicht !== 'verdrahtung')
                        perspektive('stromlauf');
                    break;
                }
                case 'pruefe': {
                    const a = projekt.adern.find(k => k.id === id);
                    if (!a)
                        return;
                    offen = a.nach ? modell.vorlagenZiel(a) ?? a.ziel : a.ziel;
                    markiert = id;
                    ersterPin = zweiterPin = null;
                    modus = 'verdrahten';
                    const anschluss = modell.pinTeile.get(offen);
                    auswahl = anschluss?.bmk ?? null;
                    teilAuswahl = anschluss?.id ?? null;
                    if (!istGrafik())
                        perspektive('stromlauf');
                    zeigeStelle([id, offen], 'Ader ' + id.slice(1) + ' ist markiert. Prüfe ihren Anschluss.');
                    return;
                }
                case 'undo':
                case 'redo':
                    if (!verlaufSchritt(ziel?.dataset.aktion === 'undo'))
                        return;
                    break;
                case 'fehlerfall':
                    fehlerfallDialog();
                    return;
                case 'fehler-beheben':
                    fehlerfall = null;
                    fehlerAdern = new Set();
                    hinweis = 'Fehlerfall behoben. Setze das ausgelöste Schutzgerät zurück, dann bekommt der Stromkreis wieder Strom.';
                    break;
                case 'leitungsweg':
                    zeichenWeg = zeichenWeg ? null : [];
                    streckeWahl = null;
                    break;
                case 'leitungsweg-fertig':
                    leitungswegFertig();
                    break;
                case 'strecke-waehlen': {
                    const [wegId = '', nummer = '0'] = id.split(':');
                    streckeWahl = { weg: wegId, index: Number(nummer) };
                    auswahl = null;
                    teilAuswahl = null;
                    break;
                }
                case 'weg-schliessen':
                    streckeWahl = null;
                    break;
                case 'weg-loeschen': {
                    if (!bearbeitbar())
                        return;
                    setzen({ ...projekt, leitungswege: (projekt.leitungswege ?? []).filter(w => w.id !== id),
                        kabel: projekt.kabel.map(k => k.leitungsweg === id ? (({ leitungsweg: _alt, ...ohne }) => ohne)(k) : k) }, 'Leitungsweg entfernt');
                    streckeWahl = null;
                    break;
                }
                case 'kabel-weg': {
                    if (!bearbeitbar())
                        return;
                    const [nummer = '', wegId = ''] = id.split(':');
                    const index = Number(nummer);
                    if (!projekt.kabel[index])
                        return;
                    setzen({ ...projekt, kabel: projekt.kabel.map((k, i) => {
                            if (i !== index)
                                return k;
                            if (k.leitungsweg === wegId)
                                return (({ leitungsweg: _alt, ...ohne }) => ohne)(k);
                            return { ...k, leitungsweg: wegId };
                        }) }, 'Kabel auf dem Leitungsweg geändert');
                    break;
                }
                case 'schutz-reset':
                    if (Object.hasOwn(schutz, id))
                        delete schutz[id];
                    break;
                case 'versorgung':
                    versorgt = !versorgt;
                    letzterTakt = performance.now();
                    break;
                case 'strommesser': {
                    const a = gespeicherteAder();
                    if (!a?.nach || !bearbeitbar())
                        return;
                    const [x, y] = modell.pinKoordinaten(a.von);
                    const [u, v] = modell.pinKoordinaten(a.nach);
                    const neu = werkstatt.amperemeterEinsetzen(projekt, a, [
                        Math.max(70, Math.min(750, (x + u) / 2)), Math.max(90, Math.min(400, (y + v) / 2))
                    ]);
                    if (!neu)
                        return;
                    setzen(neu);
                    gruppeZeigen(neu.entwurf.teile.at(-1).id);
                    hinweis = 'Amperemeter in Reihe eingesetzt.';
                    break;
                }
                case 'pe-messpaar':
                case 'messpaar': {
                    const [a, b] = id.split('|');
                    if (!modell.istPin(a) || !modell.istPin(b))
                        return;
                    const pe = ziel?.dataset.aktion === 'pe-messpaar';
                    if (pe && (versorgt || werkstatt.fehlerAktiv(projekt) || modell.schutzleiterPruefung(projekt, b, versorgt).status !== 'verbunden'))
                        return;
                    modus = pe ? 'durchgang' : 'messen';
                    stromzange = false;
                    ersterPin = a;
                    zweiterPin = b;
                    messspitze = null;
                    offen = null;
                    break;
                }
                case 'messspitze':
                    messspitze = id === messspitze ? null : id === 'rot' ? 'rot' : 'schwarz';
                    break;
                case 'stromzange':
                    stromzange = !stromzange;
                    if (stromzange && !versorgt)
                        hinweis = 'Schalte die Versorgung ein, um Strom zu messen.';
                    break;
                case 'zangen-leeren':
                    zangenVerlauf = [];
                    zangenAder = null;
                    break;
                case 'messverlauf':
                    messprotokollOffen = !messprotokollOffen;
                    break;
                case 'messung-merken': {
                    if (stromzange || !simGueltig())
                        return;
                    if (!ersterPin || !zweiterPin || ersterPin === zweiterPin || modus === 'verdrahten' || (modus === 'durchgang' && versorgt))
                        return;
                    if (werkstatt.fehlerAktiv(projekt)) {
                        messungProtokollieren();
                        messprotokollOffen = true;
                        break;
                    }
                    const messwert = modus === 'messen' ? modell.spannung(projekt, ergebnis, ersterPin, zweiterPin)
                        : modell.durchgang(projekt, ergebnis, ersterPin, zweiterPin);
                    if (messwert === null) {
                        hinweis = 'Der Messwert ist nicht bestimmbar.';
                        break;
                    }
                    const messung = { art: modus, von: ersterPin, nach: zweiterPin, wert: messwert,
                        zustand: schaltzustand(), zeit: new Date().toISOString() };
                    setzen({ ...projekt, messungen: [...(projekt.messungen ?? []).slice(-49), messung] }, 'Messwert übernommen');
                    messprotokollOffen = true;
                    hinweis = 'Messwert übernommen.';
                    break;
                }
                case 'messung-entfernen': {
                    const index = Number(id);
                    setzen({ ...projekt, messungen: (projekt.messungen ?? []).filter((_, i) => i !== index) });
                    hinweis = 'Messwert entfernt.';
                    break;
                }
                case 'messung-leeren':
                    dialog('Protokoll leeren', `<p>Alle ${projekt.messungen?.length ?? 0} übernommenen Messwerte werden aus dem Protokoll genommen.
            Messungen einer Fehlersuche bleiben erhalten.</p>`, 'Protokoll leeren', () => {
                        setzen({ ...projekt, messungen: [] });
                        hinweis = 'Protokoll geleert.';
                    });
                    return;
                case 'messung-zeigen': {
                    const m = protokollEintraege()[Number(id)];
                    if (!m || !modell.istPin(m.von) || !modell.istPin(m.nach))
                        return;
                    modus = m.art;
                    stromzange = false;
                    ersterPin = m.von;
                    zweiterPin = m.nach;
                    messspitze = null;
                    if (!istGrafik())
                        perspektive('stromlauf');
                    break;
                }
                case 'modus':
                    planBedienen = id === 'bedienen';
                    stromzange = id === 'stromzange' && !werkstatt.fehlerAktiv(projekt);
                    modus = id === 'stromzange' ? 'messen' : id === 'messen' || id === 'durchgang' ? id : 'verdrahten';
                    if (planBedienen || modus !== 'verdrahten' || stromzange) {
                        gruppenmodus = platzieren = knotenEin = knickEinfuegen = panoramamodus = false;
                        gruppe.clear();
                        palettenTeil = lernBauteil = zeichenwerkzeug = null;
                        paletteOffen = false;
                    }
                    stromwegZiel = null;
                    ersterPin = zweiterPin = offen = markiert = null;
                    zielPin = null;
                    ecken = [];
                    messspitze = null;
                    if (!stromzange)
                        zangenAder = null;
                    break;
                case 'platzieren':
                    platzieren = !platzieren;
                    knotenEin = false;
                    break;
                case 'kabel':
                    kabelWahl = null;
                    weg = weg ? null : { von: null, punkte: [] };
                    break;
                case 'kabel-zeigen': {
                    const index = Number(id);
                    if (weg || ansicht !== 'installation' || !projekt.kabel[index])
                        return;
                    kabelWahl = kabelWahl === index ? null : index;
                    auswahl = teilAuswahl = markiert = offen = ersterPin = zweiterPin = null;
                    break;
                }
                case 'kabel-typ': {
                    const index = Number(id), kabel = projekt.kabel[index];
                    if (!kabel || !bearbeitbar())
                        return;
                    dialog('Kabeltyp bearbeiten', `<label>Kabelbezeichnung <input name="name" maxlength="24" placeholder="${esc(werkstatt.kabelName(kabel, index))}"
            value="${esc(kabel.name ?? kabel.bezeichnung ?? '')}"></label><label>Kabeltyp <input name="typ" maxlength="45"
            placeholder="z. B. 3 × 1,5 mm²" value="${esc(kabel.typ ?? '')}"></label>`, 'Kabeltyp speichern', daten => {
                        const typ = String(daten.get('typ') ?? '').trim();
                        const bezeichnung = String(daten.get('name') ?? '').trim();
                        if (bezeichnung && projekt.kabel.some((k, i) => i !== index &&
                            werkstatt.kabelName(k, i).toLowerCase() === bezeichnung.toLowerCase()))
                            return 'Diese Kabelbezeichnung wird bereits verwendet.';
                        const { typ: _typ, name: _name, bezeichnung: _alt, ...weg } = kabel;
                        setzen({ ...projekt, kabel: projekt.kabel.map((k, i) => i === index
                                ? { ...weg, ...(typ ? { typ } : {}), ...(bezeichnung ? { name: bezeichnung } : {}) } : k) }, 'Kabelbezeichnung und Typ ändern');
                        return undefined;
                    });
                    return;
                }
                case 'kabel-adern': {
                    const index = Number(id), kabel = projekt.kabel[index];
                    if (!kabel || !bearbeitbar())
                        return;
                    const vorher = new Set(kabelAdern(kabel).map(a => a.id));
                    dialog('Adern zum Kabelweg ' + kabel.von + ' → ' + kabel.nach, `<div class="ta-kabel-aderwahl">${projekt.adern.map(a => `<label>
              <input type="checkbox" name="ader" value="${a.id}"${vorher.has(a.id) ? ' checked' : ''}> ${esc(aderName(a))}
            </label>`).join('')}</div>`, 'Zuordnung speichern', daten => {
                        const adern = daten.getAll('ader');
                        setzen({ ...projekt, kabel: projekt.kabel.map((k, i) => i === index
                                ? { ...k, adern: projekt.adern.filter(a => adern.includes(a.id)).map(a => a.id) } : k) });
                    });
                    return;
                }
                case 'kabel-loeschen':
                    kabelWahl = null;
                    setzen({ ...projekt, kabel: projekt.kabel.filter((_k, i) => i !== Number(id)) }, 'Kabelweg entfernen');
                    break;
                case 'kabel-waehlen': {
                    const index = Number(id);
                    if (weg || !projekt.kabel[index])
                        return;
                    auswahl = teilAuswahl = markiert = offen = ersterPin = zweiterPin = null;
                    kabelWahl = kabelWahl === index ? null : index;
                    break;
                }
                case 'kabel-name': {
                    const index = Number(id), kabel = projekt.kabel[index];
                    if (!kabel || !bearbeitbar())
                        return;
                    dialog('Kabel benennen', `<label>Bezeichnung <input name="name" maxlength="40" placeholder="z. B. W1"
            value="${esc(kabel.name ?? kabel.bezeichnung ?? '')}"></label>`, 'Name speichern', daten => {
                        const name = String(daten.get('name') ?? '').trim();
                        const { name: _vorher, bezeichnung: _alt, ...weg } = kabel;
                        setzen({ ...projekt, kabel: projekt.kabel.map((k, i) => i === index ? { ...weg, ...(name ? { name } : {}) } : k) });
                    });
                    return;
                }
                case 'warm':
                    temperatur = 65;
                    break;
                case 'kalt':
                    temperatur = 20;
                    break;
                case 'bedienen':
                    bedienen(id);
                    return;
                case 'sim-pause':
                    zeitVersatz = spurZeit();
                    zeitBasis = performance.now();
                    pausiert = !pausiert;
                    letzterTakt = performance.now();
                    break;
                case 'kreis':
                    kreisFilter = id === 'haupt' || id === 'steuer' ? id : 'alles';
                    aktualisieren(false);
                    return;
                case 'marker-live':
                    markerZeit = null;
                    aktualisieren(false);
                    ui('.ta-zeitmarker').focus({ preventScroll: true });
                    return;
                case 'marker-merken':
                    markerMerk = markerMerk === null ? (markerZeit ?? spurZeit()) : null;
                    aktualisieren(false);
                    return;
                case 'kontakt-zeigen': {
                    const teil = modell.teile.find(t => t.id === id);
                    if (!teil)
                        return;
                    if (!modell.kreisZeigt(modell.kreisKarte(projekt.adern).get(teil.id) ?? 'steuer', kreisFilter))
                        kreisFilter = 'alles';
                    zeigeStelle(teil.klemmen.map(nr => teil.id + ':' + nr), (teil.zeichen.startsWith('spule') ? 'Spule ' : 'Kontakt ') + teil.bmk + ' ist im Schaltplan markiert.');
                    return;
                }
                case 'schaltfolge':
                    folgeSichtbar = !folgeSichtbar;
                    aktualisieren(false);
                    if (folgeSichtbar)
                        ui('.ta-schaltfolge').scrollIntoView({ block: 'nearest' });
                    return;
                case 'sim-schritt':
                    zeitVersatz = spurZeit() + 1;
                    zeitBasis = performance.now();
                    pausiert = true;
                    letzterTakt = performance.now();
                    neuRechnen(1);
                    aktualisieren(false);
                    return;
                case 'zeit':
                    zeitVersatz += 30;
                    neuRechnen(30);
                    aktualisieren(false);
                    return;
                case 'tonpegel':
                    tonDialog();
                    return;
                case 'ton': {
                    stumm = ton || !!tonStart;
                    Store.setMeta(stummSchluessel, stumm);
                    if (stumm) {
                        ton = false;
                        audio.stopp();
                        aktualisieren(false);
                    }
                    else
                        void tonStarten();
                    return;
                }
                default: {
                    const svg = event.target.closest('.ta-plan');
                    if (!svg || (!zeichenwerkzeug && !knickEinfuegen && !knotenEin && !(platzieren && auswahl) && !(ansicht === 'installation' && weg?.von) && !zeichenWeg))
                        return;
                    const p = punktBei(svg, event);
                    if (!p)
                        return;
                    if (zeichenwerkzeug)
                        zeichneMarke(p);
                    else if (knickEinfuegen)
                        knickSetzen(null, p);
                    else if (knotenEin && ansicht === 'stromlauf')
                        abzweigSetzen(p, null);
                    else if (platzieren && auswahl)
                        positionSetzen(p);
                    else if (zeichenWeg)
                        leitungspunktSetzen(p);
                    else if (weg)
                        weg.punkte.push(p);
                }
            }
            aktualisieren();
        });
        const zeichenflaeche = ui('.ta-bild');
        zeichenflaeche.addEventListener('dblclick', e => {
            if (!zeichenWeg || !(e.target instanceof Element) || !e.target.closest('.ta-plan'))
                return;
            e.preventDefault();
            leitungswegFertig();
            aktualisieren();
        });
        zeichenflaeche.addEventListener('pointerdown', e => {
            if (!planBedienen || e.button !== 0 || !e.isPrimary || gehalten)
                return;
            const id = e.target.closest('.ta-symbol[data-aktion="bedienen"]')?.dataset.id;
            if (!id || tastTimer.has(id) || !modell.bedienung.some(b => b.id === id && b.art === 'taster'))
                return;
            e.preventDefault();
            zeichenflaeche.setPointerCapture(e.pointerId);
            gehalten = { id, zeiger: e.pointerId };
            stellungen[id] = 1;
            schalterKlang('taster', true);
            aktualisieren();
        });
        const loslassen = (e) => {
            if (!gehalten || (e instanceof PointerEvent && e.pointerId !== gehalten.zeiger))
                return;
            stellungen[gehalten.id] = 0;
            gehalten = null;
            schalterKlang('taster', false);
            aktualisieren();
        };
        for (const ereignis of ['pointerup', 'pointercancel', 'lostpointercapture'])
            zeichenflaeche.addEventListener(ereignis, loslassen);
        window.addEventListener('blur', loslassen, { signal: menueereignisse.signal });
        const plangroesse = typeof ResizeObserver === 'function' ? new ResizeObserver(beschriftungAnpassen) : null;
        plangroesse?.observe(zeichenflaeche);
        plangroesse?.observe(ui('.ta-vergleichsbild'));
        let pan = null;
        let pinch = null;
        zeichenflaeche.addEventListener('scroll', miniAusschnitt);
        zeichenflaeche.addEventListener('wheel', e => {
            if (!(e.ctrlKey || e.metaKey) || ansicht === 'verdrahtung')
                return;
            e.preventDefault();
            bildZoom((zoom.get(ansicht) ?? 1) * Math.exp(-e.deltaY * .003), e.clientX, e.clientY);
        }, { passive: false });
        const zweiFinger = (event) => {
            const a = event.touches.item(0), b = event.touches.item(1);
            return a && b ? { abstand: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
                x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 } : null;
        };
        zeichenflaeche.addEventListener('touchstart', e => {
            const mitte = zweiFinger(e);
            if (!mitte || ansicht === 'verdrahtung')
                return;
            e.preventDefault();
            if (zieh) {
                projekt = zieh.basis;
                modell = werkstatt.fuerProjekt(projekt);
                zieh = null;
                ausrichtung = {};
                flaecheMalen();
            }
            scrollGeste = null;
            gruppengeste = null;
            pan = null;
            pinch = { abstand: mitte.abstand, faktor: zoom.get(ansicht) ?? 1 };
        }, { passive: false });
        zeichenflaeche.addEventListener('touchmove', e => {
            const mitte = zweiFinger(e);
            if (!mitte || !pinch)
                return;
            e.preventDefault();
            bildZoom(pinch.faktor * mitte.abstand / pinch.abstand, mitte.x, mitte.y);
        }, { passive: false });
        for (const name of ['touchend', 'touchcancel'])
            zeichenflaeche.addEventListener(name, () => { pinch = null; });
        zeichenflaeche.addEventListener('pointerdown', e => {
            if (e.button !== 1 && (!panoramamodus || e.button !== 0))
                return;
            e.preventDefault();
            pan = { id: e.pointerId, x: e.clientX, y: e.clientY, links: zeichenflaeche.scrollLeft, oben: zeichenflaeche.scrollTop };
            zeichenflaeche.setPointerCapture(e.pointerId);
        });
        zeichenflaeche.addEventListener('pointermove', e => {
            if (pan?.id === e.pointerId) {
                zeichenflaeche.scrollTo(pan.links + pan.x - e.clientX, pan.oben + pan.y - e.clientY);
                gruppenklickUnterdrueckt = true;
            }
        });
        for (const name of ['pointerup', 'pointercancel'])
            zeichenflaeche.addEventListener(name, () => { pan = null; });
        for (const name of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
            zeichenflaeche.addEventListener(name, e => { if (!pinch)
                gruppenZeiger(e); });
        }
        ui('.ta-mini').addEventListener('click', e => {
            const r = ui('.ta-mini').getBoundingClientRect();
            const x = e.detail ? (e.clientX - r.left) / r.width : .5;
            const y = e.detail ? (e.clientY - r.top) / r.height : .5;
            zeichenflaeche.scrollTo(x * zeichenflaeche.scrollWidth - zeichenflaeche.clientWidth / 2, y * zeichenflaeche.scrollHeight - zeichenflaeche.clientHeight / 2);
        });
        wurzel.addEventListener('change', e => {
            const feld = e.target;
            if (feld instanceof HTMLSelectElement && feld.dataset.kreisTeil !== undefined) {
                const e0 = projekt.entwurf;
                if (!bearbeitbar() || !e0)
                    return;
                const wert = feld.value;
                schreiben({ ...e0, teile: e0.teile.map(k => {
                        if (k.id !== feld.dataset.kreisTeil)
                            return k;
                        const neu = { ...k };
                        delete neu.kreis;
                        return wert === 'haupt' || wert === 'steuer' ? { ...neu, kreis: wert } : neu;
                    }) }, 'Stromkreis geändert');
                return;
            }
            if (!(feld instanceof HTMLSelectElement) || !feld.dataset.kabelAder)
                return;
            kabelFuerAderSetzen(feld.dataset.kabelAder, feld.value === '' ? null : Number(feld.value));
            aktualisieren();
        });
        wurzel.querySelector('[data-feld="vergleich"]').addEventListener('change', e => {
            const sicht = e.target.value;
            if (Object.hasOwn(ansichten, sicht) && sicht !== ansicht) {
                vergleich = sicht;
                vergleichMalen();
            }
        });
        ui('.ta-neue-ader').addEventListener('change', e => {
            const feld = e.target;
            if (feld.name === 'farbe')
                neueAderfarbe = werkstatt.istAderfarbe(feld.value) ? feld.value : undefined;
            if (feld.name === 'kennzeichen')
                neuesKennzeichen = werkstatt.istKennzeichen(feld.value) ? feld.value : undefined;
            const name = feld.name;
            aktualisieren(false);
            ui(`.ta-neue-ader select[name="${name}"]`).focus({ preventScroll: true });
        });
        ui('.ta-katalog-suche').addEventListener('input', paletteMalen);
        ui('.ta-schnellsuche').addEventListener('input', schnellwahlMalen);
        ui('.ta-schnellsuche').addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.repeat) {
                e.preventDefault();
                e.stopPropagation();
                const id = ui('.ta-schnelltreffer').querySelector('[data-aktion="schnell-teil"]')?.dataset.id;
                if (id) {
                    if (palettenTeil === id)
                        palettenTeil = null;
                    platzierungWaehlen(id);
                    if (palettenTeil)
                        platzierePalettenTeil(id, freierPlatz());
                    aktualisieren();
                }
            }
            else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                ui('.ta-schnellsuche').value = '';
                palettenTeil = null;
                aktualisieren(false);
                ui('.ta-haupt').focus({ preventScroll: true });
            }
        });
        const vorschauWaehlen = (ziel) => {
            const id = (ziel instanceof Element ? ziel.closest('button[data-aktion="palette-teil"]') : null)?.dataset.id;
            if (id && id !== palettenVorschau) {
                palettenVorschau = id;
                paletteMalen();
            }
        };
        ui('.ta-katalog-liste').addEventListener('focusin', e => vorschauWaehlen(e.target));
        ui('.ta-katalog-liste').addEventListener('pointerover', e => vorschauWaehlen(e.target));
        ui('.ta-katalog').addEventListener('keydown', e => {
            if (e.altKey || e.ctrlKey || e.metaKey)
                return;
            const ziel = e.target instanceof Element ? e.target : null;
            const suche = ziel?.matches('.ta-katalog-suche') ?? false;
            const knopf = ziel?.closest('button[data-aktion="palette-teil"]') ?? null;
            if (!suche && !knopf)
                return;
            e.stopPropagation();
            const knoepfe = Array.from(ui('.ta-katalog-liste').querySelectorAll('button[data-aktion="palette-teil"]'));
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const i = knopf ? knoepfe.indexOf(knopf) : -1;
                const weiter = e.key === 'ArrowDown' ? i + 1 : i - 1;
                if (weiter < 0)
                    ui('.ta-katalog-suche').focus({ preventScroll: true });
                else
                    knoepfe[Math.min(weiter, knoepfe.length - 1)]?.focus();
            }
            else if (e.key === 'Enter' && !e.repeat) {
                e.preventDefault();
                const id = (knopf ?? knoepfe[0])?.dataset.id;
                if (id)
                    palettenTeilEinsetzen(id);
            }
            else if (e.key === 'Escape') {
                e.preventDefault();
                const feld = wurzel.querySelector('.ta-katalog-suche');
                feld.value = '';
                palettenVorschau = null;
                paletteMalen();
                feld.focus({ preventScroll: true });
            }
        });
        ui('.ta-katalog-liste').addEventListener('dragstart', e => {
            const b = e.target.closest('button[data-aktion="palette-teil"]');
            if (!b?.dataset.id || !e.dataTransfer)
                return;
            e.dataTransfer.setData('application/x-redion-bauteil', b.dataset.id);
            e.dataTransfer.effectAllowed = 'copy';
        });
        zeichenflaeche.addEventListener('dragover', e => {
            if (paletteOffen && bearbeitbar() && ansicht === 'stromlauf'
                && e.dataTransfer?.types.includes('application/x-redion-bauteil')) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
            }
        });
        zeichenflaeche.addEventListener('drop', e => {
            const art = e.dataTransfer?.getData('application/x-redion-bauteil');
            const svg = e.target.closest('.ta-plan');
            if (!art || !svg || !paletteOffen || !bearbeitbar() || ansicht !== 'stromlauf')
                return;
            e.preventDefault();
            const punkt = punktBei(svg, e);
            if (punkt) {
                platzierePalettenTeil(art, punkt);
                aktualisieren();
            }
        });
        zeichenflaeche.addEventListener('pointermove', e => {
            const pin = e.target.closest('.ta-anschlussziel')?.dataset.id ?? null;
            zielPin = pin;
            const svg = e.target.closest('.ta-plan');
            freieLinie = e.shiftKey;
            anschlussVorschau(pin, svg && ersterPin && ansicht === 'stromlauf' && modus === 'verdrahten' ? punktBei(svg, e, e.shiftKey) : null);
        });
        zeichenflaeche.addEventListener('pointerleave', () => {
            zielPin = null;
            anschlussVorschau(null);
        });
        zeichenflaeche.addEventListener('pointerdown', ziehStarten);
        zeichenflaeche.addEventListener('pointermove', ziehBewegen);
        zeichenflaeche.addEventListener('pointerup', ziehBeenden);
        zeichenflaeche.addEventListener('pointercancel', ziehBeenden);
        wurzel.addEventListener('keydown', e => {
            if (e.target instanceof SVGElement && knickMitPfeiltasteVerschieben(e, e.target))
                return;
            const strg = (e.ctrlKey || e.metaKey) && !e.altKey;
            const inFeld = e.target instanceof Element && !!e.target.closest('input, textarea, select, [contenteditable], dialog');
            if (strg && !inFeld) {
                const taste = e.key.toLowerCase();
                if (taste === 'z' || taste === 'y') {
                    e.preventDefault();
                    if (verlaufSchritt(taste === 'z' && !e.shiftKey))
                        aktualisieren(false);
                    return;
                }
                if (taste === 'd' && !e.shiftKey && schnellAktiv() && !gruppenmodus && auswahl && !markiert
                    && modus === 'verdrahten' && !planBedienen && !stromzange && !ersterPin && !palettenTeil) {
                    const neu = werkstatt.gruppeKopieren(projekt, new Set([auswahl]));
                    if (neu) {
                        e.preventDefault();
                        setzen(neu.projekt, 'Bauteil duplizieren');
                        const id = [...neu.auswahl][0];
                        const teil = modell.teile.find(t => t.bmk === id);
                        if (teil)
                            gruppeZeigen(teil.id);
                        hinweis = 'Bauteil dupliziert.';
                        aktualisieren();
                        return;
                    }
                }
                if (taste === 'd' && !e.shiftKey && gruppenmodus && gruppe.size) {
                    e.preventDefault();
                    gruppenAktion('kopieren');
                    aktualisieren(false);
                    return;
                }
            }
            if (schnellAktiv() && !inFeld && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
                const taste = e.key.toLowerCase();
                if (taste === 'b') {
                    e.preventDefault();
                    ui('.ta-schnellsuche').focus({ preventScroll: true });
                    return;
                }
                if (['w', 't', 'm', 'p', 'f'].includes(taste)) {
                    const ziel = taste === 'w' ? '[data-aktion="modus"][data-id="verdrahten"]'
                        : taste === 't' ? '[data-aktion="modus"][data-id="bedienen"]'
                            : taste === 'm' ? '[data-aktion="modus"][data-id="messen"]'
                                : taste === 'p' ? '[data-aktion="versorgung"]' : '[data-aktion="planfokus"]';
                    const knopf = wurzel.querySelector(ziel);
                    if (knopf) {
                        e.preventDefault();
                        knopf.click();
                    }
                    return;
                }
            }
            const seitenTaste = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey
                && (e.code === 'Digit1' || e.code === 'Digit2');
            const zielElement = e.target instanceof Element ? e.target : null;
            const palettenSuche = e.code === 'Digit1' && zielElement?.matches('.ta-katalog-suche');
            if (seitenTaste && (palettenSuche || !zielElement?.closest('input, textarea, select, [contenteditable], dialog'))) {
                if (e.code === 'Digit1') {
                    if (ansicht !== 'stromlauf' || !bearbeitbar() || (!paletteOffen && (modus !== 'verdrahten' || planBedienen || stromzange)))
                        return;
                    e.preventDefault();
                    paletteOffen = !paletteOffen;
                    palettenTeil = null;
                    aktualisieren(false);
                    ui(paletteOffen ? '.ta-katalog-suche' : '.ta-haupt').focus({ preventScroll: true });
                }
                else {
                    e.preventDefault();
                    inspektorOffen = !inspektorOffen;
                    aktualisieren(false);
                    ui(inspektorOffen ? '.ta-inspektor' : '.ta-haupt').focus({ preventScroll: true });
                }
                return;
            }
            if (modus === 'messen' && !stromzange && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat
                && ['r', 'R', 's', 'S'].includes(e.key)
                && !(e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable], dialog'))) {
                e.preventDefault();
                messspitze = e.key.toLowerCase() === 'r' ? 'rot' : 'schwarz';
                hinweis = (messspitze === 'rot' ? 'Rote' : 'Schwarze') + ' Messspitze: Klemme anklicken.';
                aktualisieren(false);
                return;
            }
            if (modus !== 'messen' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && bearbeitbar() && ansicht === 'stromlauf'
                && e.target instanceof Element && e.target.closest('.ta-plan')
                && !e.target.closest('input, textarea, select, [contenteditable], dialog')) {
                const teilId = e.target.closest('[data-teil]')?.getAttribute('data-teil') ?? teilAuswahl;
                const schritt = e.shiftKey ? 100 : 20;
                const richtung = { ArrowLeft: [-schritt, 0], ArrowRight: [schritt, 0], ArrowUp: [0, -schritt], ArrowDown: [0, schritt] };
                if (teilId && (richtung[e.key] || e.key === 'r' || e.key === 'R')) {
                    e.preventDefault();
                    if (richtung[e.key])
                        teilVerschieben(teilId, richtung[e.key]);
                    else
                        teilDrehen(teilId);
                    return;
                }
            }
            if (zeichenWeg && (e.key === 'Enter' || e.key === 'Escape')
                && !(e.target instanceof Element && e.target.closest('dialog, input, select, textarea'))) {
                e.preventDefault();
                if (e.key === 'Enter')
                    leitungswegFertig();
                else {
                    zeichenWeg = null;
                    hinweis = 'Leitungsweg abgebrochen.';
                }
                aktualisieren(false);
                return;
            }
            if (e.key === 'Escape' && ersterPin && modus === 'verdrahten' && !e.target.closest('dialog')) {
                ersterPin = zielPin = null;
                ecken = [];
                aktualisieren(false);
                e.preventDefault();
                return;
            }
            if (e.key === 'Escape' && !aderAuswahlAktiv && aderGruppe.size && !e.target.closest('dialog')) {
                aderGruppe.clear();
                aktualisieren(false);
                e.preventDefault();
                return;
            }
            const offenesMenue = e.key === 'Escape' ? menues.find(menue => menue.open) : undefined;
            if (offenesMenue) {
                e.preventDefault();
                e.stopPropagation();
                offenesMenue.open = false;
                offenesMenue.querySelector('summary')?.focus({ preventScroll: true });
                return;
            }
            if (e.key === 'Escape' && schnellAktiv() && palettenTeil && !inFeld) {
                e.preventDefault();
                palettenTeil = null;
                aktualisieren(false);
                return;
            }
            if (e.key === 'Escape' && (paletteOffen || palettenTeil || lernBauteil || gruppenmodus || inspektorOffen)) {
                const fokus = paletteOffen ? '.ta-werkzeugmenue summary' : inspektorOffen ? '[data-aktion="inspektor"]' : null;
                paletteOffen = false;
                palettenTeil = lernBauteil = null;
                gruppenmodus = false;
                gruppe.clear();
                inspektorOffen = false;
                aktualisieren(false);
                if (fokus)
                    ui(fokus).focus({ preventScroll: true });
                e.preventDefault();
                return;
            }
            if (e.key === 'Escape' && hinweisZiele.size && !(e.target instanceof Element && e.target.closest('dialog'))) {
                hinweisZiele = new Set();
                lernMarkierung = null;
                hinweis = 'Hervorhebung aufgehoben.';
                aktualisieren(false);
                e.preventDefault();
                return;
            }
            if (e.key === 'Escape' && !ui('.ta-planstatus').hidden && (markiert || ersterPin || auswahl || kabelWahl !== null)
                && !(e.target instanceof Element && e.target.closest('dialog'))) {
                planAuswahlLeeren();
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            if (e.key === 'Escape' && aderAuswahlAktiv && !(e.target instanceof Element && e.target.closest('dialog'))) {
                e.preventDefault();
                e.stopPropagation();
                ui('[data-aktion="aderwahl"]').click();
                ui('[data-aktion="aderwahl"]').focus({ preventScroll: true });
                return;
            }
            if (e.key === 'Escape' && planfokus && !(e.target instanceof Element && e.target.closest('dialog'))) {
                e.preventDefault();
                e.stopPropagation();
                ui('[data-aktion="planfokus"]').click();
                ui('[data-aktion="planfokus"]').focus({ preventScroll: true });
                return;
            }
            if (e.target instanceof HTMLButtonElement && e.target.dataset.aktion === 'ansicht'
                && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
                const knoepfe = Array.from(wurzel.querySelectorAll('[data-aktion="ansicht"]'));
                const i = knoepfe.indexOf(e.target);
                const ziel = e.key === 'Home' ? 0 : e.key === 'End' ? knoepfe.length - 1
                    : (i + knoepfe.length + (e.key === 'ArrowLeft' ? -1 : 1)) % knoepfe.length;
                e.preventDefault();
                knoepfe[ziel]?.focus();
                knoepfe[ziel]?.click();
                return;
            }
            const radioGruppe = e.target instanceof HTMLButtonElement ? e.target.closest('.ta-taetigkeit') : null;
            if (radioGruppe && e.target instanceof HTMLButtonElement && ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
                const offen = Array.from(radioGruppe.querySelectorAll('[role="radio"]:not(:disabled)'));
                const i = offen.indexOf(e.target);
                if (i < 0)
                    return;
                const vor = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
                const ziel = e.key === 'Home' ? 0 : e.key === 'End' ? offen.length - 1
                    : (i + offen.length + (vor ? -1 : 1)) % offen.length;
                e.preventDefault();
                const gewaehlt = offen[ziel];
                if (!gewaehlt)
                    return;
                const name = gewaehlt.dataset.id;
                gewaehlt.click();
                wurzel.querySelector(`[data-aktion="modus"][role="radio"][data-id="${name}"]`)?.focus({ preventScroll: true });
                return;
            }
            if (!(e.target instanceof SVGElement) || !e.target.matches('[data-aktion]'))
                return;
            if (![' ', 'Enter'].includes(e.key))
                return;
            e.preventDefault();
            if (!e.repeat)
                e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        wurzel.querySelector('#ta-temperatur').addEventListener('input', e => {
            temperatur = Number(e.target.value);
            aktualisieren();
        });
        aufgabenFeld.addEventListener('change', () => {
            const code = aufgabenFeld.value;
            if (!werkstatt.istModus(code) || aufgabe === code)
                return;
            if (!projekte.some(p => p.id === projekt.id))
                speichern();
            schalten(letztesProjekt(code) ?? neuesProjekt(code));
            Store.setMeta(speicher + ':aufgabe', code);
            aktualisieren();
        });
        importFeld.addEventListener('change', async () => {
            const datei = importFeld.files?.[0];
            importFeld.value = '';
            if (!datei)
                return;
            try {
                const paket = await leseProjektDatei(datei, vorhandenesZumImport());
                await geraeteSichern(paket.neueGeraete);
                await staendeSichern(paket.projekt.id, paket.staende);
                if (!wurzel.isConnected)
                    return;
                eigeneKopie(paket.projekt, ['Projekt als neue Kopie importiert.', ...paket.meldungen].join(' '));
                aktualisieren();
            }
            catch (e) {
                if (wurzel.isConnected)
                    lauftext(e instanceof Error ? e.message : 'Die Projektdatei konnte nicht gelesen werden.');
            }
        });
        projektFeld.addEventListener('change', () => {
            const p = projekte.find(k => k.id === projektFeld.value);
            if (p) {
                schalten(p);
                aktualisieren();
            }
        });
        const takt = window.setInterval(() => {
            const jetzt = performance.now();
            const delta = (jetzt - letzterTakt) / 1000;
            letzterTakt = jetzt;
            if (!pausiert) {
                for (const { id, art } of modell.signale) {
                    if (art !== 'motor')
                        continue;
                    const an = istAn(id);
                    const r = rotoren.get(id) ?? { an: false, stopp: 0 };
                    if (an !== r.an) {
                        r.an = an;
                        r.stopp = an ? 0 : performance.now();
                        rotoren.set(id, r);
                    }
                    const zustand = motorZustand(id);
                    for (const rotor of wurzel.querySelectorAll(`[data-rotor="${id}"]`)) {
                        rotor.classList.toggle('ta-laeuft', zustand === 'laeuft');
                        rotor.classList.toggle('ta-auslauf', zustand === 'auslauf');
                    }
                    for (const text of wurzel.querySelectorAll(`[data-motorstand="${id}"]`))
                        text.textContent = zustand === 'laeuft' ? 'Läuft' : zustand === 'auslauf' ? 'Auslauf' : 'Still';
                    for (const title of wurzel.querySelectorAll(`[data-zustand="${id}"]`))
                        title.textContent = `${id} · ${modell.geraete[id] ?? id}${zustandsText(id)}`;
                }
            }
            if (pausiert || zieh?.bewegt || !modell.zeitAngaben.some(([id]) => modell.zeitLaeuft(id, ergebnis, uhren)))
                return;
            const zuvor = modell.zeitAngaben.map(([id]) => Math.ceil(uhren[id] ?? 0)).join(',');
            neuRechnen(delta);
            if (modell.zeitAngaben.map(([id]) => Math.ceil(uhren[id] ?? 0)).join(',') !== zuvor)
                aktualisieren(false);
        }, 250);
        const beobachter = new MutationObserver(() => {
            if (wurzel.isConnected)
                return;
            beobachter.disconnect();
            menueereignisse.abort();
            plangroesse?.disconnect();
            window.clearInterval(takt);
            window.removeEventListener('pagehide', beimVerlassen);
            document.removeEventListener('visibilitychange', beimVersteckt);
            notsichernJetzt();
            simulationStoppen();
            audio.schliessen();
        });
        const beimVerlassen = () => notsichernJetzt();
        const beimVersteckt = () => { if (document.visibilityState === 'hidden')
            notsichernJetzt(); };
        window.addEventListener('pagehide', beimVerlassen);
        document.addEventListener('visibilitychange', beimVersteckt);
        beobachter.observe(document.body, { childList: true, subtree: true });
        if (eingang) {
            speichern();
            Store.setMeta(speicher + ':aufgabe', aufgabe);
            hinweis = 'Projekt als neue Kopie importiert.' + (eingangsMeldung ? ' ' + eingangsMeldung : '');
        }
        zuletztMerken(projekt);
        aktualisieren(false);
        gesichertJson = JSON.stringify(projekt);
        notsicherungAnbieten();
    }
    function oeffne(aufgabe, importiert, importMeldung, gewaehlt) {
        Seitenleiste.reiter('elektro');
        App.zeigeSonder('Elektro-Werkstatt', (wrap) => {
            const eingang = importiert;
            importiert = undefined;
            zeichnen(wrap, aufgabe, eingang, importMeldung, gewaehlt);
        });
    }
    function oeffneProjekt(id, ansicht) {
        if (!laden().some(p => p.id === id))
            return false;
        const sicht = Object.hasOwn(ansichten, ansicht) ? ansicht : 'stromlauf';
        oeffne(undefined, undefined, undefined, { projekt: id, ansicht: sicht });
        return true;
    }
    async function importDatei(datei) {
        const paket = await leseProjektDatei(datei, vorhandenesZumImport());
        await geraeteSichern(paket.neueGeraete);
        await staendeSichern(paket.projekt.id, paket.staende);
        oeffne(werkstatt.aufgabeVon(paket.projekt), paket.projekt, paket.meldungen.join(' ') || undefined);
    }
    function schaltplanUebernehmen(plan, geometrie) {
        oeffne('eigen', werkstatt.ausSchaltplan(Ids.long(), plan, geometrie));
    }
    if (typeof Register !== 'undefined')
        Register.befehle?.melde({ titel: 'Elektro-Werkstatt', gruppe: 'Elektro', tun: () => oeffne() });
    return { oeffne, oeffneProjekt, importDatei, istProjektDatei, schaltplanUebernehmen, bindeDateien, bindeSeite, staendeVon };
})();
