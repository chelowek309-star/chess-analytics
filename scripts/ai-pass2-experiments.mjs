// Pass-2 experiments: (1) honest calibration refit on the train split only,
// (2) does the book move's catalog scoreRate predict held-out outcomes?
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { Chess } from 'chess.js';
import { gunzipSync } from 'fflate';

const root = process.cwd();
const reportPath = path.join(root, 'docs/AI-PASS2-EXPERIMENTS.md');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-pass2-exp-'));
const entry = path.join(tmp, 'entry.ts');
fs.writeFileSync(entry, [
  `export { ALL_GAMES } from '${path.resolve('src/data/games.ts')}';`,
  `export { assessPosition } from '${path.resolve('src/ai/evaluation.ts')}';`,
  `export { calibrateScoreCp } from '${path.resolve('src/ai/learning.ts')}';`,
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
    return { id: r.id, white: r.w, black: r.b, result: r.r, moves: r.m.split(' ').filter(Boolean) };
  });
}
const games = [...runtime.ALL_GAMES, ...decodeCompressedGames()];
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const isValidation = (g) => hash(`${g.id}|${g.white}|${g.black}`) % 5 === 0;
const outcomeWhite = (r) => r === '1-0' ? 1 : r === '0-1' ? 0 : r === '1/2-1/2' ? 0.5 : null;
const positionKey = (fen) => fen.split(' ').slice(0, 3).join(' ');

// ---- (1) Calibration checkpoints at plies 16/32/48 ----
const rows = { train: [], validation: [] };
for (const game of games) {
  const scoreWhite = outcomeWhite(game.result);
  if (scoreWhite === null) continue;
  const chess = new Chess(game.initialFen || undefined);
  for (let ply = 0; ply < game.moves.length; ply++) {
    try { chess.move(game.moves[ply]); } catch { break; }
    if (ply !== 15 && ply !== 31 && ply !== 47) continue;
    const cp = runtime.assessPosition(chess.fen(), ply + 1).scoreCp;
    rows[isValidation(game) ? 'validation' : 'train'].push({ cp, outcome: scoreWhite });
  }
}
function bucketsFrom(subset) {
  const map = new Map();
  for (const row of subset) {
    const bucketCp = Math.max(-900, Math.min(900, Math.round(row.cp / 100) * 100));
    const cur = map.get(bucketCp) || { bucketCp, games: 0, outcome: 0 };
    cur.games++; cur.outcome += row.outcome;
    map.set(bucketCp, cur);
  }
  return [...map.values()].filter((b) => b.games >= 10).sort((a, b) => a.bucketCp - b.bucketCp)
    .map((b) => ({ bucketCp: b.bucketCp, expectedScore: b.outcome / b.games }));
}
function expectedFromBuckets(buckets, cp) {
  if (!buckets.length) return 0.5;
  if (cp <= buckets[0].bucketCp) return buckets[0].expectedScore;
  const last = buckets[buckets.length - 1];
  if (cp >= last.bucketCp) return last.expectedScore;
  for (let i = 1; i < buckets.length; i++) {
    if (cp <= buckets[i].bucketCp) {
      const lo = buckets[i - 1], hi = buckets[i];
      const t = hi.bucketCp === lo.bucketCp ? 0 : (cp - lo.bucketCp) / (hi.bucketCp - lo.bucketCp);
      return lo.expectedScore + (hi.expectedScore - lo.expectedScore) * t;
    }
  }
  return last.expectedScore;
}
function brier(subset, predict) {
  let sum = 0;
  for (const row of subset) sum += (predict(row.cp) - row.outcome) ** 2;
  return subset.length ? sum / subset.length : 0;
}
const trainBuckets = bucketsFrom(rows.train);
const calib = {
  raw: brier(rows.validation, (cp) => 1 / (1 + Math.exp(-cp / 400))),
  shipped: brier(rows.validation, (cp) => runtime.calibrateScoreCp(cp)?.expectedScore ?? 0.5),
  refitTrainOnly: brier(rows.validation, (cp) => expectedFromBuckets(trainBuckets, cp)),
};

