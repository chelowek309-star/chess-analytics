// Catalog audit: counts, duplicates, legality, ECO, localization coverage.
// Usage: node scripts/catalog-audit.mjs [--legality=full|skip]
import { build } from 'esbuild';
import { gunzipSync } from 'fflate';
import { Chess } from 'chess.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const skipLegality = process.argv.includes('--legality=skip');
const entry = path.join('src/data', '.catalog-audit-entry.ts');
fs.writeFileSync(entry, `
export { CURATED_SEEDS } from './curatedGames';
export { REAL_GAME_SEEDS } from './realGames';
export { HISTORICAL_GAME_SEEDS } from './historicalGames';
export { ARCHIVE_GAME_SEEDS } from './archiveGames';
export { CATALOG_ENTRIES } from './games';
export { DB_BASE64, DB_INDEX } from './compressedGames';
export { localizePlayer, localizeTournament, localizeOpening } from '@/i18n/localize';
export { canonicalPlayerName } from './playerNames';
`);
const bundle = path.join(os.tmpdir(), `catalog-audit-${process.pid}.mjs`);
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: bundle, alias: { '@': './src' }, logLevel: 'silent' });
fs.unlinkSync(entry);
const D = await import(`file://${bundle}?t=${Date.now()}`);

const bin = Buffer.from(D.DB_BASE64, 'base64');
const compressed = new TextDecoder().decode(gunzipSync(new Uint8Array(bin))).split('\n').filter(Boolean).map((l) => JSON.parse(l))
  .map((r) => ({ id: r.id, white: r.w, black: r.b, result: r.r, year: r.y, tournament: r.t, opening: r.o, eco: r.e, moves: r.m.split(' ').filter(Boolean), comments: r.c, source: 'compressed' }));
const seeds = [
  ...D.CURATED_SEEDS.map((g) => ({ ...g, source: 'curated' })),
  ...D.REAL_GAME_SEEDS.map((g) => ({ ...g, source: 'real' })),
  ...D.HISTORICAL_GAME_SEEDS.map((g) => ({ ...g, source: 'historical' })),
  ...D.ARCHIVE_GAME_SEEDS.map((g) => ({ ...g, source: 'archive' })),
];
const real = [...seeds, ...compressed];
// display view: seeds are canonicalized at runtime in games.ts
for (const g of seeds) { g.white = D.canonicalPlayerName(g.white); g.black = D.canonicalPlayerName(g.black); }
const generated = D.CATALOG_ENTRIES.filter((e) => !e.curated);
console.log('COUNTS seeds:', seeds.length, '| compressed:', compressed.length, '| generated:', generated.length, '| real total:', real.length, '| catalog total:', real.length + generated.length);

const idCount = new Map(); for (const g of real) idCount.set(g.id, (idCount.get(g.id) || 0) + 1);
console.log('DUP IDS:', [...idCount.values()].filter((n) => n > 1).length);

const normName = (s) => (s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const groupsOf = (keyFn) => { const m = new Map(); for (const g of real) { const k = keyFn(g); if (!m.has(k)) m.set(k, []); m.get(k).push(g); } return [...m.values()].filter((v) => v.length > 1); };
const dFull = groupsOf((g) => `${normName(g.white)}|${normName(g.black)}|${g.moves.join(' ')}`);
const dSoft = groupsOf((g) => `${normName(g.white)}|${normName(g.black)}|${g.year}|${g.moves.slice(0, 12).join(' ')}`);
console.log('DUP full-fingerprint groups:', dFull.length, 'games:', dFull.reduce((a, v) => a + v.length, 0), '| by pair:', dFull.reduce((m, g) => { const k = g.map((x) => x.source).sort().join('+'); m[k] = (m[k] || 0) + 1; return m; }, {}));
console.log('DUP soft-fingerprint groups:', dSoft.length, 'games:', dSoft.reduce((a, v) => a + v.length, 0));

// strict-prefix truncated pairs
const byKey = new Map();
for (const g of real) { const k = `${normName(g.white)}|${normName(g.black)}|${g.year}`; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(g); }
let prefixPairs = 0;
for (const grp of byKey.values()) if (grp.length > 1) {
  for (const a of grp) for (const b of grp) {
    if (a !== b && a.moves.length < b.moves.length && b.moves.slice(0, a.moves.length).join(' ') === a.moves.join(' ')) prefixPairs++;
  }
}
console.log('STRICT-PREFIX truncated pairs:', prefixPairs);

let illegal = 0, shortGames = 0;
const results = {}, decades = {}, players = {}, tournaments = {};
let ecoBadC = 0, selfGames = 0, rusNames = 0;
if (!skipLegality) {
  for (const g of real) {
    const chess = new Chess(); let ok = true;
    for (const mv of g.moves) { try { chess.move(mv); } catch { ok = false; break; } }
    if (!ok) illegal++;
  }
}
for (const g of real) {
  if (g.moves.length < 16) shortGames++;
  results[g.result] = (results[g.result] || 0) + 1;
  const dec = g.year > 0 ? `${Math.floor(g.year / 10) * 10}s` : 'unknown';
  decades[dec] = (decades[dec] || 0) + 1;
  players[g.white] = (players[g.white] || 0) + 1;
  players[g.black] = (players[g.black] || 0) + 1;
  tournaments[g.tournament] = (tournaments[g.tournament] || 0) + 1;
  if (g.source === 'compressed' && !/^[A-E]\d{2}$/.test(g.eco || '')) ecoBadC++;
  if (normName(g.white) === normName(g.black)) selfGames++;
  if (/\bRus\.?\s*$/.test(g.white) || /\bRus\.?\s*$/.test(g.black)) rusNames++;
}
console.log('ILLEGAL:', illegal, '| SHORT(<16):', shortGames, '| ECO bad compressed:', ecoBadC, '| SELF:', selfGames, '| " Rus" names:', rusNames);
console.log('RESULTS:', results);
console.log('DECADES:', Object.entries(decades).sort().map(([k, v]) => `${k}:${v}`).join(' '));
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
console.log('TOP PLAYERS:', top(players, 10).map(([k, v]) => `${k}:${v}`).join(' | '));
console.log('KASPAROV variants:', Object.entries(players).filter(([k]) => /kasparov/i.test(k)).map(([k, v]) => `${k}:${v}`).join(' | '));
console.log('DISTINCT players:', Object.keys(players).length, '| tournaments:', Object.keys(tournaments).length);
// localization coverage (RU passthrough)
for (const [field, fn] of [['white', D.localizePlayer], ['tournament', D.localizeTournament], ['opening', D.localizeOpening]]) {
  let unloc = 0; for (const g of real) if (g[field] && fn(g[field], 'ru') === g[field] && /[A-Za-z]/.test(g[field])) unloc++;
  console.log(`RU unlocalized ${field}:`, unloc, 'games');
}
const unc = compressed.filter((g) => g.opening === 'Uncommon Opening').length;
console.log("'Uncommon Opening' games:", unc);
