# RED Ecosystem – Integrations- und Abnahmevertrag (Agent 05)

Stand: 29.11.2026, noch keine Produktiv- oder Gerätefreigabe. Dieser
Vertrag ergänzt RED-ECOSYSTEM-INTEGRATION.md und RED-BIT-SERVER-PERMISSIONS.md;
er ersetzt keine serverseitigen Rechteprüfungen.

## Feste Ausgangsbasis und Nachweise

- Redion main: `67876aa2916bf7d6d2c34c884184060ac9c1ba7e`.
- Draft PR #266: `7d15d8d246465d9e9977a571706e09c97387d88b`, gestapelt
  auf #265/#264; eigener Zweig agent/05-ecosystem, kein Merge.
- GitHub Actions für diesen Basis-SHA: MCP Connector Contract, Home Server
  und Cloud MCP Runtime erfolgreich; Prüfläufe und RED Bit server permission
  pilot fehlgeschlagen. Nicht als grüne Gesamtbasis behandeln.
- Graphify-Bericht stammt von faa0e0ec und ist nicht aktuell; gemeinsame
  Graph-/Manifestaktualisierung bleibt dem Koordinator vorbehalten.
- RED-Bit main: `b571aab97c77dbb502ae81caf90550f6ebb43a55`.
  Der lokale Tool-Vertrag und die Swift-Statusprojektion wurden an diesen
  konkreten Pfaden auf main nicht gefunden (404).
- RED-Bit Draft PR #62:
  `2f754e43a343d98fed168389a86523ae5a1c0bc5`, Basis #61
  `c1a787a9aa98ce4a8dad69aa3bf536d37adc08df`.
  Gelesen: docs/red-bit-tool-contract.json, docs/RED-MCP-MACOS.md,
  scripts/redbit-mcp/server.py und AppleApp/Sources/PlaybackSession/
  RedBitAutomationStatus.swift. Die PR-Beschreibung ist älter als der
  Quellstand: zwei Standard-Lesewerkzeuge, zehn zusätzliche lokale Werkzeuge
  nur mit getrennten Startflags und App-Freigabe. Kein Remote-Listener.
  Keine Änderung im RED-Bit-Repository.
- SDK-Basis 0.15.0; kein Versions-/Manifestwechsel durch diesen Teilauftrag.

## Schnittstellen und Grenzen

| Ebene | Vertrag | Kein Nachweis für |
| --- | --- | --- |
| Lokaler macOS-MCP | stdio, expliziter Apple-Kurzbefehl; Status/Queue standardmässig; keine Server-Tokens | iPhone-Hintergrunddienst, ChatGPT-Cloud, Remote-Freigabe |
| Privater Home-MCP | Geräte- und OAuth-Delegation; Status, play/pause/next/previous; list_devices und get_job_result | Online-Präsenz, tatsächliche Wiedergabe |
| Native App | separate lokale Zustimmung; Claim, bei Transport Authorize, Complete | automatischer Adapter oder dauerhaftes Exactly-once |
| SDK | reine v1-Validatoren für Status, Auftragsannahme und Ergebnis | Authentifizierung, Netzwerkzugriff, Ausführung |

Die gleichnamigen lokalen und entfernten Werkzeuge haben verschiedene
Eingaben. Lokal verwendet redbit_read_status ein leeres Objekt; am privaten
Home-MCP benötigen Aufträge sessionId, requestId und confirm:true.
Das Ergebnis wird mit sessionId und jobId über dieselbe OAuth-Verbindung
abgerufen; die Auftragsannahme liefert jobId, nicht requestId.
Queue, Seek, Lautstärke und Audioeinstellungen sind nicht Teil des
entfernten Piloten. Keine implizite Übernahme der lokalen Tool-Liste.

Die neuen SDK-Funktionen parseRedBitStatus, parseRedBitQueuedJob und
parseRedBitJobResult prüfen ausschliesslich bereits dekodierte JSON-Werte
aus diesem Vertrag. Fremde Felder werden abgelehnt; keine Titel, Pfade,
Künstler oder Tokens im Status. Zeitangaben sind endliche Zahlen im
Serverbereich 0 bis 86400000 Sekunden. Der erwartete Gerätebezug wird
bei Auftragsannahme explizit verglichen. Der Client hält ursprünglichen
Job/Modus und Ablaufzeit fest und prüft den Ablauf vor weiterer Interaktion.
Der Parser selbst ist kein Fristwächter und startet keine Aktion.
playbackVerified bleibt immer false, auch bei outcome:executed.
Bei unbekanntem Ausgang nicht automatisch wiederholen; zuerst Gerätezustand
prüfen und eine neue bewusste Nutzerentscheidung einholen.

## Installations- und Abnahmereihenfolge

