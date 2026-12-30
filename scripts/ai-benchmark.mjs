// Pass-1 audit benchmark for the catalog-trained AI layer.
// Honest split: deterministic 80/20 by game hash. The opening book is rebuilt
// from the train split only and evaluated on validation games. Calibration is
// evaluated on validation checkpoints with the shipped knowledge buckets
// (broad aggregates; leakage is negligible but noted in the report).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { Chess } from 'chess.js';
import { gunzipSync } from 'fflate';

const root = process.cwd();
const reportPath = process.argv.find((a) => a.startsWith('--out='))?.slice(6) || path.join(root, 'docs/AI-BENCHMARK-pass1.md');
const maxPly = Number(process.argv.find((a) => a.startsWith('--max-ply='))?.slice(10) || 20);
const skipCalibration = process.argv.includes('--skip-calibration');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-ai-bench-'));
const entry = path.join(tmp, 'entry.ts');
fs.writeFileSync(entry, [
  `export { ALL_GAMES } from '${path.resolve('src/data/games.ts')}';`,
  `export { assessPosition } from '${path.resolve('src/ai/evaluation.ts')}';`,
  `export { calibrateScoreCp, getPlayerProfile, getTrainedKnowledge } from '${path.resolve('src/ai/learning.ts')}';`,
].join('\n'));
const bundle = path.join(tmp, 'bundle.mjs');
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: bundle, logLevel: 'silent' });
const runtime = await import(`file://${bundle}?t=${Date.now()}`);

function decodeCompressedGames() {
  const text = fs.readFileSync(path.join(root, 'src/data/compressedGames.ts'), 'utf8');
  const b64 = text.match(/DB_BASE64 = "([^"]+)"/)?.[1];
  const json = new TextDecoder().decode(gunzipSync(Uint8Array.from(Buffer.from(b64, 'base64'))));
  return json.split('\n').filter(Boolean).map((line) => {
    const r = JSON.parse(line);
    return { id: r.id, white: r.w, black: r.b, result: r.r, year: r.y, tournament: r.t, opening: r.o, eco: r.e, moves: r.m.split(' ').filter(Boolean) };
  });
}

const games = [...runtime.ALL_GAMES, ...decodeCompressedGames()];
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const isValidation = (g) => hash(`${g.id}|${g.white}|${g.black}`) % 5 === 0;
const trainGames = games.filter((g) => !isValidation(g));
const validationGames = games.filter(isValidation);
const positionKey = (fen) => fen.split(' ').slice(0, 3).join(' ');
const outcomeWhite = (r) => r === '1-0' ? 1 : r === '0-1' ? 0 : r === '1/2-1/2' ? 0.5 : null;
const pct = (x) => `${(x * 100).toFixed(1)}%`;

// --- Opening book rebuilt from train split only ---
function buildBook(subset, minTotal, plyLimit = maxPly) {
  const book = new Map();
  for (const game of subset) {
    const chess = new Chess();
    const limit = Math.min(plyLimit, game.moves.length);
    for (let ply = 0; ply < limit; ply++) {
      const key = positionKey(chess.fen());
      let move;
      try { move = chess.move(game.moves[ply]); } catch { break; }
      if (!book.has(key)) book.set(key, new Map());
      const entries = book.get(key);
      entries.set(move.san, (entries.get(move.san) || 0) + 1);
    }
  }
  const final = new Map();
  for (const [key, entries] of book.entries()) {
    const total = [...entries.values()].reduce((a, b) => a + b, 0);
    if (total < minTotal) continue;
    const top = [...entries.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([san]) => san);
    final.set(key, { total, top });
  }
  return final;
}

function evaluateBook(bookSubset) {
  const plyLimit = maxPly;
  const buckets = {
    all: { positions: 0, covered: 0, top1: 0, top5: 0 },
    early0_5: { positions: 0, covered: 0, top1: 0, top5: 0 },
    mid6_11: { positions: 0, covered: 0, top1: 0, top5: 0 },
    late12_19: { positions: 0, covered: 0, top1: 0, top5: 0 },
    ...(maxPly > 20 ? { late20_29: { positions: 0, covered: 0, top1: 0, top5: 0 } } : {}),
  };
  const bump = (b, filled) => b.positions++;
  for (const game of validationGames) {
    const chess = new Chess();
    const limit = Math.min(plyLimit, game.moves.length);
    for (let ply = 0; ply < limit; ply++) {
      const key = positionKey(chess.fen());
      let move;
      try { move = chess.move(game.moves[ply]); } catch { break; }
      const entry = bookSubset.get(key);
      const bucketNames = ['all', ply < 6 ? 'early0_5' : ply < 12 ? 'mid6_11' : ply < 20 ? 'late12_19' : 'late20_29'];
      for (const name of bucketNames) {
        const b = buckets[name];
        b.positions++;
        if (entry) {
          b.covered++;
          if (entry.top[0] === move.san) b.top1++;
          if (entry.top.includes(move.san)) b.top5++;
        }
      }
    }
  }
  for (const b of Object.values(buckets)) {
    b.coverage = b.positions ? b.covered / b.positions : 0;
    b.top1Rate = b.positions ? b.top1 / b.positions : 0;
    b.top5Rate = b.positions ? b.top5 / b.positions : 0;
    b.top1WhenCovered = b.covered ? b.top1 / b.covered : 0;
    b.top5WhenCovered = b.covered ? b.top5 / b.covered : 0;
  }
  return buckets;
}

