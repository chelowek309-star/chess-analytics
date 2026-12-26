import { Chess } from 'chess.js';
import type { Square } from 'chess.js';
import type { ChessGame, EngineEvaluation, EngineScore, MoveEvaluation, MoveQuality } from '@/types';
import {
  buildPositions,
  evalToWinProbability,
  heuristicEvaluate,
  isOpeningMove,
  materialBalance,
  scoreToCp,
  scoreToWhitePerspective,
  uciToSan,
} from './chessEngine';
import { stockfish } from './stockfish';
import { bestCapture, buildMoveInsight, PIECE_VALUE as VAL } from './tactics';

export interface AnalysisOptions {
  onUpdate?: (evaluations: MoveEvaluation[], progress: number) => void;
  isCancelled?: () => boolean;
}

const PIECE_NAMES_RU: Record<string, string> = {
  p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя',
};
const PIECE_NAMES_EN: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen',
};

function capturedPieceValue(chessBefore: Chess, uci: string): { value: number; type?: string } {
  const to = uci.slice(2, 4);
  const before = chessBefore.get(to as never);
  if (!before) return { value: 0 };
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  return { value: values[before.type] ?? 0, type: before.type };
}

function wasPieceSacrificed(chessBefore: Chess, uci: string): boolean {
  const from = uci.slice(0, 2);
  const moving = chessBefore.get(from as never);
  if (!moving) return false;
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const gained = capturedPieceValue(chessBefore, uci).value;
  return values[moving.type] > gained + 1;
}

interface MotifInput {
  playedUci: string;
  bestUci?: string;
  forced: boolean;
  book: boolean;
  brilliant: boolean;
  allowsMate: boolean;
  missedMate: boolean;
  hanging: { type: string; square: string } | null;
  check: boolean;
  mate: boolean;
}


function motifFor(loss: number, winDrop: number, opts: MotifInput): string {
  if (opts.mate) return 'motif.mate';
  if (opts.forced) return 'motif.forced';
  if (opts.missedMate || opts.allowsMate) return 'motif.mateThreat';
  if (loss > 250 || winDrop > 0.28) return opts.hanging ? 'motif.hanging' : 'motif.blunder';
  if (loss > 120 || winDrop > 0.14) return 'motif.mistake';
  if (loss > 55 || winDrop > 0.06) return 'motif.inaccuracy';
  if (opts.brilliant) return 'motif.brilliant';
  if (opts.book) return 'motif.book';
  if (opts.check) return 'motif.check';
  if (loss <= 12 && opts.playedUci === opts.bestUci) return 'motif.best';
  return 'motif.solid';
}

function classify(
  loss: number,
  winDrop: number,
  opts: MotifInput,
): { quality: MoveQuality; reasonKey: string; reasonParams?: Record<string, string | number>; motifKey: string } {
  const motifKey = motifFor(loss, winDrop, opts);
  if (opts.mate) return { quality: 'great', reasonKey: 'reason.mate', motifKey };
  if (opts.forced) return { quality: 'forced', reasonKey: 'reason.forced', motifKey };
  if (opts.missedMate) return { quality: 'blunder', reasonKey: 'reason.missedMate', motifKey };
  if (opts.allowsMate) return { quality: 'blunder', reasonKey: 'reason.allowsMate', motifKey };
  if (loss > 250 || winDrop > 0.28) {
    return opts.hanging
      ? { quality: 'blunder', reasonKey: 'reason.hanging', reasonParams: { piece: opts.hanging.type, square: opts.hanging.square.toUpperCase() }, motifKey }
      : { quality: 'blunder', reasonKey: 'reason.bigLoss', reasonParams: { pawns: (loss / 100).toFixed(1) }, motifKey };
  }
  if (loss > 120 || winDrop > 0.14) {
    return opts.hanging
      ? { quality: 'mistake', reasonKey: 'reason.hanging', reasonParams: { piece: opts.hanging.type, square: opts.hanging.square.toUpperCase() }, motifKey }
      : { quality: 'mistake', reasonKey: 'reason.loss', reasonParams: { pawns: (loss / 100).toFixed(1) }, motifKey };
  }
  if (loss > 55 || winDrop > 0.06) return { quality: 'inaccuracy', reasonKey: 'reason.inaccuracy', reasonParams: { pawns: (loss / 100).toFixed(1) }, motifKey };
  if (opts.brilliant && loss <= 30) return { quality: 'brilliant', reasonKey: 'reason.brilliant', motifKey };
  if (opts.book && loss <= 60) return { quality: 'book', reasonKey: 'reason.book', motifKey };
  if (opts.check && loss <= 35) return { quality: 'great', reasonKey: 'reason.check', motifKey };
  if (loss <= 12 && opts.playedUci === opts.bestUci) return { quality: 'best', reasonKey: 'reason.best', motifKey };
  if (loss <= 30) return { quality: 'great', reasonKey: 'reason.great', motifKey };
  return { quality: 'good', reasonKey: 'reason.good', motifKey };
}

