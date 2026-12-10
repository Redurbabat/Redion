# Elektro Studio – Ausbau und Abnahme

Stand: 8. Dezember 2026. Basis: PR #288 (e0905ed), gemeinsame CAD-Ansichten und mobile Korrekturen über PR #289, #290 und #291 in `main` (fba729b). Ziel: ein einziger Elektro-Studio-Editor auf Basis der vorhandenen Planflaeche (Fachzeichnen). Die Werkstatt bleibt nur bis zur verifizierten Übernahme ihrer Funktionen und Bestandsprojekte verfügbar. Schweizer Lernmodell, keine Freigabe oder Messung realer Installationen.

## Phase 1 – im Entwicklungszweig geändert

- Drehfeld: die drei Aussenleiter müssen einer einzigen Quelle und drei verschiedenen Motorklemmen eindeutig zugeordnet sein. Zyklische und ungerade Permutationen liefern unterschiedliche Richtungen. Ohne Versorgung, bei fehlender Phase oder uneindeutigem Netz keine Richtung behaupten.
- Drehfeldstatus im Motorinspektor und in der Geräteansicht; keine zusätzlichen Lösungshinweise in Fehlersuchaufgaben.
- Stromzange: aktiven Leiter live aus dem aktuellen Simulationsergebnis ablesen, Vergleichstabelle ausdrücklich als Momentaufnahmen kennzeichnen.
- Modelltest für sechs Phasenfolgen, Stern und Dreieck, abgeschaltete Versorgung sowie fehlende Phase; Browserzusagen für Drehfeld und Live-Anzeige.

**Abnahme noch offen:** TypeScript, generierte Browserdateien, Einzeldatei, Modell- und Browserläufe, Windows-Paket und reale Bedienung. Keine generierten Dateien von Hand bearbeiten. Der Graphify-Bericht muss nach dem Build aktualisiert werden.

## Phase 2 – im Entwicklungszweig geändert

- Lernkopien: eigene Antworten für ausgeblendete Gerätebeschriftungen erfassen, ändern und löschen. Sollnamen bleiben unverändert. Die Funktionsprüfung bewertet zusätzlich die Beschriftung (Gross-/Kleinschreibung und Leerraum toleriert).
- Das optionale Feld `lernBeschriftungen` ist auf Lernkopien und erlaubte Gerätekennzeichen begrenzt; alte Projektdateien bleiben ohne dieses Feld gültig. Modelltests für falsche/richtige Antworten, Import/Export, Zurücksetzen und ungültige Daten ergänzt.
- Stromzange: nur die passenden Werkzeuge anzeigen, Vergleichswerte mit Zeit und Schaltzustand auch bei ausgeschalteter Versorgung erhalten, ungültige Simulationszustände nicht als gültige Messung übernehmen.
- Browser-Testfälle für Beschriftungsdialog, Fortschritt und getrennte Messwerkzeuge ergänzt. Diese neuen Fälle sind noch nicht als ausgeführt belegt.

## Phase 3 – Messlabor und CI-Korrektur

- TypeScript-Fehler TS7030 im Lernbeschriftungsdialog (CI-Lauf 47688204712) durch expliziten Rückgabepfad behoben; Nachweis der neuen CI ausstehend.
- Virtuelle PE-Verbindungsprüfung am Drehstrom-Motorenklemmenbrett: prüft die Verdrahtung über Adern, Knoten und Reihenklemmen bei ausgeschalteter Modellversorgung. Erkennt Unterbrechung, Fehlverbindung zu anderen Quell-/Motorklemmen und mehrdeutige Quellenzuordnung. Kein realer PE-Widerstand, keine NIN-Freigabe.
- Messkurzbefehle für U-, V- und W-Wicklung; Durchgangsanzeige meldet ungültige Rechenzustände.
- Modell- und Desktop-/Mobil-Browsertests ergänzt, noch nicht als ausgeführt belegt.

## Phase 4 – Zusammenführung: CAD bleibt die Hauptfläche

Entscheidung nach Redurs Rückmeldung: Der bisherige Schaltplaneditor (Planflaeche/Schaltplan) ist die Basis, nicht die Werkstatt-Zeichenfläche. Keine Zwangskonvertierung in die kleinere Werkstattfläche, kein Verlust von Fachzeichen, Ebenen, Freihand oder Leitungsgeometrie.

