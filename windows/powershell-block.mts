/*
 * Erzeugt den kopierbaren PowerShell-Block für die Update-Anleitung und die
 * Release-Notizen. Die Eingaben werden strikt geprüft, bevor sie in den Text
 * gelangen: jede Eingabe ist eine feste Zeichenliste ohne Anführungszeichen,
 * Dollarzeichen, Backticks und Trennzeichen. Dadurch kann kein Wert PowerShell
 * steuern.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface PowershellBlockEingabe {
  repo: string;
  tag: string;
  datei: string;
  sha256: string;
}

const MUSTER_REPO_TEIL = /^[A-Za-z0-9._-]+$/;
const MUSTER_TEIL = /^[A-Za-z0-9._-]+$/;
const MUSTER_SHA256 = /^[0-9a-fA-F]{64}$/;
const MAX_LAENGE = 200;

function pruefeTeil(wert: unknown, name: string): string {
  if (typeof wert !== 'string' || wert.length === 0 || wert.length > MAX_LAENGE
    || !MUSTER_TEIL.test(wert) || wert === '.' || wert === '..') {
    throw new Error(`${name} ist ungültig: nur Buchstaben, Ziffern, Punkt, Unterstrich und Bindestrich, ohne Leerzeichen.`);
  }
  return wert;
}

function pruefeRepo(wert: unknown): string {
  if (typeof wert !== 'string') throw new Error('repo ist ungültig: erwartet owner/name.');
  const teile = wert.split('/');
  if (teile.length !== 2 || !teile.every(t => MUSTER_REPO_TEIL.test(t) && t !== '.' && t !== '..')) {
    throw new Error('repo ist ungültig: erwartet owner/name, nur Buchstaben, Ziffern, Punkt, Unterstrich und Bindestrich.');
  }
  return wert;
}

function pruefeSha256(wert: unknown): string {
  if (typeof wert !== 'string' || !MUSTER_SHA256.test(wert)) {
    throw new Error('sha256 ist ungültig: erwartet genau 64 Hexadezimalzeichen.');
  }
  return wert;
}

/** Reine Funktion: prüft die Eingaben und gibt den PowerShell-Block als Text zurück. */
export function powershellBlock(eingabe: PowershellBlockEingabe): string {
  const repo = pruefeRepo(eingabe.repo);
  const tag = pruefeTeil(eingabe.tag, 'tag');
  const datei = pruefeTeil(eingabe.datei, 'datei');
  const sha256 = pruefeSha256(eingabe.sha256).toLowerCase();
  const url = `https://github.com/${repo}/releases/download/${tag}/${datei}`;
  return [
    "$ErrorActionPreference = 'Stop'",
    `$ziel = Join-Path $env:TEMP '${datei}'`,
    `$erwartet = '${sha256}'`,
    `Invoke-WebRequest -UseBasicParsing -Uri '${url}' -OutFile $ziel`,
    '$ist = (Get-FileHash -Algorithm SHA256 -LiteralPath $ziel).Hash',
    'if ($ist -ine $erwartet) {',
    '    Remove-Item -LiteralPath $ziel -Force -ErrorAction SilentlyContinue',
    "    throw 'Die Prüfsumme stimmt nicht. Das Setup wurde nicht gestartet.'",
    '}',
    '$setup = Start-Process -FilePath $ziel -Wait -PassThru',
    'if ($setup.ExitCode -ne 0) {',
    '    throw "Das Setup wurde mit Code $($setup.ExitCode) beendet."',
    '}',
    "Write-Host 'Redion ist aktualisiert.'",
    '',
  ].join('\n');
}

function liesArgumente(argv: string[]): PowershellBlockEingabe {
  const werte: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const schalter = argv[i] ?? '';
    const wert = argv[i + 1];
    if (!['--repo', '--tag', '--datei', '--sha256'].includes(schalter) || wert === undefined) {
      throw new Error(`Unbekannter oder unvollständiger Schalter: ${schalter}`);
    }
    werte[schalter.slice(2)] = wert;
  }
  return {
    repo: werte['repo'] ?? '',
    tag: werte['tag'] ?? '',
    datei: werte['datei'] ?? '',
    sha256: werte['sha256'] ?? '',
  };
}

// Kommandozeile: gibt den Block als powershell-Codeblock für Release-Notizen aus.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const block = powershellBlock(liesArgumente(process.argv.slice(2)));
    process.stdout.write('```powershell\n' + block + '```\n');
  } catch (fehler) {
    process.stderr.write(`${(fehler as Error).message}\n`);
    process.exit(1);
  }
}
