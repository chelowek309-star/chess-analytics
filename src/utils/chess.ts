import { Chess } from 'chess.js';
import type { ChessGame, EngineEvaluation, EngineScore, MoveEvaluation, MoveQuality } from '@/types';
import {
  buildPositions,
  heuristicEvaluate,
  isOpeningMove,
  materialBalance,
  scoreToCp,
  scoreToWhitePerspective,
  uciToSan,
} from './chessEngine';
import { stockfish } from './stockfish';

export interface AnalysisOptions {
  timeMs?: number;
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

function findHangingPiece(chessAfter: Chess): { type: string; square: string } | null {
  const turn = chessAfter.turn(); // opponent to move after our move
  let worst: { type: string; square: string; value: number } | null = null;
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  for (const row of chessAfter.board()) {
    for (const piece of row) {
      if (!piece || piece.color === turn) continue;
      if (piece.type === 'k') continue;
      const square = piece.square;
      const attacked = chessAfter.isAttacked(square, turn);
      const defended = chessAfter.isAttacked(square, piece.color);
      if (attacked && !defended && (!worst || values[piece.type] > worst.value)) {
        worst = { type: piece.type, square, value: values[piece.type] };
      }
    }
  }
  return worst ? { type: worst.type, square: worst.square } : null;
}

function classify(
  loss: number,
  opts: {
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
  },
): { quality: MoveQuality; reasonKey: string; reasonParams?: Record<string, string | number> } {
  if (opts.mate) return { quality: 'great', reasonKey: 'reason.mate' };
  if (opts.forced) return { quality: 'forced', reasonKey: 'reason.forced' };
  if (opts.missedMate) return { quality: 'blunder', reasonKey: 'reason.missedMate' };
  if (opts.allowsMate) return { quality: 'blunder', reasonKey: 'reason.allowsMate' };
  if (loss > 250) {
    return opts.hanging
      ? { quality: 'blunder', reasonKey: 'reason.hanging', reasonParams: { piece: opts.hanging.type, square: opts.hanging.square.toUpperCase() } }
      : { quality: 'blunder', reasonKey: 'reason.bigLoss', reasonParams: { pawns: (loss / 100).toFixed(1) } };
  }
  if (loss > 120) {
    return opts.hanging
      ? { quality: 'mistake', reasonKey: 'reason.hanging', reasonParams: { piece: opts.hanging.type, square: opts.hanging.square.toUpperCase() } }
      : { quality: 'mistake', reasonKey: 'reason.loss', reasonParams: { pawns: (loss / 100).toFixed(1) } };
  }
  if (loss > 55) return { quality: 'inaccuracy', reasonKey: 'reason.inaccuracy', reasonParams: { pawns: (loss / 100).toFixed(1) } };
  if (opts.brilliant && loss <= 30) return { quality: 'brilliant', reasonKey: 'reason.brilliant' };
  if (opts.book && loss <= 60) return { quality: 'book', reasonKey: 'reason.book' };
  if (opts.check && loss <= 35) return { quality: 'great', reasonKey: 'reason.check' };
  if (loss <= 12 && opts.playedUci === opts.bestUci) return { quality: 'best', reasonKey: 'reason.best' };
  if (loss <= 30) return { quality: 'great', reasonKey: 'reason.great' };
  return { quality: 'good', reasonKey: 'reason.good' };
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
  const { timeMs = 120, onUpdate, isCancelled } = options;
  const { fens, sans, ucis } = buildPositions(game.moves);
  const total = ucis.length;
  const evaluations: MoveEvaluation[] = [];
  if (total === 0) {
    onUpdate?.(evaluations, 1);
    return evaluations;
  }

  // Reconstruct independent position snapshots for feature detection
  const boards: Chess[] = [new Chess()];
  for (const san of sans) {
    const b = new Chess(boards[boards.length - 1].fen());
    b.move(san);
    boards.push(b);
  }

  let engineWorks = stockfish.isReady;
  const getEngineEval = async (fen: string, searchMoves?: string): Promise<EngineEvaluation | null> => {
    if (!engineWorks || !stockfish.isReady) return null;
    try {
      return await stockfish.analyze(fen, Math.max(timeMs, 150), 12, searchMoves);
    } catch {
      engineWorks = false;
      return null;
    }
  };

  for (let ply = 0; ply < total; ply++) {
    if (isCancelled?.()) {
      stockfish.cancel();
      return evaluations;
    }
    const before = boards[ply];
    const after = boards[ply + 1];
    const mover: 'w' | 'b' = before.turn();
    const playedUci = ucis[ply];
    const bestEval = await getEngineEval(fens[ply]);
    if (isCancelled?.()) {
      stockfish.cancel();
      return evaluations;
    }
    let scoreBefore: EngineScore;
    let scoreAfter: EngineScore;
    let bestUci: string | undefined;
    if (bestEval) {
      scoreBefore = scoreFromEngine(bestEval);
      bestUci = bestEval.bestMove || undefined;
      if (bestUci === playedUci) {
        // Engine confirms the played move is best: zero centipawn loss
        scoreAfter = scoreBefore;
      } else {
        const playedEval = await getEngineEval(fens[ply], playedUci);
        scoreAfter = playedEval ? scoreFromEngine(playedEval) : scoreFromEngine(await getEngineEval(fens[ply + 1]) ?? bestEval);
      }
    } else {
      scoreBefore = heuristicScore(fens[ply]);
      scoreAfter = heuristicScore(fens[ply + 1]);
    }
    if (isCancelled?.()) {
      stockfish.cancel();
      return evaluations;
    }
    const loss = Math.max(0, scoreToCp(scoreBefore, mover) - scoreToCp(scoreAfter, mover));
    const hanging = findHangingPiece(after);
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

    const { quality, reasonKey, reasonParams } = classify(loss, {
      playedUci,
      bestUci,
      forced: before.moves().length === 1,
      book: isOpeningMove(ply, sans),
      brilliant,
      allowsMate,
      missedMate,
      hanging,
      check,
      mate,
    });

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
      depth: bestEval?.depth ?? 0,
      source: bestEval && engineWorks ? 'stockfish' : 'heuristic',
      reasonKey,
      reasonParams: { ...reasonParams, ...(hanging ? {} : {}) },
      comment: game.comments?.[ply],
    };
    evaluations.push(evalEntry);
    onUpdate?.([...evaluations], (ply + 1) / Math.max(total, 1));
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
