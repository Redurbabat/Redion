import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { powershellBlock } from './powershell-block.mts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = 'a'.repeat(64);
const gut = {
  repo: 'Redurbabat/redion',
  tag: 'elektro-planuebernahme-windows',
  datei: 'RED-ION-Planuebernahme-Setup-Windows-x64.exe',
  sha256: sha,
};

test('erzeugt den richtigen PowerShell-Block mit Download, Prüfsumme und Setup', () => {
  const block = powershellBlock(gut);
  const zeilen = block.split('\n');
  assert.ok(zeilen.includes("$ErrorActionPreference = 'Stop'"), 'Fehler stoppen');
  assert.ok(
    zeilen.includes(
      "Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/Redurbabat/redion/releases/download/elektro-planuebernahme-windows/RED-ION-Planuebernahme-Setup-Windows-x64.exe' -OutFile $ziel",
    ),
    'Download direkt von GitHub',
  );
  assert.ok(zeilen.includes("$ziel = Join-Path $env:TEMP 'RED-ION-Planuebernahme-Setup-Windows-x64.exe'"), 'Ziel im TEMP-Ordner');
  assert.ok(zeilen.includes(`$erwartet = '${sha}'`), 'erwartete Prüfsumme');
  assert.ok(zeilen.some(z => z.includes('Get-FileHash -Algorithm SHA256')), 'Get-FileHash mit SHA256');
  assert.ok(zeilen.some(z => z.includes('-ine $erwartet')), 'Vergleich ohne Groß-/Kleinschreibung');
  assert.ok(zeilen.some(z => z.includes('Remove-Item -LiteralPath $ziel')), 'Datei bei Abweichung löschen');
  assert.ok(
    zeilen.includes('    throw \'Die Prüfsumme stimmt nicht. Das Setup wurde nicht gestartet.\''),
    'deutsche Abbruchmeldung',
  );
  assert.ok(zeilen.some(z => z.includes('Start-Process -FilePath $ziel -Wait')), 'Setup starten und warten');
  assert.ok(zeilen.includes("Write-Host 'Redion ist aktualisiert.'"), 'Abschlussmeldung');
});

test('jede Zeile des Blocks ist vorhanden und in der richtigen Reihenfolge', () => {
  const block = powershellBlock(gut);
  const reihe = [
    "$ErrorActionPreference = 'Stop'",
    'Invoke-WebRequest',
    'Get-FileHash',
    'throw',
    'Start-Process',
    'Redion ist aktualisiert.',
  ];
  let stand = 0;
  for (const teil of reihe) {
    const position = block.indexOf(teil, stand);
    assert.ok(position >= 0, `fehlt oder falsche Reihenfolge: ${teil}`);
    stand = position;
  }
});

test('Groß- und Kleinschreibung der Prüfsumme werden übernommen, der Vergleich ist unabhängig davon', () => {
  const gross = powershellBlock({ ...gut, sha256: 'AB'.repeat(32) });
  assert.ok(gross.includes(`$erwartet = '${'ab'.repeat(32)}'`), 'normalisiert auf Kleinbuchstaben');
  assert.ok(gross.includes('-ine $erwartet'));
});

test('Injektionsversuche in repo, tag und datei werden abgelehnt', () => {
  const boese = [
    'Redurbabat/redion;calc',
    'Redurbabat/redion & calc',
    'Redurbabat/redion|x',
    'Redurbabat/$(whoami)',
    'Redurbabat/`x`',
    'Redurbabat/"x"',
    "Redurbabat/'x'",
    'Redurbabat/redion evil',
    'Redurbabat',
    'a/b/c',
    '../redion',
    'Redurbabat/..',
    '',
  ];
  for (const repo of boese) {
    assert.throws(() => powershellBlock({ ...gut, repo }), Error, `repo abgelehnt: ${repo}`);
  }
  const boeseTeile = [
    'v1;Remove-Item',
    'v1 & x',
    'v1|x',
    'v$x',
    'v`x',
    'v"x',
    "v'x",
    'v 1',
    '',
    '..',
    '.',
  ];
  for (const tag of boeseTeile) {
    assert.throws(() => powershellBlock({ ...gut, tag }), Error, `tag abgelehnt: ${tag}`);
    assert.throws(() => powershellBlock({ ...gut, datei: tag }), Error, `datei abgelehnt: ${tag}`);
  }
});

test('sha256 muss genau 64 Hex-Zeichen sein', () => {
  const falsch = ['', 'a'.repeat(63), 'a'.repeat(65), 'g'.repeat(64), `${'a'.repeat(63)}'`, `${'a'.repeat(63)};`, 'a'.repeat(63) + ' '];
  for (const sha256 of falsch) {
    assert.throws(() => powershellBlock({ ...gut, sha256 }), Error, `sha256 abgelehnt: ${sha256}`);
  }
});

test('der erzeugte Block enthält außer den geprüften Werten kein Zeichen, das PowerShell interpretiert', () => {
  const block = powershellBlock(gut);
  assert.ok(block.length > 0, 'ein leerer Block prüft nichts');
  const ohneWerte = block
    .replaceAll(gut.repo, '')
    .replaceAll(gut.tag, '')
    .replaceAll(gut.datei, '')
    .replaceAll(sha, '');
  // Nur $ErrorActionPreference, $url-Variablen und die festen Namen dürfen ein $ tragen.
  const variablen = ohneWerte.match(/\$[A-Za-z_][A-Za-z0-9_:]*/g) ?? [];
  for (const v of new Set(variablen)) {
    assert.ok(['$ErrorActionPreference', '$ziel', '$erwartet', '$ist', '$setup', '$env:TEMP'].includes(v), `unerwartete Variable ${v}`);
  }
});

test('CLI gibt den Block als powershell-Codeblock aus', () => {
  const ausgabe = execFileSync(
    process.execPath,
    [
      path.join(root, 'windows/powershell-block.mts'),
      '--repo', gut.repo,
      '--tag', gut.tag,
      '--datei', gut.datei,
      '--sha256', sha,
    ],
    { encoding: 'utf8' },
  );
  assert.ok(ausgabe.startsWith('```powershell\n'), 'Codeblock beginnt');
  assert.ok(ausgabe.trimEnd().endsWith('```'), 'Codeblock endet');
  assert.ok(ausgabe.includes(powershellBlock(gut).trimEnd()), 'Inhalt entspricht der Funktion');
});

test('CLI verweigert ungültige Eingaben mit Fehlercode', () => {
  assert.throws(() => execFileSync(
    process.execPath,
    [path.join(root, 'windows/powershell-block.mts'), '--repo', 'a/b;x', '--tag', 'v1', '--datei', 'x.exe', '--sha256', sha],
    { encoding: 'utf8', stdio: 'pipe' },
  ));
});