1. Nur synthetische Testprofile verwenden, bestehende Installationen
   erhalten. Vor einem echten Update auf jedem Gerät vollständige
   externe .redion-Sicherung inklusive Anhängen erstellen und auf einer
   separaten Testkopie wiederherstellen (#164). JSON allein ist nicht
   ausreichend. Kein ungeprüftes Ersetzen eines Geräteprofils.
2. Finale gemeinsame Basis und CI prüfen. SDK mit Node 24 aus dem
   freigegebenen Commit bauen und lokal paketieren:
   npm ci; npm --prefix red-sdk run build; npm --prefix red-sdk pack.
   Commit, Paketversion und Artefakt-Hash festhalten. Native Apps müssen
   separat gepinnte Pakete, sichere Speicherung und HTTPS prüfen.
3. RED ID und RED Connect: App-/Origin-getrennte Anmeldungen, PKCE,
   explizite Freigabe und Widerruf, kein Token in URLs/Logs/localStorage.
   RED Clipboard benötigt explizite Richtung und Schlüsselbestätigung;
   native atomare Speicherung und ACK-Roundtrip sind noch offen.
4. RED Vault und RED Backup: Schlüssel getrennt von Sicherung halten;
   verschlüsseltes externes Backup, separaten Restore, verlorenen Schlüssel,
   falsches Passwort, Neustart, Netz-/SSD-Ausfall und Integrität prüfen.
   Keine Aussage über reale Restore-Fähigkeit ohne diesen Test.
5. RED Update: Signatur, identische App-ID, Datenbestand und Rollback
   auf Testgerät verifizieren; keine erzwungene Neuinstallation.
6. Auf einem Mac mit passender RED-Bit-Installation und eigenem
   vertrauenswürdigem Kurzbefehl erst den lokalen Lesepfad testen:
   python3 scripts/redbit-mcp/smoke.py --shortcut "RED Bit Local"
   Danach Freigabe widerrufen und --expect-unavailable prüfen.
   Dies ist ein echter Geräteprüfschritt, nicht hier ausgeführt.
7. Erst nach grüner gemeinsamer CI und separater Freigabe den privaten
   HTTPS-Home-Server mit den ausdrücklich benötigten Pilotflags verwenden.
   Besitzer koppelt Testgerät und KI-Verbindung, delegiert Status;
   der Client liest Werkzeugliste und erstellt einen bestätigten Auftrag.
   Am Testgerät bewusst zustimmen, Ergebnis derselben Verbindung abrufen.
   Danach getrennt Transport aktivieren, einen konkreten Befehl lokal
   bestätigen, Gerätezustand prüfen, Delegationen widerrufen und negative
   Zugriffe testen. Keine automatische Wiederholung oder Veröffentlichung.

## Offene Schnittstellen für den Koordinator

- Chat 1: server/home-server.ts und server/home/red-bit-transport-jobs.ts:
  Auth-/Ablauf-/Widerrufssemantik und reale native Quittung bestätigen.
- Chat 2: server/home/red-bit-mcp-tools.ts: v1-Antwortfelder und
  playbackVerified:false erhalten; bei Vertragsänderung SDK synchronisieren.
  server/mcp/cloud-router.ts: öffentliche Schnittstelle getrennt halten.
- Chat 3: src/bereiche/einstellungen/ansicht/seite.ts: Auftragsannahme und
  Wiedergabeerfolg getrennt anzeigen, kein Retry bei unbekanntem Ausgang.
- Chat 4: .github/workflows/home-server.yml: isolierten SDK-Test
  node --test red-sdk/red-bit-contract.test.mts auf Node 24 aufnehmen,
  falls der vorhandene Lauf ihn nicht erfasst. Bestehende gemeinsame
  Berechtigungsprüfungen unverändert durch Agent 05.
- #259: native Sync-/Keys-/Connect-/Clipboard-/Backup-Adapter,
  sichere native Stores, echte Geräteabnahme und Recovery offen.
- #164: iPhone/Windows E2E-Sync und vollständiger verschlüsselter Restore
  auf echten Geräten offen; kein iCloud-Entitlement eingerichtet.
- #134/#260: Workspace/Studio-UI und reale Windows-Abnahme ausserhalb
  dieses SDK-Arbeitspakets; nicht als erledigt markieren.

## Prüfstand dieser Änderung

Isoliert lokal, Node 22.16.0 mit experimentellem Type-Stripping und
TypeScript 5.8.3, kein vollständiger Checkout (Git-DNS fehlgeschlagen):

    tsc --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target ES2022 --module NodeNext --lib ES2022,DOM --declaration --outDir /tmp/redion05-build red-sdk/red-bit-contract.mts
    node --experimental-strip-types --test red-sdk/red-bit-contract.test.mts

TypeScript/Declaration-Prüfung erfolgreich; 5 Tests bestanden, 0 fehlgeschlagen.
Lokale und GitHub-Blob-SHAs der geprüften Modul-/Testdateien identisch:
5929c18e15db708f28a18bdcb8c1f1d6848ec7b8 und
6843ede3b6f82b691dd31523df088524cb6020e4.
Vollständiger SDK-Pack/Build, gemeinsame CI am neuen Commit, echte Apple-,
Windows-, Android- und ChatGPT-Abnahme: NICHT GETESTET in dieser Umgebung.
Die geplante native Adapterintegration benötigt eigene PRs und Freigaben.
