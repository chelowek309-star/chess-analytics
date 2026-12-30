// Expands the compressed real-game archive with tournament games from PGN Mentor event files.
// Deterministic: validates every game with chess.js, de-duplicates against the current catalog,
// preserves/generates ECO codes, and rewrites src/data/compressedGames.ts in the existing format.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { Chess } from 'chess.js';
import { gunzipSync, gzipSync } from 'fflate';

const root = process.cwd();
const SOURCE_BASE = 'https://www.pgnmentor.com/';
const CACHE_DIR = process.env.PGN_CACHE_DIR || '/tmp/pgnmentor-cache';
const target = Number(process.argv.find((a) => a.startsWith('--target='))?.slice(9) || 4000);
const fromYear = Number(process.argv.find((a) => a.startsWith('--from-year='))?.slice(12) || 0);
const toYear = Number(process.argv.find((a) => a.startsWith('--to-year='))?.slice(10) || 0);
const minAccepted = Number(process.argv.find((a) => a.startsWith('--min='))?.slice(6) || 3000);
fs.mkdirSync(CACHE_DIR, { recursive: true });

const cleanText = (value) => String(value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const normalizeKey = (value) => cleanText(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const surnameKey = (name) => {
  const parts = normalizeKey(name).split(/[^a-z0-9]+/).filter(Boolean);
  return parts[parts.length - 1] || normalizeKey(name);
};

const KNOWN_PLAYERS = {
  'carlsen|m': 'Magnus Carlsen',
  'nepomniachtchi|i': 'Ian Nepomniachtchi',
  'firouzja|a': 'Alireza Firouzja',
  'praggnanandhaa|r': 'R. Praggnanandhaa',
  'gukesh|d': 'D. Gukesh',
  'ding|l': 'Ding Liren',
  'mamedyarov|s': 'Shakhriyar Mamedyarov',
  'abdusattorov|n': 'Nodirbek Abdusattorov',
  'caruana|f': 'Fabiano Caruana',
  'nakamura|h': 'Hikaru Nakamura',
  'so|w': 'Wesley So',
  'giri|a': 'Anish Giri',
  'vidit|g': 'Vidit Gujrathi',
  'keymer|v': 'Vincent Keymer',
};

function displayNameRaw(raw) {
  const s = cleanText(raw).replace(/_/g, ' ');
  if (s.includes(',')) {
    const [lastRaw, ...restParts] = s.split(',');
    const last = cleanText(lastRaw);
    const rest = cleanText(restParts.join(','));
    if (!rest) return last;
    const tokens = rest.split(' ').filter(Boolean);
    const initialsOnly = tokens.every((t) => /^[A-Za-z]\.?$/.test(t) || (t.length <= 2 && /^[A-Z][a-z]?$/.test(t)));
    if (initialsOnly) {
      const known = KNOWN_PLAYERS[`${surnameKey(last)}|${rest.replace(/[^A-Za-z]/g, '')[0]?.toLowerCase()}`];
      if (known) return known;
      const initials = rest.replace(/\./g, '').split(/\s+/).filter(Boolean).map((t) => `${t[0].toUpperCase()}.`).join(' ');
      return `${initials} ${last}`.trim();
    }
    return `${rest} ${last}`.trim();
  }
  return s;
}

function displayName(raw) {
  return runtime.canonicalPlayerName(displayNameRaw(raw));
}

function isPlaceholderName(name) {
  const n = normalizeKey(name);
  return !n || n === '?' || /^(w|b)\d+$/.test(n) || n.includes('unknown') || n === 'anonymous';
}

function decodeText(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1250').decode(buffer);
  }
}

async function fetchText(url, cacheName) {
  const cachePath = path.join(CACHE_DIR, cacheName);
  if (fs.existsSync(cachePath)) return fs.readFileSync(cachePath, 'utf8');
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 chess-analytics catalog ingestion' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const text = decodeText(buffer);
  fs.writeFileSync(cachePath, text);
  return text;
}

function parsePgn(text) {
  const games = [];
  let headers = {};
  let movetext = [];
  const flush = () => {
    if (Object.keys(headers).length || movetext.join(' ').trim()) games.push({ headers, movetext: movetext.join('\n') });
    headers = {};
    movetext = [];
  };
  for (const line of text.split(/\r?\n/)) {
    const headerMatch = line.match(/^\[([A-Za-z0-9_]+)\s+"(.*)"\]\s*$/);
    if (headerMatch && movetext.join('').trim() === '') {
      headers[headerMatch[1]] = headerMatch[2];
    } else if (headerMatch && Object.keys(headers).length && movetext.join('').trim() !== '') {
      flush();
      headers = { [headerMatch[1]]: headerMatch[2] };
    } else {
      movetext.push(line);
    }
  }
  flush();
  return games;
}

const FIGURINE = { '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': 'P', '♚': 'k', '♛': 'q', '♜': 'r', '♝': 'b', '♞': 'n', '♟': 'p' };
function extractMoves(movetext) {
  let s = movetext.replace(/\{[^}]*\}/g, ' ');
  let previous;
  do {
    previous = s;
    s = s.replace(/\([^()]*\)/g, ' ');
  } while (s !== previous);
  s = s.replace(/;[^\n]*/g, ' ').replace(/\$\d+/g, ' ');
  for (const [glyph, letter] of Object.entries(FIGURINE)) s = s.replaceAll(glyph, letter);
  return s.split(/\s+/).filter(Boolean)
    .filter((t) => !['1-0', '0-1', '1/2-1/2', '*', '½-½'].includes(t))
    .map((t) => t.replace(/^\d+\.+/g, '').replace(/^\d+\.\.\./g, '').replace(/[,;]+$/g, ''))
    .filter(Boolean);
}

