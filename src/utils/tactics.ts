import { Chess, type Square } from 'chess.js';
import type { MoveQuality } from '@/types';
import { materialBalance } from './chessEngine';

export const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const RAYS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const FILES = 'abcdefgh';

function squareAt(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
  return `${FILES[file]}${rank}` as Square;
}

export interface CaptureThreat {
  attackerPiece: string;
  from: string;
  victim: string;
  square: string;
  gain: number;
  mate: boolean;
}

/** Strongest material-winning capture available to the side to move (1-ply SEE approximation). */
export function bestCapture(chess: Chess): CaptureThreat | null {
  const defender = chess.turn() === 'w' ? 'b' : 'w';
  const captures = chess.moves({ verbose: true })
    .filter((m) => m.captured)
    .sort((a, b) => (PIECE_VALUE[b.captured!] ?? 0) - (PIECE_VALUE[a.captured!] ?? 0));
  let best: CaptureThreat | null = null;
  for (const m of captures) {
    // 20 is the maximum possible gain (mate), so nothing left can beat it.
    if (best && best.gain >= 20) break;
    // Reuse the board via move/undo instead of cloning a Chess instance per capture.
    chess.move(m);
    const mate = chess.isCheckmate();
    const attackedBack = chess.isAttacked(m.to as Square, defender);
    chess.undo();
    const victimValue = PIECE_VALUE[m.captured!] ?? 0;
    const gain = mate ? 20 : victimValue - (attackedBack ? (PIECE_VALUE[m.piece] ?? 0) : 0);
    if (gain < 1) continue;
    if (!best || gain > best.gain || (gain === best.gain && mate && !best.mate)) {
      best = { attackerPiece: m.piece, from: m.from, victim: m.captured!, square: m.to, gain, mate };
    }
  }
  return best;
}

/** Is the piece that just moved immediately under attack and worth less than the attacker? */
export function movedPieceExposed(after: Chess, uci: string): { type: string; square: string } | null {
  const to = uci.slice(2, 4) as Square;
  const piece = after.get(to);
  if (!piece) return null;
  const enemy: 'w' | 'b' = piece.color === 'w' ? 'b' : 'w';
  if (!after.isAttacked(to, enemy)) return null;
  const defended = after.isAttacked(to, piece.color);
  if (defended && (PIECE_VALUE[piece.type] ?? 0) >= 4) return null;
  return { type: piece.type, square: to };
}

/** Detect a fork created by the moved piece (attacking 2+ valuable/undefended enemy pieces). */
export function detectFork(after: Chess, uci: string): { square: string; target: string; targetSquare: string } | null {
  const to = uci.slice(2, 4) as Square;
  const moved = after.get(to);
  if (!moved) return null;
  const enemy: 'w' | 'b' = moved.color === 'w' ? 'b' : 'w';
  const ownVal = PIECE_VALUE[moved.type] ?? 0;
  const targets: { type: string; square: string }[] = [];
  for (const row of after.board()) {
    for (const p of row) {
      if (!p || p.color !== enemy || p.type === 'k') continue;
      if (!after.isAttacked(p.square, moved.color)) continue;
      const undefended = !after.isAttacked(p.square, enemy);
      if (undefended || (PIECE_VALUE[p.type] ?? 0) > ownVal) targets.push({ type: p.type, square: p.square });
    }
  }
  if (targets.length < 2) return null;
  targets.sort((a, b) => (PIECE_VALUE[b.type] ?? 0) - (PIECE_VALUE[a.type] ?? 0));
  return { square: to, target: targets[0].type, targetSquare: targets[0].square };
}

