# Update-Prüfung der Elektro-Werkstatt unter Windows

Stand: Etappe 9 (Plan-Punkte 47 und 48). Dieses Dokument sagt, was geprüft wird, was dafür
läuft und was bisher **nie auf Windows** gelaufen ist.

## Was hier lokal geprüft wird

Auf dem Entwicklungsrechner gibt es kein Windows. Lokal laufen deshalb nur die Teile, die
ohne Installer und ohne Electron auskommen:

| Prüfung | Was sie hält |
|---|---|
| `pruefungen/fixtures/elektro-alt/erzeugen.mts` | Erzeugt fünf Projektdateien mit dem Modell vom Stand der Basis (Branch `feat/elektro-werkstatt-design`, Commit `90e89918`), nicht mit dem heutigen. |
| `pruefungen/elektro-altbestand.test.mts` | Jede Altdatei lädt mit dem aktuellen gebauten Modell, bleibt ein Projekt, behält Teile- und Adernzahl, lässt die Simulation laufen und ist beim Export → Import stabil. |
| `pruefungen/elektro-altbestand.browser.test.mts` | Die Altdateien laufen über die Import-Oberfläche (Dateiauswahl) bei 1366 px und 390 px: Plan erscheint, Versorgung schaltet auf »ein«. |

Die Altdateien liegen in `pruefungen/fixtures/elektro-alt/` (Endung `.redion-elektro.json`).
Sie werden nicht neu erzeugt, wenn sich das Modell ändert. Wer sie neu erzeugt, muss den
Commit im Kopf von `erzeugen.mts` angeben und die Dateien im selben Zug mit einschecken.

## Was der Windows-Workflow tut

Datei: `.github/workflows/elektro-windows-update-pruefung.yml`. Auslöser: **nur** `workflow_dispatch`
mit der Eingabe `vorherige_version` (Release-Tag). Es gibt keinen Auslöser für Push, Tag oder
Release, und der Workflow veröffentlicht nichts.

1. Web-Code und die Windows-Hülle bauen (wie `windows-app.yml`).
2. Die vorherige Version aus dem Release laden (`gh release download`, Muster `*.exe`) und still
   installieren (NSIS `/S`) nach `%LOCALAPPDATA%\Programs\Redion`.
3. Mit der vorherigen Version die fünf Altdateien über die Import-Oberfläche laden
   (`elektro-windows-update.electron.mts --phase=alt`). Die neuen Projekt-Kennungen landen in
   einer Merkdatei.
4. Die neue Version bauen (NSIS-Setup) und still über die vorherige installieren.
5. Mit der neuen Version die Projekte öffnen (`--phase=neu`): Plan da, Simulation »ein«, Anzahl
   der Teile und Adern gleich wie in der Altdatei (über einen Export verglichen).
6. Die App bekommt eine Firewall-Sperre für ausgehende Verbindungen
   (`New-NetFirewallRule -Action Block`). Dann läuft `elektro-windows-offline.electron.mts`:
   Zeichnen, Simulation, Geräusch (Einträge im Tonprotokoll), Speichern mit Neustart, PDF-Export
   (über 1 KB, beginnt mit `%PDF-`). Jede Anfrage der Seite an das Netz wird mitgeschrieben;
   erlaubt ist nur `redion-local://`.
7. Die Firewall-Regel wird am Ende immer entfernt.

Alle Electron-Prüfungen nutzen ein isoliertes Testprofil unter `%TEMP%\Redion-Testprofile\<32 Hex>`.
Die Kennung wird im Workflow einmal erzeugt und über beide Installationen gleich gehalten, damit
das Update dieselben Projekte sieht.

### Starten

```text
gh workflow run elektro-windows-update-pruefung.yml -f vorherige_version=<Release-Tag>
```

Die Ergebnisse stehen in der Zusammenfassung des Laufs. Die Schritte sind einzeln rot oder grün.

## Was noch NIE auf Windows gelaufen ist

Stand jetzt ist **keiner** der Schritte auf einem echten Windows-System gelaufen. Ausdrücklich offen:

- Der Workflow selbst. Seine Syntax ist geprüft (YAML), seine Schritte nicht.
- Die stille Installation (`/S`) der vorherigen und der neuen Version, einschliesslich Überschreiben
  einer bestehenden Installation.
- Die vorherige Version: Ein Release, das die Elektro-Werkstatt noch nicht hat, besteht den Altdatei-Schritt
  nicht. Das ist gewollt, aber nicht vorab geprüft.
- Die Firewall-Sperre. Ob Windows Firewall den Testkanal von Playwright auf `localhost` mitsperrt,
  ist ungeprüft. Der Workflow hat keine Gegenprobe, die zeigt, dass die Sperre wirkt.
- Die Geräusche unter Windows. Der Lauf prüft nur, dass Einträge im Tonprotokoll entstehen, nicht,
  dass man etwas hört.
- Der PDF-Export und das Speichern unter echten Pfaden (der Lauf überschreibt die Dialoge).
- Der Installer ist unsigniert. Der Assistent (Installation mit Klicks, nicht `/S`) ist nicht geprüft.
- Kein echtes Gerät, kein Touch, kein Stift.

Die Electron-Skripte sind lokal nicht gestartet worden: `windows/node_modules` fehlt auf dem
Entwicklungsrechner, und Electron ist nicht installiert. Der Fehler dort ist ein sauberes
»Cannot find module …electron« und kein Absturz des Prüfskripts.

## Grenzen der Altdateien

Die fünf Dateien sind echte Ausgaben des Stands der Basis, aber nur fünf. Sie decken Beispiele
(Motor-Minuterie, Drehstrom in Stern), eine Übung mit Lernkopie, ein Projekt mit Messungen und
ein eigenes Gerät ab. Andere Projektarten aus früheren Ständen sind nicht vertreten.