- Schnellzeichnen wurde zunächst in der Bestandswerkstatt ergänzt; es ist nicht die künftige Hauptfläche.
- In der Planflaeche ist jetzt ein Spannungsmessmodus eingebaut: rote und schwarze Messspitze an beliebigen vorhandenen Klemmen, Auswahl im SVG oder per Liste; Messanzeige unter dem Plan, weiterhin dieselbe Zeichnung und derselbe Stromfluss-Solver. AC: Betrag der Zeigerdifferenz, DC: vorzeichenbehaftete Differenz. Ungültige/nicht konvergierte Zustände liefern keinen Messwert.
- Browser-Testfall zur Messung in derselben CAD-Fläche und Rechenfälle für 230 V, 230√3 V, DC-Polarität und ungültige Zustände ergänzt. Ausführung noch nachzuweisen.

**Migration (offen):** Schaltplan bleibt kanonische Geometrie und Netzliste. Weitere Werkstattansichten und Messgeräte als Projektsichten/Adapter daran binden. Zusätzliche Daten für Gerätepositionen, Grundriss, Übungen und Messprotokolle ohne doppelte elektrische Topologie speichern. Bestehende Werkstattprojekte vollständig und reversibel migrieren, auch eigene Geräte und Lernkopien; Unterschiede der Symbolregister und Klemmenzuordnung prüfen. Erst nach verifizierter Migration und Funktionsparität die zweite Oberfläche und ihren separaten Einstieg entfernen. Bis dahin keine Bestandsdaten löschen. Ein neues Etikett oder ein Wechselknopf allein ist keine Zusammenführung.

## Phase 5 – gemeinsame Ansichten im CAD

- Eine Ansichtsnavigation für Schaltplan, Geräteliste, Verdrahtung und Prüfen auf derselben Planfläche. Geräte- und Netzlisten kommen aus dem bestehenden Prüfzentrum und werden aus dem aktuellen Plan berechnet.
- Verdrahtungsansicht markiert das gewählte Netz in der Zeichnung auch bei laufender Simulation; Kennzeichen und Klemmennummern werden angezeigt. Die Ansicht zeigt Netzzugehörigkeiten, keine physisch verlegten Adern oder erfundenen Leitungslängen.
- Prüffach unterhalb des Plans statt als verdeckendes Overlay in den neuen Ansichten.
- TypeScript-Indexfehler im Test korrigiert. Der frühere Prüflauf 47694464661 scheiterte zudem an der nicht nachgezogenen generierten Einzeldatei.
- Browser-Test mit Screenshot-Aufnahme für Schaltplan, Geräteliste, Verdrahtung und Spannungsmessung auf Desktop und Handy. Workspace-Editor-CI baut die Einzeldatei und sammelt die PNGs als Artefakte. Aktuelle Screenshots und bestandene Prüfungen noch nicht nachgewiesen.

Physische Geräteansicht, Grundriss, vollständige Übernahme der Werkstatt-Mess- und Lernfunktionen sowie Migration alter Projekte bleiben offen.

## Phase 6 – Messprotokoll und Gerätebedienung im gemeinsamen CAD

- Die mobile Spannungsmessung liegt oberhalb des Schaltplans und der Messknopf in der scrollbaren Ansichtsnavigation. Der Workspace-Editor-Lauf 47696937726 bestand die Desktop- und Handy-Browserprüfung vor den nachfolgenden Erweiterungen. Die Build-Ausgaben wurden im Commit 2859917 aktualisiert.
- Das Spannungsmessprotokoll hält bis zu 100 Momentaufnahmen mit Klemmen, Zeit und Schaltzustand in der Editorsitzung. CSV-Export und Entfernen einzelner Einträge; keine automatische dauerhafte Speicherung. Der doppelte Variablenname im CSV-Browsertest wurde korrigiert.
- Neue Ansicht Geräte: modellhafte Fronten mit den Anschlussnummern der vorhandenen CAD-Bauteile, Live-Zustand und verfügbaren U/I-Werten. Schaltbare Geräte verwenden dieselben Schalterstellungen und denselben Solver wie der Schaltplan. Taster teilen die Halte-/Loslasslogik für Maus, Touch und Tastatur; Fokuswechsel löst den Taster.
- Gerätebedienung ist keine zweite Zeichnung, keine Herstellerabbildung und keine frei platzierbare mechanische Installationswand. Physischer Grundriss, Geräteplatzierung, Bestandsmigration, weitere Messgeräte und Lernaufgaben bleiben offen.
- Browsertest und Screenshot-Aufnahme für die Gerätebedienung ergänzt. Die neuen Änderungen benötigen einen erfolgreichen Build und Testlauf.

