import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { Chess } from 'chess.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-ai-check-'));
const entry = path.join(tmp, 'entry.ts');
fs.writeFileSync(entry, [
  `export { seeCapture, captureSummary } from '${path.resolve('src/ai/see.ts')}';`,
  `export { analyzeTactics } from '${path.resolve('src/ai/tactics.ts')}';`,
  `export { assessPosition } from '${path.resolve('src/ai/evaluation.ts')}';`,
  `export { extractFeatures } from '${path.resolve('src/ai/features.ts')}';`,
  `export { narrateMove } from '${path.resolve('src/ai/narrator.ts')}';`,
].join('\n'));
const out = path.join(tmp, 'bundle.mjs');
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'silent' });
const ai = await import(`file://${out}?t=${Date.now()}`);

// 1. SEE: winning queen capture vs losing pawn capture on a defended square
const winFen = '4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1';
assert.equal(ai.seeCapture(new Chess(winFen), 'e4', 'd5'), 900, 'winning capture SEE');
const loseFen = '4k3/8/8/3p4/4P3/3q4/8/4K3 w - - 0 1';
assert.ok(ai.seeCapture(new Chess(loseFen), 'e4', 'd5') <= -800, 'losing capture SEE');
const summary = ai.captureSummary(new Chess(loseFen), 'w');
assert.equal(summary.winning.length, 0);
assert.ok(summary.losing.some((c) => c.from === 'e4' && c.to === 'd5'));

// 2. Mate-in-one detection and mate threat if passing
const mateFen = '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1';
const report = ai.analyzeTactics(mateFen);
assert.equal(report.mateInOne, 'Re8#', 'mate in one');
assert.ok(report.findings.some((f) => f.key === 'tactic.mateInOne'));

// 3. Position factor model: deterministic, opening phase, sensible sign
const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const a1 = ai.assessPosition(start);
const a2 = ai.assessPosition(start);
assert.deepEqual(a1, a2, 'deterministic factor model');
assert.equal(a1.phase, 'opening');
assert.ok(a1.factors.length > 0);
assert.ok(Math.abs(a1.scoreCp) <= 100, 'balanced start position');
const endgame = '8/8/8/4k3/8/8/4K2P/8 w - - 0 1';
assert.equal(ai.extractFeatures(endgame).phase, 'endgame');
assert.equal(ai.assessPosition(endgame).phase, 'endgame');

// 4. Narration is localised and deterministic
const narr = ai.narrateMove({
  ply: 0, san: 'e4', uci: 'e2e4', fenBefore: start,
  fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
  quality: 'best', loss: 0, bestMove: 'e2e4', scoreBefore: { cp: 0 }, scoreAfter: { cp: 0 },
  depth: 11, source: 'stockfish',
}, 'ru');
assert.equal(typeof narr.whatHappened, 'string');
assert.equal(typeof narr.plan, 'string');
assert.ok(narr.plan.length > 0, 'non-empty plan');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('AI CHECK OK');