/** Detect a pin along a ray from the enemy king created by the moved piece. */
export function detectPin(after: Chess, uci: string): { pinner: string; pinnerSquare: string; pinned: string; pinnedSquare: string } | null {
  const to = uci.slice(2, 4) as Square;
  const moved = after.get(to);
  if (!moved) return null;
  const enemy: 'w' | 'b' = moved.color === 'w' ? 'b' : 'w';
  let kingSq: Square | null = null;
  for (const row of after.board()) {
    for (const p of row) {
      if (p?.type === 'k' && p.color === enemy) kingSq = p.square as Square;
    }
  }
  if (!kingSq) return null;
  const kf = FILES.indexOf(kingSq[0]);
  const kr = Number(kingSq[1]);
  for (const [df, dr] of RAYS) {
    let first: { type: string; square: string; color: string } | null = null;
    for (let step = 1; step <= 7; step++) {
      const sq = squareAt(kf + df * step, kr + dr * step);
      if (!sq) break;
      const p = after.get(sq);
      if (!p) continue;
      if (!first) first = { type: p.type, square: sq, color: p.color };
      else {
        if (first.color === moved.color && first.square === to && p.color === enemy && (PIECE_VALUE[p.type] ?? 0) > (PIECE_VALUE[first.type] ?? 0)) {
          return { pinner: first.type, pinnerSquare: first.square, pinned: p.type, pinnedSquare: sq };
        }
        break;
      }
    }
  }
  return null;
}

/** Early queen sortie in the opening without a tactical reason. */
export function earlyQueenMove(before: Chess, uci: string, ply: number): boolean {
  if (ply > 12) return false;
  const from = uci.slice(0, 2) as Square;
  const mover = before.turn();
  const p = before.get(from);
  if (!p || p.type !== 'q') return false;
  const backRank = mover === 'w' ? '1' : '8';
  const isCapture = !!before.get(uci.slice(2, 4) as Square);
  return from[1] === backRank && !isCapture;
}

export function castlingAvailable(chess: Chess): boolean {
  return chess.moves({ verbose: true }).some((m) => m.san === 'O-O' || m.san === 'O-O-O');
}

export function materialSwing(afterPlayed: Chess, afterBest: Chess, mover: 'w' | 'b'): number {
  const a = materialBalance(afterPlayed);
  const b = materialBalance(afterBest);
  const playedDiff = mover === 'w' ? a.white - a.black : a.black - a.white;
  const bestDiff = mover === 'w' ? b.white - b.black : b.black - b.white;
  return Math.max(0, bestDiff - playedDiff);
}

export interface MoveInsight {
  consequenceKey: string;
  consequenceParams?: Record<string, string | number>;
  bestPurposeKey: string;
  bestPurposeParams?: Record<string, string | number>;
  threatKey?: string;
  threatParams?: Record<string, string | number>;
  tags: string[];
  winBefore: number;
  winAfter: number;
  materialLost: number;
  fork?: boolean;
  pin?: boolean;
}

interface InsightInput {
  before: Chess;
  after: Chess;
  uci: string;
  bestUci?: string;
  bestLineAfter?: Chess;
  quality: MoveQuality;
  loss: number;
  winBefore: number;
  winAfter: number;
  mate: boolean;
  missedMate: boolean;
  allowsMate: boolean;
  book: boolean;
  brilliant: boolean;
  check: boolean;
  ply: number;
  threatSan?: string;
  threatCapture?: CaptureThreat | null;
}