## Abnahme und Korrekturen am 7. Dezember 2026

- Die Browserprüfung der Schaltplanübernahme, der eigenen Lernübungen und der Zeichenfläche bestand auf REDHome mit Windows Edge jeweils für Desktop und 390-px-Handyansicht. Dabei entstanden echte Screenshots der gemeinsamen CAD-Ansichten. Das ist keine Abnahme auf einem realen iPhone und kein Nachweis eines neuen installierten Windows-Pakets.
- In den schmalen Gerätekarten stehen Kennzeichen und Gerätename jetzt untereinander. Der neue Browserfall reproduzierte vorher den fehlerhaften Umbruch von `Wechselspannungsquelle` (zwei Textzeilen statt einer). Zwei Kartenspalten und der begrenzte scrollbare Gerätebereich bleiben erhalten.
- Ansichts-, Mess-, Geräte- und Schnellzeichenknöpfe erhalten mindestens 44 px Höhe auch mit Mausbedienung. Der Schnelltrefferbereich kann mit seinen Knöpfen und der horizontalen Scrollleiste wachsen. Die Bestandsgrenze für kleinere Trefferflächen wird nicht angehoben.
- Messanzeige und Messprotokoll lesen denselben aktuellen Spannungswert über eine gemeinsame Funktion; der Messmodus nutzt die vorhandene Netzabfrage. Kein Messwert-Cache, keine zweite Topologie. Die Querverweisprüfung behält ihre Grenze von 123 Paaren und 511 Zugriffen.
- Die Fangradiusprüfung berücksichtigt ausdrücklich die neue Messspitze als vierte Verwendung neben Leitungsstart, Vorschau und Ende.
- Die Screenshot-Aufnahme öffnet die tatsächliche Grossansicht, wartet auf verschwundene Hinweise und fotografiert den Browserausschnitt. Anschliessend wird der vorherige Vollbildzustand wiederhergestellt. Bilder werden nicht nachbearbeitet und nicht ins Git-Repository aufgenommen.
- Die zuvor fehlgeschlagenen Prüfungen `test402` (4/4), `test537` (18/18) und `test635` (9/9) sind nach den Korrekturen gezielt bestanden; ebenso TypeScript, Browser-Build, Einzeldatei und Dienststandprüfung. Der abschliessende Edge-Browserlauf mit Screenshot-Aufnahme bestand auf Desktop (1440 × 1100) und emuliertem Handy (390 × 950) am identischen HTML-Blob `221b182efe9debe584049f014f1ffd2863518dbc` (v1842, Inhalt `b63af1e6cf5bb939`). Am 7. Dezember blockierte die automatische Freigabeprüfung zunächst den Push mangels ausdrücklicher Veröffentlichungsfreigabe. Am 8. Dezember gab der Nutzer das Hochladen, den Pull Request und die Zusammenführung nach erfolgreicher CI frei. Der Integrationsnachweis wird im zugehörigen Pull Request festgehalten.
- Graphify konnte in dieser Umgebung nicht aktualisiert werden: CLI und dokumentierte Installationsquelle fehlen. Der bestehende Bericht bleibt als älterer Orientierungsstand gekennzeichnet; kein neuer Graph-Nachweis wird behauptet.

Die offene Bestandsmigration und die fehlenden Werkstattfunktionen werden durch diese Abnahme nicht als erledigt gezählt.

## Sichtbare Stromrichtung · 8. Dezember 2026 (E833)

- Die vorhandene technische Stromrichtung wird als grosser gefüllter Pfeil
  mit Klemmenpaar dargestellt. Gleichstrom hat eine Pfeilspitze,
  Wechselstrom zwei. Die Form, die Anschlussnamen und eine sichtbare
  Legende erklären den Unterschied zusätzlich zur Farbe.
- Deckender Hintergrund, horizontaler Text und in Bildschirmgrösse
  gehaltene Marken verbessern die Lesbarkeit auf dem Handy und beim Zoomen.
  Die Pfeile stehen ausserhalb des Symbols und bleiben beim Umpolen am
  selben Ort. Beim Einpassen bleibt Platz für die zusätzlichen Anzeigen.
  Bei Nachbarüberdeckung wird eine andere direkt angrenzende Symbolseite
  geprüft; sehr dichte Zeichnungen können weiterhin Überdeckungen enthalten.