function canonicalMoves(moves) {
  const chess = new Chess();
  const out = [];
  for (const san of moves) {
    try { out.push(chess.move(san).san); } catch { return null; }
  }
  return out;
}

// Load runtime helpers and the existing archive.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-ingest-'));
const entry = path.join(tmp, 'entry.ts');
fs.writeFileSync(entry, [
  `export { ALL_GAMES } from '${path.resolve('src/data/games.ts')}';`,
  `export { detectOpening } from '${path.resolve('src/utils/chessEngine.ts')}';`,
  `export { canonicalPlayerName } from '${path.resolve('src/data/playerNames.ts')}';`,
].join('\n'));
const bundle = path.join(tmp, 'bundle.mjs');
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: bundle, logLevel: 'silent' });
const runtime = await import(`file://${bundle}?t=${Date.now()}`);

function decodeExisting() {
  const text = fs.readFileSync(path.join(root, 'src/data/compressedGames.ts'), 'utf8');
  const b64 = text.match(/DB_BASE64 = "([^"]+)"/)?.[1];
  if (!b64) throw new Error('Existing DB_BASE64 not found');
  const json = new TextDecoder().decode(gunzipSync(Uint8Array.from(Buffer.from(b64, 'base64'))));
  return json.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}
const existingRecords = decodeExisting();

const exactKeys = new Set();
const openingKeys = new Set();
function indexGame(white, black, year, moves) {
  const canonical = canonicalMoves(moves);
  if (!canonical) return;
  exactKeys.add(canonical.join(' '));
  openingKeys.add(`${surnameKey(white)}|${surnameKey(black)}|${year}|${canonical.slice(0, 16).join(' ')}`);
}
for (const game of runtime.ALL_GAMES) indexGame(game.white, game.black, game.year, game.moves);
for (const rec of existingRecords) indexGame(rec.w, rec.b, rec.y, rec.m.split(' ').filter(Boolean));

let maxId = 0;
for (const rec of existingRecords) {
  const n = Number(String(rec.id).match(/(\d+)$/)?.[1] || 0);
  if (n > maxId) maxId = n;
}

