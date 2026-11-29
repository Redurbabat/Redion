# Redion-MCP auf dem Windows-Mini-PC abnehmen

Ziel: einen **künstlichen Schaltplan** öffnen, lesen, sichtbar prüfen, eine
einzelne Änderung bewusst freigeben und auf derselben Testseite zurücknehmen.
Quellbasis: `67876aa2916bf7d6d2c34c884184060ac9c1ba7e` (main). Die Schritte
unten sind eine Abnahme für das spätere Gerät, kein Nachweis eines laufenden
Windows-Adapters oder ChatGPT-Tunnels.

## 1. Lokal beginnen

- Einen separaten Windows-Testbenutzer verwenden. Vor dem Verbinden prüfen,
  dass Redion dort leer ist. Kein persönliches Profil öffnen, keine Cloud synchronisieren.
- Windows-Paket und mitgelieferten Adapter aus demselben Commit verwenden.
  Im Testprofil manuell eine Seite **MCP-Abnahme – Testdaten** mit einem
  Planblock, zwei Symbolen und einer Leitung anlegen. Die Nummern und
  Positionen sind Konstruktionsdaten für den Softwaretest, kein Stromlaufplan
  für eine echte Anlage.
- `Diagnose.ps1` im Paket ausführen: Node und App/Bridge müssen erkannt
  werden. Ein vorhandener Client allein ist noch kein Handshake.
- In Redion nur **App** und **Schaltpläne** freigeben, **Schreibzugriff aus**.
  Den Adapter mit `Start-MCP.ps1` (Standard: stdio) aus einem lokalen MCP-Client starten. `redion_get_status` und
  `redion_get_capabilities` prüfen; die vorbereitete Block-ID beim Test
  übergeben. Keine öffentlichen Ports, Cloud-Zugangsdaten oder privaten Pläne nötig.

## 2. Pass/Fail für genau diesen Plan

| Schritt | Erwartetes Ergebnis |
| --- | --- |
| `redion_open_schematic` / `redion_read_schematic` | Richtiger Plan sichtbar. Zwei identische Bauteil-IDs und eine Leitung bei wiederholtem Lesen. |
| `redion_capture_view` ohne Bildfreigabe | `SCOPE_DENIED`; kein Bild. |
| `redion_move_schematic_component` ohne Schreibfreigabe | `WRITE_DISABLED`; Bauteil und Leitung unverändert. |
| Separat **Bilder aus Redion übertragen** aktivieren, erneut verbinden | Nur den synthetischen Plan aufnehmen (`target: schematic`, passende Dokument- und Block-ID). Vorschau und Freigabedialog prüfen; bei Ablehnung darf kein Bild übertragen werden. |
| Vor dem Schreiben | Bauteil-ID, alte/neue Position und vorhandene Klemmenverbindung als Text notieren. Redur bestätigt die konkrete Änderung. Schreibzugriff erst dann kurz im Testprofil einschalten und erneut verbinden. |
| Genau einmal verschieben | Neue Position sichtbar; Leitung bleibt an denselben Klemmen. Gelesenen Plan und Oberfläche vergleichen. Bei unklarem Ergebnis zuerst nachsehen, nie blind erneut schreiben. |
| Rückgängig und abschalten | In derselben offenen Testseite unverzüglich über **Rückgängig machen** im Seitenmenü rückgängig machen; keine andere Seite oder Aktion dazwischen. Position und Verbindungen nochmals vergleichen. Schreiben ausschalten und Testzugriff trennen bzw. widerrufen. |

**Rechte nicht verwechseln:** Die Chat-Bestätigung ist eine Freigabe durch
den Menschen, keine technisch erzwungene Adapter-Einzelbestätigung für
`redion_move_schematic_component`. Das Werkzeug hat die normale
Schreibberechtigung. `redion_request_confirmation` ist für als kritisch
markierte Aktionen; die Bildfreigabe hat einen separaten Schalter. Das
allgemeine MCP-`redion_undo` verlangt Dokumentrechte und hat keine
Schaltplan-ID. Für diese Abnahme daher den lokalen Verlauf auf genau
derselben Testseite nutzen, nicht zusätzliche Dokumentrechte freigeben.

## 3. Windows-Lauf und optionaler ChatGPT-Test getrennt protokollieren

Der vorhandene [Windows-CI-Lauf](https://github.com/Redurbabat/Redion/blob/main/.github/workflows/windows-app.yml)
führt nach Build und Installation der gesperrten Abhängigkeiten u. a.
`npm run test:mcp` und `npm run test:windows-mcp` aus. Der Electron-Test
benutzt ein eigenes synthetisches Profil und prüft auch die Bildübertragung
über einen MCP-SDK-Client. Das beweist noch nicht die Darstellung in ChatGPT.

Erst nach erfolgreicher lokaler Abnahme den privaten Secure-MCP-Tunnel
gemäss [Installationsanleitung](https://github.com/Redurbabat/Redion/blob/main/doku/RED-ION-MCP-INSTALLATION.md) für den
gewünschten Workspace erwägen. Kein öffentlich geöffneter Port. Die erste
ChatGPT-Abnahme ist **nur lesend**: aktuelle Werkzeugliste, Status, den
synthetischen Plan öffnen und nach separater Freigabe ansehen. Als
erfolgreich markieren erst, wenn genau dieser Live-Aufruf funktioniert und
ein echtes Bild sichtbar ist. Der cloudbasierte OAuth-Connector und seine
Werkzeuge sind ein anderer Weg; sein Toolvertrag ersetzt den lokalen Test
nicht. Wenn der Mini-PC/Tunnel aus ist, ist der lokale Weg nicht verfügbar.

Protokoll je Stufe: Commit, Paketversion, Client, Zeitpunkt, Ergebniscode,
Bild ja/nein, Undo geprüft ja/nein. Keine Tokens oder Planinhalte ins Protokoll.