export function buildMoveInsight(input: InsightInput): MoveInsight {
  const { before, after, uci, bestUci, quality, loss, winBefore, winAfter, mate, missedMate, allowsMate, book, brilliant, check, ply, threatSan, threatCapture } = input;
  const tags: string[] = [];
  const materialLost = input.bestLineAfter ? materialSwing(after, input.bestLineAfter, before.turn()) : 0;
  const fork = detectFork(after, uci);
  const pin = detectPin(after, uci);
  const exposed = movedPieceExposed(after, uci);
  const queenEarly = earlyQueenMove(before, uci, ply);
  const winDrop = Math.max(0, winBefore - winAfter);

  if (fork) tags.push('fork');
  if (pin) tags.push('pin');
  if (threatCapture) tags.push('capture');
  if (exposed) tags.push('exposed');
  if (queenEarly) tags.push('opening');
  if (bestUci === 'e1g1' || bestUci === 'e1c1' || bestUci === 'e8g8' || bestUci === 'e8c8') tags.push('castle');
  if (castlingAvailable(before) && bestUci && !bestUci.startsWith('e1') && !bestUci.startsWith('e8')) tags.push('castle-available');

  // ---- What happened -------------------------------------------------------
  let consequenceKey = 'tactic.consequenceSolid';
  let consequenceParams: Record<string, string | number> = {};

  if (mate) {
    consequenceKey = 'tactic.consequenceMate';
  } else if (missedMate) {
    consequenceKey = 'tactic.consequenceMissedMate';
  } else if (allowsMate) {
    consequenceKey = 'tactic.consequenceAllowsMate';
  } else if (quality === 'blunder' || quality === 'mistake' || quality === 'inaccuracy') {
    if (threatCapture) {
      consequenceKey = 'tactic.consequenceCapture';
      consequenceParams = {
        attacker: threatCapture.attackerPiece,
        from: threatCapture.from.toUpperCase(),
        victim: threatCapture.victim,
        square: threatCapture.square.toUpperCase(),
        gain: threatCapture.gain,
        pawns: (loss / 100).toFixed(1),
      };
    } else if (exposed) {
      consequenceKey = 'tactic.consequenceExposed';
      consequenceParams = { piece: exposed.type, square: exposed.square.toUpperCase(), pawns: (loss / 100).toFixed(1) };
    } else if (queenEarly) {
      consequenceKey = 'tactic.consequenceQueenEarly';
      consequenceParams = { pawns: (loss / 100).toFixed(1) };
    } else if (materialLost >= 1) {
      consequenceKey = 'tactic.consequenceMaterial';
      consequenceParams = { pawns: materialLost.toFixed(1), loss: (loss / 100).toFixed(1) };
    } else if (winDrop > 0.1) {
      consequenceKey = 'tactic.consequenceWinDrop';
      consequenceParams = { before: Math.round(winBefore * 100), after: Math.round(winAfter * 100), loss: (loss / 100).toFixed(1) };
    } else {
      consequenceKey = quality === 'inaccuracy' ? 'tactic.consequenceInaccuracy' : 'tactic.consequenceLoss';
      consequenceParams = { pawns: (loss / 100).toFixed(1) };
    }
  } else if (brilliant) {
    consequenceKey = 'tactic.consequenceBrilliant';
  } else if (fork) {
    consequenceKey = 'tactic.consequenceFork';
    consequenceParams = { square: fork.square.toUpperCase(), target: fork.target, targetSquare: fork.targetSquare.toUpperCase() };
  } else if (pin) {
    consequenceKey = 'tactic.consequencePin';
    consequenceParams = { pinned: pin.pinned, pinnedSquare: pin.pinnedSquare.toUpperCase(), pinnerSquare: pin.pinnerSquare.toUpperCase() };
  } else if (book) {
    consequenceKey = 'tactic.consequenceBook';
  } else if (check) {
    consequenceKey = 'tactic.consequenceCheck';
  } else {
    consequenceKey = quality === 'best' ? 'tactic.consequenceBest' : 'tactic.consequenceSolid';
  }

  // ---- Why the best move is better ----------------------------------------
  let bestPurposeKey = 'tactic.bestPositional';
  let bestPurposeParams: Record<string, string | number> = {};
  if (bestUci && bestUci !== uci) {
    const work = new Chess(before.fen());
    let m;
    try {
      m = work.move({
        from: bestUci.slice(0, 2) as Square,
        to: bestUci.slice(2, 4) as Square,
        promotion: bestUci.slice(4) || undefined,
      });
    } catch { m = undefined; }
    if (m) {
      const mover = before.turn();
      const enemy: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
      bestPurposeParams = { piece: m.piece, square: m.to.toUpperCase() };
      const enemyThreat = bestCapture(work);
      const bestFork = detectFork(work, bestUci);
      const bestPin = detectPin(work, bestUci);
      if (work.isCheckmate()) {
        bestPurposeKey = 'tactic.bestMate';
      } else if (m.captured) {
        bestPurposeKey = 'tactic.bestCapture';
        bestPurposeParams = { ...bestPurposeParams, captured: m.captured };
      } else if (m.promotion) {
        bestPurposeKey = 'tactic.bestPromote';
      } else if (work.inCheck()) {
        bestPurposeKey = 'tactic.bestCheck';
      } else if (bestFork) {
        bestPurposeKey = 'tactic.bestFork';
        bestPurposeParams = { ...bestPurposeParams, square: bestFork.square.toUpperCase(), target: bestFork.target, targetSquare: bestFork.targetSquare.toUpperCase() };
      } else if (bestPin) {
        bestPurposeKey = 'tactic.bestPin';
        bestPurposeParams = { ...bestPurposeParams, pinned: bestPin.pinned, pinnedSquare: bestPin.pinnedSquare.toUpperCase() };
      } else if (before.isAttacked(m.from, enemy)) {
        bestPurposeKey = 'tactic.bestEscape';
        bestPurposeParams = { ...bestPurposeParams, square: m.from.toUpperCase() };
      } else if (m.san === 'O-O' || m.san === 'O-O-O') {
        bestPurposeKey = 'tactic.bestCastle';
      } else if (enemyThreat && (PIECE_VALUE[enemyThreat.victim] ?? 0) >= 3) {
        bestPurposeKey = 'tactic.bestThreat';
        bestPurposeParams = { ...bestPurposeParams, threat: enemyThreat.victim, threatSquare: enemyThreat.square.toUpperCase() };
      } else {
        const threatBefore = bestCapture(before);
        let defended: { type: string; square: string } | null = null;
        for (const row of before.board()) {
          for (const p of row) {
            if (!p || p.color !== mover || p.type === 'k' || p.square === m.from) continue;
            if (before.isAttacked(p.square, enemy) && !before.isAttacked(p.square, mover) && work.isAttacked(p.square, mover)) {
              defended = { type: p.type, square: p.square };
              break;
            }
          }
          if (defended) break;
        }
        if (defended) {
          bestPurposeKey = 'tactic.bestDefend';
          bestPurposeParams = { piece: defended.type, square: defended.square.toUpperCase() };
        } else if (threatBefore && (threatBefore.square === m.to || (work.isAttacked(m.to, mover) && (PIECE_VALUE[threatBefore.victim] ?? 0) >= 1))) {
          bestPurposeKey = 'tactic.bestBlock';
          bestPurposeParams = { square: m.to.toUpperCase(), victim: threatBefore.victim, victimSquare: threatBefore.square.toUpperCase() };
        } else {
          const backRank = mover === 'w' ? '1' : '8';
          if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === backRank && m.to[1] !== backRank) {
            bestPurposeKey = 'tactic.bestDevelop';
            bestPurposeParams = { piece: m.piece, square: m.to.toUpperCase() };
          }
        }
      }
    }
  }

  // ---- Opponent threat ----------------------------------------------------
  let threatKey: string | undefined;
  let threatParams: Record<string, string | number> | undefined;
  if (threatCapture) {
    threatKey = 'tactic.threatCapture';
    threatParams = {
      attacker: threatCapture.attackerPiece,
      from: threatCapture.from.toUpperCase(),
      victim: threatCapture.victim,
      square: threatCapture.square.toUpperCase(),
      reply: threatSan ?? '',
    };
  } else if (threatSan) {
    threatKey = 'tactic.threatReply';
    threatParams = { reply: threatSan };
  }

  return {
    consequenceKey,
    consequenceParams,
    bestPurposeKey,
    bestPurposeParams,
    threatKey,
    threatParams,
    tags,
    winBefore: Math.round(winBefore * 100),
    winAfter: Math.round(winAfter * 100),
    materialLost: Math.round(materialLost * 10) / 10,
    fork: !!fork,
    pin: !!pin,
  };
}
