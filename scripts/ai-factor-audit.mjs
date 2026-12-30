// Pass-2 empirical audit: which parts of the explainable factor model actually
// predict game outcomes on held-out catalog games? Deterministic 80/20 split
// (same hash as ai-benchmark.mjs). Checkpoints every 8 plies from ply 12.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { Chess } from 'chess.js';
import { gunzipSync } from 'fflate';

const root = process.cwd();
const reportPath = process.argv.find((a) => a.startsWith('--out='))?.slice(6) || path.join(root, 'docs/AI-FACTOR-AUDIT-pass2.md');
const CHECKPOINTS = new Set([11, 19, 27, 35, 43, 51, 59]);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-factor-audit-'));
const entry = path.join(tmp, 'entry.ts');
fs.writeFileSync(entry, [
  `export { ALL_GAMES } from '${path.resolve('src/data/games.ts')}';`,
  `export { assessPosition } from '${path.resolve('src/ai/evaluation.ts')}';`,
  `export { extractFeatures } from '${path.resolve('src/ai/features.ts')}';`,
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

const rows = [];
for (const game of games) {
  const scoreWhite = outcomeWhite(game.result);
  if (scoreWhite === null) continue;
  const chess = new Chess(game.initialFen || undefined);
  for (let ply = 0; ply < game.moves.length; ply++) {
    try { chess.move(game.moves[ply]); } catch { break; }
    if (!CHECKPOINTS.has(ply)) continue;
    const fen = chess.fen();
    const assessed = runtime.assessPosition(fen, ply + 1);
    const feat = runtime.extractFeatures(fen, ply + 1);
    rows.push({
      validation: isValidation(game),
      cp: assessed.scoreCp,
      materialCp: feat.materialBalance * 100,
      phase: assessed.phase,
      outcome: scoreWhite,
      factors: assessed.factors.map((f) => ({ key: f.key, cp: f.cp })),
    });
  }
}

const validation = rows.filter((r) => r.validation);
const train = rows.filter((r) => !r.validation);

function metrics(subset, valueOf) {
  let brier = 0, logLoss = 0, signCorrect = 0, decisive = 0;
  for (const row of subset) {
    const cp = valueOf(row);
    const p = 1 / (1 + Math.exp(-cp / 400));
    brier += (p - row.outcome) ** 2;
    const pc = Math.max(1e-9, Math.min(1 - 1e-9, p));
    logLoss += -(row.outcome * Math.log(pc) + (1 - row.outcome) * Math.log(1 - pc));
    if (row.outcome !== 0.5 && cp !== 0) {
      decisive++;
      if ((cp > 0) === (row.outcome === 1)) signCorrect++;
    }
  }
  const n = subset.length || 1;
  return {
    brier: brier / n,
    logLoss: logLoss / n,
    sign: decisive ? signCorrect / decisive : 0,
    decisive,
  };
}

const scaledCp = (row, scales) => row.factors.reduce((sum, f) => sum + f.cp * (scales[f.key] ?? 1), 0);
const WEAK = { badBishop: 0.3, backwardPawns: 0.35, pawnIslands: 0.55, bishopPair: 0.65, kingShelter: 0.6, openFileRook: 0.6 };
const STRONG = { kingAttack: 1.5, seventhRank: 1.5, mobility: 1.3, passedPawns: 1.3, outpost: 1.2 };
const variants = [
  ['top6 base (stored factors)', (r) => scaledCp(r, {})],
  ['weak factors halved', (r) => scaledCp(r, WEAK)],
  ['weak factors zeroed', (r) => scaledCp(r, { badBishop: 0, backwardPawns: 0, pawnIslands: 0, bishopPair: 0, kingShelter: 0.5, openFileRook: 0 })],
  ['strong factors up-weighted', (r) => scaledCp(r, STRONG)],
  ['weak down + strong up', (r) => scaledCp(r, { ...WEAK, ...STRONG })],
  ['old (top-6 factors, no material)', (r) => r.cp],
  ['old + material', (r) => r.cp + r.materialCp],
  ['old + 0.8×material', (r) => r.cp + 0.8 * r.materialCp],
  ['material only', (r) => r.materialCp],
  ['0.75×old + material', (r) => 0.75 * r.cp + r.materialCp],
  ['1.25×old + material', (r) => 1.25 * r.cp + r.materialCp],
  ['2×old + material', (r) => 2 * r.cp + r.materialCp],
];

const variantLines = variants.map(([name, fn]) => {
  const m = metrics(validation, fn);
  return `| ${name} | ${m.brier.toFixed(4)} | ${m.logLoss.toFixed(4)} | ${(m.sign * 100).toFixed(1)}% |`;
}).join('\n');

// Per-factor audit on validation checkpoints.
const factorStats = new Map();
for (const row of validation) {
  for (const f of row.factors) {
    if (!factorStats.has(f.key)) factorStats.set(f.key, { pos: 0, posOutcome: 0, neg: 0, negOutcome: 0, sumCp: 0, sumOutcomeCenteredCp: 0, sumCp2: 0, n: 0 });
    const s = factorStats.get(f.key);
    s.n++;
    s.sumCp += f.cp;
    s.sumCp2 += f.cp * f.cp;
    s.sumOutcomeCenteredCp += f.cp * (row.outcome - 0.5);
    if (f.cp > 0) { s.pos++; s.posOutcome += row.outcome; }
    else if (f.cp < 0) { s.neg++; s.negOutcome += row.outcome; }
  }
}
const factorRows = [...factorStats.entries()]
  .filter(([, s]) => s.pos >= 30 && s.neg >= 30)
  .map(([key, s]) => {
    const meanPos = s.posOutcome / s.pos;
    const meanNeg = s.negOutcome / s.neg;
    const meanCp = s.sumCp / s.n;
    const variance = Math.max(0, s.sumCp2 / s.n - meanCp * meanCp);
    const corr = variance > 0 ? (s.sumOutcomeCenteredCp / s.n) / (Math.sqrt(variance) * 0.5) : 0;
    return { key, n: s.n, meanPos, meanNeg, separation: meanPos - meanNeg, corr };
  })
  .sort((a, b) => Math.abs(b.separation) - Math.abs(a.separation));
const factorLines = factorRows.map((f) =>
  `| ${f.key} | ${f.n} | ${(f.meanPos * 100).toFixed(1)}% | ${(f.meanNeg * 100).toFixed(1)}% | ${(f.separation * 100).toFixed(1)}pp | ${f.corr.toFixed(2)} |`,
).join('\n');

try { fs.writeFileSync(path.join(os.tmpdir(), 'chess-ai-audit-rows.json'), JSON.stringify(rows)); } catch { /* cache is best-effort */ }

const report = `# AI Factor Audit — Pass 2

Dataset: ${rows.length} checkpoints (train ${train.length} / validation ${validation.length}), every 8 plies from ply 12, deterministic 80/20 split.
Baseline \`cp\` is the current assessPosition score (top-6 factors, no explicit material term).

## Score variants on validation

| variant | Brier | LogLoss | sign accuracy (decisive) |
|---|---|---|---|
${variantLines}

Decisive checkpoints in validation: ${metrics(validation, (r) => r.cp).decisive}.

## Per-factor outcome separation (validation)

For each factor: mean White score when the factor favours White (cp>0) vs Black (cp<0). Large positive separation = factor points the right way.

| factor | n | outcome if cp>0 | outcome if cp<0 | separation | corr |
|---|---|---|---|---|---|
${factorLines}

## Reading

- If \`old + material\` dominates, the shipped score gains an explicit material factor and the sum uses all merged factors.
- Factors with near-zero or negative separation are candidates for down-weighting in Pass 2 hardening.
`;
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, report);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(report);
console.log(`FACTOR_AUDIT_REPORT ${reportPath}`);