// Discover and prioritize PGN Mentor event files.
const filesHtml = await fetchText(`${SOURCE_BASE}files.html`, 'files.html');
const eventLinks = [...new Set([...filesHtml.matchAll(/href="(events\/[^"]+\.pgn)"/g)].map((m) => m[1]))];
const yearOf = (link) => Number(link.match(/(19\d\d|20\d\d)/)?.[1] || 0);
const wcPattern = /WorldChamp|FideChamp|PCAChamp|Candidates|Interzonal/i;
const majorPattern = /Wijk|Dortmund|Linares|Biel|London|Moscow|Nanjing|Sofia|Baden|Stavanger|Chennai|Bilbao|Hastings|Nazareth|GrandChess|Sinquefield|Olympiad|RussianChampionship|USSRChampionship|Bundesliga/i;
const eligibleLinks = eventLinks.filter((l) => {
  const y = yearOf(l);
  if (fromYear && y < fromYear) return false;
  if (toYear && (y === 0 || y > toYear)) return false;
  return true;
});
const worldAndCandidates = eligibleLinks.filter((l) => wcPattern.test(l)).sort((a, b) => (fromYear && !toYear ? yearOf(b) - yearOf(a) : yearOf(a) - yearOf(b)) || a.localeCompare(b));
const majors = eligibleLinks.filter((l) => !wcPattern.test(l) && majorPattern.test(l)).sort((a, b) => yearOf(b) - yearOf(a) || a.localeCompare(b));
const rest = eligibleLinks.filter((l) => !wcPattern.test(l) && !majorPattern.test(l) && yearOf(l) >= 1950)
  .sort((a, b) => yearOf(b) - yearOf(a) || a.localeCompare(b));
const orderedLinks = [...new Set([...worldAndCandidates, ...majors, ...rest])];

const stats = {
  files: 0, parsed: 0, accepted: 0, invalid: 0, short: 0, placeholder: 0,
  badResult: 0, badYear: 0, duplicateExact: 0, duplicateOpening: 0, downloadErrors: 0,
};
const newRecords = [];
const validEco = (eco) => /^[A-E]\d{2}$/.test(String(eco || '').toUpperCase());

for (const link of orderedLinks) {
  if (stats.accepted >= target) break;
  const fileName = path.basename(link);
  let text;
  try {
    text = await fetchText(`${SOURCE_BASE}${link}`, fileName);
    stats.files++;
  } catch (err) {
    stats.downloadErrors++;
    console.error(`download failed ${link}: ${err.message}`);
    continue;
  }
  for (const game of parsePgn(text)) {
    if (stats.accepted >= target) break;
    stats.parsed++;
    const white = displayName(game.headers.White);
    const black = displayName(game.headers.Black);
    const result = cleanText(game.headers.Result);
    if (isPlaceholderName(white) || isPlaceholderName(black)) { stats.placeholder++; continue; }
    if (!['1-0', '0-1', '1/2-1/2'].includes(result)) { stats.badResult++; continue; }
    const year = Number(String(game.headers.Date || '').match(/(\d{4})/)?.[1] || 0);
    if (!year || year < 1800 || year > 2026) { stats.badYear++; continue; }
    const rawMoves = extractMoves(game.movetext);
    if (rawMoves.length < 24 || rawMoves.length > 400) { stats.short++; continue; }
    const moves = canonicalMoves(rawMoves);
    if (!moves) { stats.invalid++; continue; }
    const exact = moves.join(' ');
    if (exactKeys.has(exact)) { stats.duplicateExact++; continue; }
    const openingKey = `${surnameKey(white)}|${surnameKey(black)}|${year}|${moves.slice(0, 16).join(' ')}`;
    if (openingKeys.has(openingKey)) { stats.duplicateOpening++; continue; }
    exactKeys.add(exact);
    openingKeys.add(openingKey);

    const detected = runtime.detectOpening(moves);
    const eco = validEco(game.headers.ECO) ? String(game.headers.ECO).toUpperCase() : detected.eco;
    const tournament = cleanText(game.headers.Event) || fileName.replace(/\.pgn$/i, '');
    maxId++;
    newRecords.push({
      id: `db-${maxId}`,
      w: white, b: black, r: result, y: year, t: tournament,
      o: detected.name, e: eco, m: moves.join(' '), c: {},
    });
    stats.accepted++;
  }
}

if (stats.accepted < minAccepted) {
  throw new Error(`Only ${stats.accepted} games accepted (< ${minAccepted}); archive not rewritten. Stats: ${JSON.stringify(stats)}`);
}

const records = [...existingRecords, ...newRecords];
const lines = records.map((rec) => JSON.stringify(rec));
const index = records.map((rec) => [rec.id, rec.w, rec.b, rec.r, rec.y, rec.t, rec.o, rec.e, rec.m.split(' ').filter(Boolean).length]);
const raw = lines.join('\n');
const gz = gzipSync(Buffer.from(raw, 'utf8'), { level: 9 });
const b64 = Buffer.from(gz).toString('base64');
const out = `// Compressed archive of ${records.length} authentic games (${existingRecords.length} from mcostalba/chess_db plus ${newRecords.length} added in v2.5.0 from PGN Mentor tournament files; see NOTICE).\n` +
  "import type { GameResult } from '@/types';\n" +
  '// Decoded lazily on demand with fflate (fully offline; see NOTICE).\n' +
  `export const DB_BASE64 = ${JSON.stringify(b64)};\n` +
  `export const DB_INDEX: [string, string, string, GameResult, number, string, string, string, number][] = ${JSON.stringify(index)};\n`;
fs.writeFileSync(path.join(root, 'src/data/compressedGames.ts'), out);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(JSON.stringify({
  existing: existingRecords.length,
  added: newRecords.length,
  totalCompressed: records.length,
  rawKB: Math.round(raw.length / 1024),
  gzipKB: Math.round(gz.length / 1024),
  base64KB: Math.round(b64.length / 1024),
  indexKB: Math.round(JSON.stringify(index).length / 1024),
  ...stats,
}, null, 2));