function toWhiteScore(score: EngineScore): EngineScore {
  return score.mate !== undefined ? { cp: score.cp, mate: score.mate } : { cp: score.cp };
}

function scoreFromEngine(e: EngineEvaluation): EngineScore {
  return toWhiteScore(e);
}

function heuristicScore(fen: string): EngineScore {
  // heuristicEvaluate returns UCI side-to-move perspective; convert to white perspective
  const uci = heuristicEvaluate(fen);
  return scoreToWhitePerspective(uci.cp, fen.split(' ')[1] === 'b' ? 'b' : 'w');
}

export async function analyzeGame(game: ChessGame, options: AnalysisOptions = {}): Promise<MoveEvaluation[]> {
  const { onUpdate, isCancelled } = options;
  const { fens, sans, ucis } = buildPositions(game.moves, game.initialFen);
  const total = ucis.length;
  const evaluations: MoveEvaluation[] = [];
  if (total === 0) {
    onUpdate?.(evaluations, 1);
    return evaluations;
  }

  // Reconstruct independent position snapshots for feature detection
  const boards: Chess[] = [new Chess(game.initialFen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')];
  for (const san of sans) {
    const b = new Chess(boards[boards.length - 1].fen());
    b.move(san);
    boards.push(b);
  }

  let engineWorks = stockfish.isReady;
  const getEngineEval = async (fen: string, searchMoves?: string, depth = 11): Promise<EngineEvaluation | null> => {
    if (!engineWorks || !stockfish.isReady) return null;
    try {
      return await stockfish.analyze(fen, 0, depth, searchMoves);
    } catch {
      engineWorks = false;
      return null;
    }
  };
  let lastUpdate = 0;
  const notify = (force = false) => {
    const now = performance.now();
    if (!force && now - lastUpdate < 90) return;
    lastUpdate = now;
    onUpdate?.([...evaluations], (evaluations.length) / Math.max(total, 1));
  };

  for (let ply = 0; ply < total; ply++) {
    if (isCancelled?.()) return evaluations;
    const before = boards[ply];
    const after = boards[ply + 1];
    const mover: 'w' | 'b' = before.turn();
    const playedUci = ucis[ply];
    const bestEval = await getEngineEval(fens[ply]);
    if (isCancelled?.()) return evaluations;
    let scoreBefore: EngineScore;
    let scoreAfter: EngineScore;
    let bestUci: string | undefined;
    let playedEval: EngineEvaluation | null = null;
    if (bestEval) {
      scoreBefore = scoreFromEngine(bestEval);
      bestUci = bestEval.bestMove || undefined;
      if (bestUci === playedUci) {
        // Engine confirms the played move is best: zero centipawn loss
        scoreAfter = scoreBefore;
      } else {
        playedEval = await getEngineEval(fens[ply], playedUci, 9);
        scoreAfter = playedEval ? scoreFromEngine(playedEval) : scoreFromEngine(await getEngineEval(fens[ply + 1]) ?? bestEval);
      }
    } else {
      scoreBefore = heuristicScore(fens[ply]);
      scoreAfter = heuristicScore(fens[ply + 1]);
    }
    if (isCancelled?.()) return evaluations;
    const loss = Math.max(0, scoreToCp(scoreBefore, mover) - scoreToCp(scoreAfter, mover));
    const winBefore = mover === 'w' ? evalToWinProbability(scoreBefore) : 1 - evalToWinProbability(scoreBefore);
    const winAfter = mover === 'w' ? evalToWinProbability(scoreAfter) : 1 - evalToWinProbability(scoreAfter);
    const winLoss = Math.max(0, winBefore - winAfter);
    const threatCapture = bestCapture(after);
    const hanging = threatCapture && threatCapture.gain >= (VAL[threatCapture.victim] ?? 99)
      ? { type: threatCapture.victim, square: threatCapture.square }
      : null;
    const check = after.inCheck();
    const mate = after.isCheckmate();
    const beforeMate = scoreBefore.mate;
    const afterMate = scoreAfter.mate;
    const missedMate = beforeMate !== undefined && beforeMate * (mover === 'w' ? 1 : -1) > 0 && afterMate === undefined;
    const allowsMate = afterMate !== undefined && afterMate * (mover === 'w' ? 1 : -1) < 0;
    const matBefore = materialBalance(before);
    const matAfter = materialBalance(after);
    const materialDeltaForMover =
      (mover === 'w' ? matAfter.white - matBefore.white : matAfter.black - matBefore.black) -
      (mover === 'w' ? matAfter.black - matBefore.black : matAfter.white - matBefore.white);
    const brilliant = wasPieceSacrificed(before, playedUci) && loss <= 30 && scoreToCp(scoreAfter, mover) > 80 && materialDeltaForMover <= 1;

    const bestReason = { key: 'reason.bestPositional', params: {} as Record<string, string | number> };
    let threatSan: string | undefined;
    if (playedEval?.pv?.length) {
      threatSan = uciToSan(after, playedEval.pv[0]);
    }
    let bestLineAfter: Chess | undefined;
    if (bestEval?.pv?.length) {
      const line = new Chess(before.fen());
      try {
        const first = bestEval.pv[0];
        line.move({
          from: first.slice(0, 2) as Square,
          to: first.slice(2, 4) as Square,
          promotion: first.slice(4) || undefined,
        });
        bestLineAfter = line;
      } catch { /* ignore invalid PV */ }
    }
    const inBook = isOpeningMove(ply, sans);
    const { quality, reasonKey, reasonParams, motifKey } = classify(loss, winLoss, {
      playedUci,
      bestUci,
      forced: before.moves().length === 1,
      book: inBook,
      brilliant,
      allowsMate,
      missedMate,
      hanging,
      check,
      mate,
    });

    const insight = buildMoveInsight({
      before,
      after,
      uci: playedUci,
      bestUci,
      bestLineAfter,
      quality,
      loss,
      winBefore,
      winAfter,
      mate,
      missedMate,
      allowsMate,
      book: inBook,
      brilliant,
      check,
      ply,
      threatSan,
      threatCapture,
    });

    let pvSan: string | undefined;
    if (bestEval?.pv?.length) {
      const pvChess = new Chess(fens[ply]);
      const pvMoves: string[] = [];
      for (const uci of bestEval.pv.slice(0, 8)) {
        try {
          const m = pvChess.move({
            from: uci.slice(0, 2) as Square,
            to: uci.slice(2, 4) as Square,
            promotion: uci.slice(4) || undefined,
          });
          pvMoves.push(m.san);
        } catch { break; }
      }
      if (pvMoves.length) pvSan = pvMoves.join(' ');
    }

    const evalEntry: MoveEvaluation = {
      ply,
      san: sans[ply],
      uci: playedUci,
      fenBefore: fens[ply],
      fenAfter: fens[ply + 1],
      scoreBefore,
      scoreAfter,
      loss: Math.round(loss),
      quality,
      bestMove: bestUci,
      bestSan: bestUci ? uciToSan(new Chess(fens[ply]), bestUci) : undefined,
      pvSan,
      motifKey,
      bestReasonKey: bestReason.key,
      bestReasonParams: bestReason.params,
      threatSan,
      insight,
      depth: bestEval?.depth ?? 0,
      source: bestEval && engineWorks ? 'stockfish' : 'heuristic',
      reasonKey,
      reasonParams,
      comment: game.comments?.[ply],
    };
    evaluations.push(evalEntry);
    notify(ply === total - 1);
  }
  return evaluations;
}

export function accuracyFromEvaluations(evaluations: MoveEvaluation[], color: 'w' | 'b'): number {
  const relevant = evaluations.filter((e) => e.fenBefore.split(' ')[1] === color);
  if (relevant.length === 0) return 0;
  // Clamp mate-score swings so a single mating transition doesn't collapse accuracy to 0%
  const totalLoss = relevant.reduce((sum, e) => sum + Math.min(Math.max(0, e.loss), 500), 0);
  const raw = 103.1668 * Math.exp(-0.004354 * (totalLoss / relevant.length)) - 3.1669;
  return Math.max(0, Math.min(100, Math.round(raw * 10) / 10));
}

export function qualityCounts(evaluations: MoveEvaluation[], color: 'w' | 'b'): Partial<Record<MoveQuality, number>> {
  const counts: Partial<Record<MoveQuality, number>> = {};
  for (const e of evaluations) {
    if (e.fenBefore.split(' ')[1] !== color) continue;
    counts[e.quality] = (counts[e.quality] ?? 0) + 1;
  }
  return counts;
}

export { PIECE_NAMES_RU, PIECE_NAMES_EN, capturedPieceValue };
