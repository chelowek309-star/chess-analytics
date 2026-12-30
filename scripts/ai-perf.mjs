// Local-AI performance probe (Pass 3 hardening): latency of the hot paths
// over catalog positions. Run: node scripts/ai-perf.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { Chess } from 'chess.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-ai-perf-'));
const entry = path.join(tmp, 'entry.ts');
fs.writeFileSync(entry, [
  `export { ALL_GAMES } from '${path.resolve('src/data/games.ts')}';`,
  `export { assessPosition } from '${path.resolve('src/ai/evaluation.ts')}';`,
  `export { extractFeatures } from '${path.resolve('src/ai/features.ts')}';`,
  `export { analyzeTactics } from '${path.resolve('src/ai/tactics.ts')}';`,
  `export { getTrainedKnowledge, getOpeningBook } from '${path.resolve('src/ai/learning.ts')}';`,
].join('\n'));
const bundle = path.join(tmp, 'bundle.mjs');
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: bundle, logLevel: 'silent' });
const ai = await import(`file://${bundle}?t=${Date.now()}`);

const fens = [];
for (const game of ai.ALL_GAMES.slice(0, 80)) {
  const chess = new Chess();
  for (let ply = 0; ply < game.moves.length; ply++) {
    try { chess.move(game.moves[ply]); } catch { break; }
    if (ply === 9 || ply === 24 || ply === 39 || ply === 54) fens.push(chess.fen());
  }
}

function bench(name, fn) {
  const times = [];
  for (const fen of fens) {
    const t0 = performance.now();
    fn(fen);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.min(times.length - 1, Math.floor(times.length * q))];
  return { name, n: times.length, medianMs: +at(0.5).toFixed(3), p95Ms: +at(0.95).toFixed(3), maxMs: +times[times.length - 1].toFixed(3) };
}

const tDecode0 = performance.now();
const knowledge = ai.getTrainedKnowledge();
const decodeMs = performance.now() - tDecode0;

const results = [
  { name: 'knowledge decode (first call)', n: 1, medianMs: +decodeMs.toFixed(3), p95Ms: +decodeMs.toFixed(3), maxMs: +decodeMs.toFixed(3) },
  bench('assessPosition', (fen) => ai.assessPosition(fen)),
  bench('extractFeatures', (fen) => ai.extractFeatures(fen)),
  bench('extractFeatures repeat (cache probe)', (fen) => { ai.extractFeatures(fen); return ai.extractFeatures(fen); }),
  bench('analyzeTactics', (fen) => ai.analyzeTactics(fen)),
  bench('getOpeningBook', (fen) => ai.getOpeningBook(fen)),
];
console.log(JSON.stringify({ knowledgeGames: knowledge.sourceGames, positions: fens.length, results }, null, 2));
fs.rmSync(tmp, { recursive: true, force: true });