- Die bisher entlang der Zeichenreihenfolge laufenden Striche werden durch
  eine neutrale Opazitätspulsierung ersetzt. Ein Netzstromwert ist kein
  gerichteter Strom eines einzelnen Leitungssegments. Systemruhe,
  „Ruhige Darstellung“ und Pause erhalten eine statische Strichelung.
- Ohne Stromfluss verschwinden die Pfeile. Ungültige und nicht konvergierte
  Berechnungen zeigen keinen behaupteten Stromfluss; Pfeile, Leuchten,
  Laborstatus, Fusszeile und Bauteilwerttabelle berücksichtigen diese Grenze.
- Der neue Browserwächter wurde auf der unveränderten v1842-Einzeldatei
  (Blob `221b182efe9debe584049f014f1ffd2863518dbc`) rot ausgeführt:
  Die echte DC-Fixture rechnete gültig und konvergiert; danach fehlte genau
  die neue Region „Stromrichtung“. Expliziter Laufabschluss: Exit 1.
  Der erfolgreiche Lauf am neuen Build und die Originalbilder werden vor
  der Integration ergänzt.

## Weiterer Ausbau (nicht als erledigt zählen)

| Priorität | Arbeitspaket | Abnahme |
|---|---|---|
| P0 | Integration #288 und bestehende Regressionen | aktuelle CI abwarten; Kontrast, mobile Trefferflächen, Projektstände mit eigenen Geräten, keine Datenverluste; alte und neue Projektdateien prüfen |
| P0 | Fokusmodus, flexible Docks und Tabs | bei 1366×768 und Windows 150 % messen; 85–90 % Planfläche nur im reinen Vollbild, Werkzeuge über kompakte Leiste erreichbar; Esc, Tastatur, Touch, hoher Kontrast |
| P1 | Ein gemeinsames Netzmodell für Schema, Geräte, Verdrahtung, Grundriss und Schaltfolge | dieselbe Klemmen-ID und Verbindungen in allen Ansichten; Auswahl und Undo bleiben konsistent |
| P1 | Physik: Zeitrelais, RLC, AC | vorhandene Zeitsteuerung der Werkstatt mit dem allgemeinen Solver abgleichen; komplexe Admittanzen und Zeitbereich getrennt prüfen; RC analytisch, RL analytisch, RLC Referenzfälle, Netzfrequenz, cos phi, P/Q/S |
| P1 | Motoren | Stern-Dreieck-Anlauf, Verriegelung, Phasenausfall, Anlauf und Drehzahl nur mit dokumentiertem parametrisiertem Modell; keine geschätzten Messwerte als exakt ausgeben |
| P1 | Schutz und Leitungen | FI/LS und Motorschutz mit dokumentierten Kennlinien, Leitungsimpedanzen, Spannungsfall, Kurzschlussstrom und Modellgrenzen; keine NIN-Konformität behaupten |
| P1 | Messlabor | Zweipolprüfer, Widerstand, Isolation, PE-Durchgang und FI-Prüfung als Lernsimulation; sichere spannungsfreie Messmodi; Messbereich, Einheiten und Schaltzustand dokumentieren; Oszilloskop erst mit zeitabhängigem Solver |
| P1 | Lernaufgaben | Sollwerte je Schaltzustand, keine Lösung in Lernkopie verraten; Äquivalenz von Netzen und Funktion testen |
| P2 | Installationswand und Unterverteilung | editierbare T13, Dosen, Schalter, Leitungen, Hutschienen, N/PE-Klemmen, FI/LS; Geräte- und Netzmodell konsistent; Materialliste und Export |
| P2 | EFZ-Lernpfad | Kapitel anhand tatsächlich bereitgestellter Lehrmittel abgleichen; eigene Aufgaben, Muster, Messprotokoll, Zeitlimit, Noten und Fortschritt; keine nicht geprüfte Vollständigkeit versprechen |

## Build und Abnahme

Auf dem Entwicklungszweig mit installierten Projektabhängigkeiten:

```sh
npm run typecheck
npm run bauen:ts
npm run bauen
node --test pruefungen/temperaturalarm.test.mts
node pruefungen/elektro-drehstrom.browser.test.mts
node pruefungen/elektro-multimeter.browser.test.mts
graphify update .
```

Zusätzlich die zugehörigen Elektro- und vollständigen Regressionsläufe sowie Windows-Offline-Paketprüfungen ausführen. Ergebnisse und erzeugte Dateien committen, bevor der Draft bereit zur Integration ist.
