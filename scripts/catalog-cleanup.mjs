// Catalog Pass-2 cleanup: rebuilds src/data/compressedGames.ts deterministically.
// - drops compressed twins of seed games (identical move lists; seeds carry richer comments)
// - drops truncated games (<16 plies) and strict-prefix copies of longer games
// - drops explicitly corrupt records (db-20, db-21: fake year 1900 + ECO '?')
// - canonicalizes player names (src/data/playerNames.ts)
// - relabels 'Uncommon Opening' games via ECO-donor majority (+ family fallback)
// - clears numeric junk tournament fields
// Usage: node scripts/catalog-cleanup.mjs [--dry-run]
import { build } from 'esbuild';
import { gunzipSync, gzipSync } from 'fflate';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const dryRun = process.argv.includes('--dry-run');
const entry = path.join('src/data', '.cleanup-entry.ts');
fs.writeFileSync(entry, `
export { CURATED_SEEDS } from './curatedGames';
export { REAL_GAME_SEEDS } from './realGames';
export { HISTORICAL_GAME_SEEDS } from './historicalGames';
export { ARCHIVE_GAME_SEEDS } from './archiveGames';
export { DB_BASE64 } from './compressedGames';
export { canonicalPlayerName } from './playerNames';
`);
const bundle = path.join(os.tmpdir(), `catalog-cleanup-${process.pid}.mjs`);
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: bundle, alias: { '@': './src' }, logLevel: 'silent' });
fs.unlinkSync(entry);
const D = await import(`file://${bundle}?t=${Date.now()}`);

const records = new TextDecoder().decode(gunzipSync(new Uint8Array(Buffer.from(D.DB_BASE64, 'base64'))))
  .split('\n').filter(Boolean).map((l) => JSON.parse(l));
const seeds = [...D.CURATED_SEEDS, ...D.REAL_GAME_SEEDS, ...D.HISTORICAL_GAME_SEEDS, ...D.ARCHIVE_GAME_SEEDS];
const seedMoves = new Set(seeds.map((g) => g.moves.join(' ')));
// strict-prefix index: first 12 moves -> seed games (for truncated-copy detection)
const seedByPrefix = new Map();
for (const g of seeds) {
  const k = g.moves.slice(0, 12).join(' ');
  if (!seedByPrefix.has(k)) seedByPrefix.set(k, []);
  seedByPrefix.get(k).push(g);
}
const isStrictPrefixOfSeed = (rec) => {
  const moves = rec.m.split(' ').filter(Boolean);
  const cands = seedByPrefix.get(moves.slice(0, 12).join(' ')) || [];
  return cands.some((g) => g.moves.length > moves.length && g.moves.slice(0, moves.length).join(' ') === rec.m);
};

// strict-prefix index over already-kept records (compressed-internal truncations)
const keptByPrefix = new Map();
const isStrictPrefixOfKept = (rec) => {
  const moves = rec.m.split(' ').filter(Boolean);
  const cands = keptByPrefix.get(moves.slice(0, 12).join(' ')) || [];
  return cands.some((m) => m.length > moves.length && m.slice(0, moves.length).join(' ') === rec.m);
};

const CORRUPT = new Set(['db-20', 'db-21']); // year 1900 + ECO '?' (engine exhibitions, corrupt metadata)
const FAMILY_LABELS = {
  A10: 'English Opening', A18: 'English Opening', A19: 'English Opening', A20: 'English Opening',
  A01: 'Nimzowitsch-Larsen Attack', A59: 'Benko Gambit', A89: 'Dutch Defense', A99: 'Dutch Defense',
};
const normSurname = (n) => (n || '').toLowerCase().split(/\s+/).filter(Boolean).pop().replace(/[^a-z]/g, '');

