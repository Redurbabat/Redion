# Bilder der neuen Funktionen (Windows-Release)

Jede grössere Version soll zeigen, was neu ist: beschriftete Bilder der
geänderten Ansichten. Das Skript dafür ist `werkstatt-bilder.mts` im
Wurzelordner. Es fotografiert die Elektro-Werkstatt mit echten Klicks und
Tasten, legt nummerierte Markierungen über die Seite und schreibt eine
Liste dazu.

## Erzeugen

```txt
npm run bauen:ts && node bauen.mts          zuerst die Einzeldatei bauen
REDION_CHROMIUM=/usr/bin/google-chrome node werkstatt-bilder.mts
REDION_CHROMIUM=/usr/bin/google-chrome node werkstatt-bilder.mts --handy
```

- Ohne Argument: 1366 × 768 px, dunkles Schema. Ausgabe in
  `bilder/werkstatt/`.
- `--handy`: 390 × 844 px, Berührung statt Maus. Ausgabe in
  `bilder/werkstatt/handy/`.
- Einzelne Funktionen: Nummern als Argument, zum Beispiel
  `node werkstatt-bilder.mts 4 5`. Die `index.md` wird dann nur mit diesen
  Bildern neu geschrieben.
- Ohne `REDION_CHROMIUM` nimmt Playwright seinen eigenen Chromium. Den
  braucht man einmal mit `npx playwright install chromium`.

Jede Funktion läuft in einem frischen Fenster und einer frischen Kopie der
Einzeldatei. Eine Funktion, die sich nicht erreichen lässt, wird übersprungen
und in `index.md` unter „Nicht erzeugt" mit dem Grund genannt. Der Lauf bricht
dafür nicht ab.

## Was entsteht

```txt
bilder/werkstatt/NN-name.png       ein Bild je Funktion, nummeriert
bilder/werkstatt/index.md          Liste: Nummer, Titel, ein Satz, Dateiname
```

Die Zahlen auf dem Bild stehen an dem Element, das sie nennt, und in der
Liste mit derselben Nummer. Die Markierung liegt ausserhalb des Elements
(links neben der Ecke, Textmarke darüber oder darunter), damit sie den
Inhalt nicht überdeckt.

## Wohin damit in den Release-Notizen

1. Die PNG-Dateien als **Anhänge des Release** hochladen (GitHub-Release,
   Anhang je Datei).
2. Den Inhalt von `index.md` als **Text** in die Release-Notizen
   übernehmen. Die Bilder sind dann per Anhang erreichbar, die Liste steht
   im Text.
3. Keine Bilder in das Repository committen. Sie gehören nie ins Repo.

## Warum die Bilder nie ins Repository gehören

- `bilder/` steht in `.gitignore`. Bildschirmfotos sind Arbeitsmaterial,
  keine Quelle (CLAUDE.md §55.4).
- Ein Ordner, der mit jedem Durchgang wächst, ist nach einem Monat grösser
  als die App. Ein Bild von gestern beantwortet keine Frage von heute.
- Das Skript selbst gehört ins Repository; es ist das Werkzeug, die Bilder
  das Ergebnis.

## Was dieses Skript nicht prüft

- Es zeigt den Stand der Oberfläche auf Chromium unter Linux, nicht auf
  Windows. Schrift, Glas-Effekte und Fensterränder können auf einem echten
  Windows-Gerät anders aussehen. Vor einem Release sieht man die Bilder
  deshalb auch auf dem Gerät an.
- Die Markierungen sind Hilfe für das Auge. Sie sagen nichts über Richtigkeit;
  die Prüfläufe (`pruefungen/elektro-*.browser.test.mts`) prüfen das.