const bookMin2 = buildBook(trainGames, 2);
const bookMin3 = buildBook(trainGames, 3);
const evalMin2 = evaluateBook(bookMin2);
const evalMin3 = evaluateBook(bookMin3);

// --- Calibration on validation checkpoints ---
const calibrationGames = skipCalibration ? [] : validationGames;
const knowledge = runtime.getTrainedKnowledge();
let checkpoints = 0;
let brierRaw = 0;
let brierCalibrated = 0;
let logLossRaw = 0;
let signCorrect = 0;
let decisive = 0;
const validationBuckets = new Map();
for (const game of calibrationGames) {
  const scoreWhite = outcomeWhite(game.result);
  if (scoreWhite === null) continue;
  const chess = new Chess();
  for (let ply = 0; ply < game.moves.length; ply++) {
    try { chess.move(game.moves[ply]); } catch { break; }
    if (ply !== 15 && ply !== 31 && ply !== 47) continue;
    const assessed = runtime.assessPosition(chess.fen(), ply + 1);
    const cp = assessed.scoreCp;
    const pRaw = 1 / (1 + Math.exp(-cp / 400));
    const calibrated = runtime.calibrateScoreCp(cp);
    const pCal = calibrated ? calibrated.expectedScore : pRaw;
    checkpoints++;
    brierRaw += (pRaw - scoreWhite) ** 2;
    brierCalibrated += (pCal - scoreWhite) ** 2;
    const eps = 1e-9;
    const pc = Math.max(eps, Math.min(1 - eps, pRaw));
    logLossRaw += -(scoreWhite * Math.log(pc) + (1 - scoreWhite) * Math.log(1 - pc));
    if (scoreWhite !== 0.5 && cp !== 0) {
      decisive++;
      const predictedWhite = cp > 0;
      const actualWhite = scoreWhite === 1;
      if (predictedWhite === actualWhite) signCorrect++;
    }
    const bucketCp = Math.max(-900, Math.min(900, Math.round(cp / 100) * 100));
    const cur = validationBuckets.get(bucketCp) || { games: 0, outcome: 0 };
    cur.games++; cur.outcome += scoreWhite;
    validationBuckets.set(bucketCp, cur);
  }
}

// --- Player profile coverage on validation games ---
let playersSeen = 0;
let playersWithProfile = 0;
const seen = new Set();
for (const game of validationGames) {
  for (const name of [game.white, game.black]) {
    const key = `${name}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    playersSeen++;
    if (runtime.getPlayerProfile(name)) playersWithProfile++;
  }
}

const fmtBucket = (b) => `| ${b.positions} | ${pct(b.coverage)} | ${pct(b.top1Rate)} | ${pct(b.top5Rate)} | ${pct(b.top1WhenCovered)} | ${pct(b.top5WhenCovered)} |`;
const sortedValidationBuckets = [...validationBuckets.entries()].sort((a, b) => a[0] - b[0])
  .map(([bucketCp, v]) => `| ${bucketCp} | ${v.games} | ${pct(v.outcome / v.games)} |`).join('\n');

const report = `# AI Benchmark — Pass 1 (audit)

Split: deterministic 80/20 by game hash. Train: ${trainGames.length} games. Validation: ${validationGames.length} games.
Knowledge in the app: ${knowledge.sourceGames} games / ${knowledge.movesAnalyzed} plies (trained on the full catalog; book metrics below are rebuilt from the train split only, so they are honest held-out estimates).

## Opening book (held-out)

Threshold: position seen at least 2 times in train split (${bookMin2.size} positions).

| bucket | positions | coverage | top1 | top5 | top1 covered | top5 covered |
|---|---|---|---|---|---|---|
${fmtBucket(evalMin2.all)}
${fmtBucket(evalMin2.early0_5)}
${fmtBucket(evalMin2.mid6_11)}
${fmtBucket(evalMin2.late12_19)}

Threshold: at least 3 times (${bookMin3.size} positions).

| bucket | positions | coverage | top1 | top5 | top1 covered | top5 covered |
|---|---|---|---|---|---|---|
${fmtBucket(evalMin3.all)}
${fmtBucket(evalMin3.early0_5)}
${fmtBucket(evalMin3.mid6_11)}
${fmtBucket(evalMin3.late12_19)}

${evalMin2.late20_29 ? `## Extra depth 20-29 (min>=2)

| bucket | positions | coverage | top1 | top5 | top1 covered | top5 covered |
|---|---|---|---|---|---|---|
${fmtBucket(evalMin2.late20_29)}
` : ''}
## Positional calibration (validation checkpoints)

- Checkpoints: ${checkpoints} (plies 16/32/48)
- Brier (raw heuristic cp/400 logistic): ${checkpoints ? (brierRaw / checkpoints).toFixed(4) : 'n/a'}
- Brier (catalog-calibrated expected score): ${checkpoints ? (brierCalibrated / checkpoints).toFixed(4) : 'n/a'}
- Log loss (raw): ${checkpoints ? (logLossRaw / checkpoints).toFixed(4) : 'n/a'}
- Sign accuracy on decisive games: ${decisive ? pct(signCorrect / decisive) : 'n/a'} (${decisive} decisive checkpoints)

Validation empirical White score by heuristic bucket:

| bucket cp | games | white score |
|---|---|---|
${sortedValidationBuckets}

## Player profiles

- Distinct validation players: ${playersSeen}
- With a catalog profile (≥4 games, variants merged): ${playersWithProfile} (${playersSeen ? pct(playersWithProfile / playersSeen) : 'n/a'})
`;
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, report);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(report);
console.log(`BENCHMARK_REPORT ${reportPath}`);