// ---- (2) Book scoreRate predictive value (train book -> validation) ----
const book = new Map();
for (const game of games) {
  if (isValidation(game)) continue;
  const scoreWhite = outcomeWhite(game.result);
  if (scoreWhite === null) continue;
  const chess = new Chess(game.initialFen || undefined);
  const limit = Math.min(20, game.moves.length);
  for (let ply = 0; ply < limit; ply++) {
    const key = positionKey(chess.fen());
    const mover = chess.turn();
    let move;
    try { move = chess.move(game.moves[ply]); } catch { break; }
    if (!book.has(key)) book.set(key, { total: 0, moves: new Map() });
    const rec = book.get(key);
    rec.total++;
    const cur = rec.moves.get(move.san) || { count: 0, score: 0 };
    cur.count++;
    cur.score += mover === 'w' ? scoreWhite : 1 - scoreWhite;
    rec.moves.set(move.san, cur);
  }
}
let covered = 0, inTop5 = 0, top1ByCountHit = 0, top1ByScoreHit = 0;
let scoreSum = 0, scoreOutcomeSum = 0, scoreN = 0;
for (const game of games) {
  if (!isValidation(game)) continue;
  const scoreWhite = outcomeWhite(game.result);
  if (scoreWhite === null) continue;
  const chess = new Chess(game.initialFen || undefined);
  const limit = Math.min(20, game.moves.length);
  for (let ply = 0; ply < limit; ply++) {
    const key = positionKey(chess.fen());
    const mover = chess.turn();
    let move;
    try { move = chess.move(game.moves[ply]); } catch { break; }
    const rec = book.get(key);
    if (!rec || rec.total < 2) continue;
    covered++;
    const entries = [...rec.moves.entries()].map(([san, e]) => ({ san, count: e.count, rate: e.score / e.count }));
    const byCount = [...entries].sort((a, b) => b.count - a.count);
    const byScore = [...entries].sort((a, b) => b.rate - a.rate || b.count - a.count);
    if (byCount[0].san === move.san) top1ByCountHit++;
    if (byScore[0].san === move.san) top1ByScoreHit++;
    const played = entries.find((e) => e.san === move.san);
    if (played && byCount.slice(0, 5).some((e) => e.san === move.san)) {
      inTop5++;
      const outcomeForMover = mover === 'w' ? scoreWhite : 1 - scoreWhite;
      scoreSum += played.rate;
      scoreOutcomeSum += outcomeForMover;
      scoreN++;
    }
  }
}
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const report = `# AI Pass-2 Experiments

## Honest calibration (buckets refit on train split only)

Validation checkpoints: ${rows.validation.length}; train checkpoints: ${rows.train.length}.

| predictor | Brier |
|---|---|
| raw heuristic (logistic cp/400) | ${calib.raw.toFixed(4)} |
| shipped catalog buckets (trained on all games) | ${calib.shipped.toFixed(4)} |
| buckets refit on train split only | ${calib.refitTrainOnly.toFixed(4)} |

Reading: if the refit is close to the shipped buckets, calibration generalizes and is not leakage-driven.

## Book scoreRate on validation

- Covered positions (train book, total>=2): ${covered}
- Actual move is top-1 by count: ${covered ? pct(top1ByCountHit / covered) : 'n/a'}
- Actual move is top-1 by scoreRate: ${covered ? pct(top1ByScoreHit / covered) : 'n/a'}
- Played move in top-5: ${covered ? pct(inTop5 / covered) : 'n/a'}
- Mean catalog scoreRate of played top-5 moves: ${scoreN ? (scoreSum / scoreN).toFixed(3) : 'n/a'} vs actual mover outcome ${scoreN ? (scoreOutcomeSum / scoreN).toFixed(3) : 'n/a'} (n=${scoreN})

Reading: count-based top-1 is the stronger book signal; scoreRate is shown in the UI as context, not as a recommendation engine.
`;
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, report);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(report);
