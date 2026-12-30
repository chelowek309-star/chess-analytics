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
  `export { getTrainedKnowledge, getOpeningBook, getBookVerdict, getPlayerProfile, describePlayerStyle, calibrateScoreCp, analyzeCurrentGame } from '${path.resolve('src/ai/learning.ts')}';`,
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
// Regression: flipping the turn must clear en-passant (illegal FEN otherwise).
const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
const e4Features = ai.extractFeatures(afterE4, 1);
assert.ok(e4Features.white.mobility > 10, 'white mobility after 1.e4 (en-passant flip)');
assert.ok(e4Features.black.mobility > 10, 'black mobility after 1.e4');
assert.doesNotThrow(() => ai.analyzeTactics(afterE4), 'analyzeTactics with en-passant square');
// Regression: board rows run rank 8 -> 1; passed/advanced pawns must use real ranks.
const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const startFeat = ai.extractFeatures(startFen, 0);
assert.equal(startFeat.white.passedPawns, 0, 'no passed pawns in startpos (white)');
assert.equal(startFeat.black.passedPawns, 0, 'no passed pawns in startpos (black)');
assert.equal(startFeat.white.advancedPawns, 0, 'no advanced pawns in startpos (white)');
assert.equal(startFeat.black.advancedPawns, 0, 'no advanced pawns in startpos (black)');
const passedEndgame = '8/8/8/3P4/8/8/8/4K2k w - - 0 1';
const passedFeat = ai.extractFeatures(passedEndgame, 40);
assert.equal(passedFeat.white.passedPawns, 1, 'lone d5 pawn is passed');
assert.equal(passedFeat.white.advancedPawns, 1, 'd5 pawn is advanced');
const blockedFen = '8/8/3p4/3P4/8/8/8/4K2k w - - 0 1';
assert.equal(ai.extractFeatures(blockedFen, 40).white.passedPawns, 0, 'pawn blocked by enemy pawn ahead is not passed');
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
assert.ok(narr.tags.includes('книжный ход'), 'book verdict tag for e4');

// 5. Catalog-trained knowledge: opening book, player profiles, calibration
const knowledge = ai.getTrainedKnowledge();
assert.ok(knowledge.sourceGames >= 8000, 'trained on the expanded real catalog');
assert.ok(knowledge.movesAnalyzed > 300000, 'trained on >300k plies');
const startBook = ai.getOpeningBook(start);
assert.ok(startBook.total >= 8000, 'start position book total covers the catalog');
assert.equal(startBook.entries[0].san, 'e4', 'e4 is the most frequent start move');
assert.ok(startBook.entries[0].count > 2000, 'e4 count is substantial');
assert.ok(/^(e4|d4)$/.test(startBook.entries[0].san), 'most frequent first move is e4 or d4');
assert.ok(startBook.entries[0].scoreRate > 0.5 && startBook.entries[0].scoreRate < 0.65, 'first-move catalog score is plausible');
assert.equal(ai.getBookVerdict(start, 'e4').status, 'mainline');
assert.equal(ai.getBookVerdict(start, startBook.entries[2].san).status, 'book');
assert.equal(ai.getBookVerdict(start, 'g4').status, 'rare');
const kasparov = ai.getPlayerProfile('Garry Kasparov');
assert.ok(kasparov && kasparov.games >= 130, 'surname/initial Kasparov records merge');
assert.ok(ai.describePlayerStyle(kasparov, 'ru').length > 0, 'player style tags');
const fischer = ai.getPlayerProfile('Bobby Fischer');
assert.ok(fischer && fischer.games >= 200, 'Bobby Fischer resolves to Robert James Fischer profile');
const tal = ai.getPlayerProfile('Mikhail Tal');
assert.ok(tal && tal.games >= 300, 'Mikhail Tal resolves to catalog Tal profile');
const calibration = ai.calibrateScoreCp(0);
assert.ok(calibration && calibration.expectedScore > 0.55, 'empirical expected score at cp=0');
assert.ok(calibration.games > 5000, 'calibration sample size');
const learned = ai.analyzeCurrentGame([
  { ply: 0, loss: 10, quality: 'best', motifKey: 'motif.castle' },
  { ply: 1, loss: 220, quality: 'mistake', motifKey: 'motif.ownHanging' },
  { ply: 2, loss: 30, quality: 'good' },
  { ply: 3, loss: 40, quality: 'inaccuracy' },
]);
assert.equal(learned.moves, 4);
assert.equal(learned.topMotifs[0].count, 1);
assert.ok(learned.worstPhase.b !== null, 'worst phase detected for Black');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('AI CHECK OK');