const stats = { totalIn: records.length, dropTwinOfSeed: 0, dropShort: 0, dropCorrupt: 0, dropPrefix: 0, dropDupWithin: 0, renamed: 0, relabeled: 0, familyFallback: 0, junkTournament: 0 };
const kept = [];
const seenMoves = new Set();
for (const rec of records) {
  const moves = rec.m.split(' ').filter(Boolean);
  if (CORRUPT.has(rec.id)) { stats.dropCorrupt++; continue; }
  if (moves.length < 16) { stats.dropShort++; continue; }
  if (seedMoves.has(rec.m)) { stats.dropTwinOfSeed++; continue; }
  if (seenMoves.has(rec.m)) { stats.dropDupWithin++; continue; }
  if (isStrictPrefixOfSeed(rec)) { stats.dropPrefix++; continue; }
  if (isStrictPrefixOfKept(rec)) { stats.dropPrefix++; continue; }
  seenMoves.add(rec.m);
  kept.push(rec);
  {
    const k = moves.slice(0, 12).join(' ');
    if (!keptByPrefix.has(k)) keptByPrefix.set(k, []);
    keptByPrefix.get(k).push(moves);
  }
}
// Order-independent strict-prefix pass: drop a kept record if another kept
// record (same surnames) has its full move list as a strict prefix.
{
  const buckets = new Map();
  for (const rec of kept) {
    const moves = rec.m.split(' ').filter(Boolean);
    const k = `${normSurname(rec.w)}|${normSurname(rec.b)}|${moves.slice(0, 12).join(' ')}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push({ rec, moves });
  }
  const dropIds = new Set();
  for (const bucket of buckets.values()) {
    if (bucket.length < 2) continue;
    for (const a of bucket) for (const b of bucket) {
      if (a !== b && a.moves.length < b.moves.length && b.moves.slice(0, a.moves.length).join(' ') === a.rec.m) dropIds.add(a.rec.id);
    }
  }
  if (dropIds.size) {
    stats.dropPrefix += dropIds.size;
    for (let i = kept.length - 1; i >= 0; i--) if (dropIds.has(kept[i].id)) kept.splice(i, 1);
    stats.totalOut = kept.length;
    console.log('prefix pass dropped:', [...dropIds].join(','));
  }
}
// ECO donor labels from kept, named records
const donor = new Map();
for (const rec of kept) {
  if (rec.o === 'Uncommon Opening' || !/^[A-E]\d{2}$/.test(rec.e || '')) continue;
  if (!donor.has(rec.e)) donor.set(rec.e, new Map());
  const m = donor.get(rec.e); m.set(rec.o, (m.get(rec.o) || 0) + 1);
}
const majorityLabel = (eco) => {
  const m = donor.get(eco); if (!m) return null;
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
};
for (const rec of kept) {
  const w = D.canonicalPlayerName(rec.w), b = D.canonicalPlayerName(rec.b);
  if (w !== rec.w || b !== rec.b) stats.renamed++;
  rec.w = w; rec.b = b;
  if (rec.o === 'Uncommon Opening') {
    const label = majorityLabel(rec.e) || FAMILY_LABELS[rec.e];
    if (label) { rec.o = label; stats.relabeled++; if (!majorityLabel(rec.e)) stats.familyFallback++; }
  }
  if (/^\s*\d{1,3}\s*$/.test(rec.t || '')) { rec.t = ''; stats.junkTournament++; }
}
stats.totalOut = kept.length;
console.log(JSON.stringify(stats, null, 2));
const stillUncommon = kept.filter((r) => r.o === 'Uncommon Opening');
console.log('still Uncommon:', stillUncommon.length, stillUncommon.slice(0, 5).map((r) => `${r.id}:${r.e}`).join(' '));
const kasparovForms = new Set();
for (const r of kept) for (const n of [r.w, r.b]) if (/kasparov/i.test(n)) kasparovForms.add(n);
console.log('Kasparov forms after cleanup:', [...kasparovForms].join(' | '));

if (!dryRun) {
  const lines = kept.map((rec) => JSON.stringify(rec));
  const index = kept.map((rec) => [rec.id, rec.w, rec.b, rec.r, rec.y, rec.t, rec.o, rec.e, rec.m.split(' ').filter(Boolean).length]);
  const raw = lines.join('\n');
  const gz = gzipSync(Buffer.from(raw, 'utf8'), { level: 9 });
  const b64 = Buffer.from(gz).toString('base64');
  const out = `// Compressed archive of ${kept.length} authentic games (original chess_db games plus v2.5.0 PGN Mentor ingests,\n// deduplicated and name-normalized in Catalog Pass 2; see NOTICE).\n` +
    "import type { GameResult } from '@/types';\n" +
    '// Decoded lazily on demand with fflate (fully offline; see NOTICE).\n' +
    `export const DB_BASE64 = ${JSON.stringify(b64)};\n` +
    `export const DB_INDEX: [string, string, string, GameResult, number, string, string, string, number][] = ${JSON.stringify(index)};\n`;
  fs.writeFileSync(path.join('src/data', 'compressedGames.ts'), out);
  console.log('rewrote compressedGames.ts; rawKB', Math.round(raw.length / 1024), 'gzipKB', Math.round(gz.length / 1024));
} else {
  console.log('DRY RUN: not writing');
}
// sanity: surnames changed by canonicalization among dropped-as-twin seeds are handled at runtime in games.ts
console.log('surname check (should be empty):', [...new Set(kept.flatMap((r) => [normSurname(r.w), normSurname(r.b)]).filter((s) => s === 'rus'))].join(',') || '(none)');
