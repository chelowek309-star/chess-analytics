import { Chess, type Square } from 'chess.js';
import { PIECE_VALUE } from '@/utils/tactics';

export interface Motif {
  key: string;
  side: 'w' | 'b';
  square?: string;
  target?: string;
}

const KNIGHT_OFFSETS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING_OFFSETS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const FILES = 'abcdefgh';

function coord(square: Square): [number, number] {
  return [FILES.indexOf(square[0]), Number(square[1])];
}
function at(f: number, r: number): Square | null {
  if (f < 0 || f > 7 || r < 1 || r > 8) return null;
  return `${FILES[f]}${r}` as Square;
}

/** Find a piece of `type` belonging to `color` that attacks >= 2 valuable enemy pieces. */
export function detectFork(chess: Chess, color: 'w' | 'b'): { square: Square; targets: Square[] } | null {
  const enemy = color === 'w' ? 'b' : 'w';
  for (let r = 1; r <= 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = at(f, r)!;
      const p = chess.get(sq);
      if (!p || p.color !== color || p.type === 'p' || p.type === 'k') continue;
      const attacked: Square[] = [];
      for (let tr = 1; tr <= 8; tr++) {
        for (let tf = 0; tf < 8; tf++) {
          const tsq = at(tf, tr)!;
          const tp = chess.get(tsq);
          if (!tp || tp.color !== enemy || tp.type === 'p') continue;
          if (chess.isAttacked(tsq, color) && wouldBeCapturedByPiece(chess, sq, tsq)) attacked.push(tsq);
        }
      }
      const valuable = attacked.filter((s) => (PIECE_VALUE[String(chess.get(s)?.type)] ?? 0) >= 3);
      if (valuable.length >= 2) return { square: sq, targets: valuable };
    }
  }
  return null;
}

function wouldBeCapturedByPiece(chess: Chess, from: Square, to: Square): boolean {
  const piece = chess.get(from);
  if (!piece) return false;
  const [ff, fr] = coord(from), [tf, tr] = coord(to);
  const df = tf - ff, dr = tr - fr;
  if (piece.type === 'n') return KNIGHT_OFFSETS.some(([a, b]) => a === df && b === dr);
  if (piece.type === 'k') return KING_OFFSETS.some(([a, b]) => a === df && b === dr);
  if (piece.type === 'p') return Math.abs(df) === 1 && dr === (piece.color === 'w' ? 1 : -1);
  if (piece.type === 'b' || piece.type === 'q') {
    if (Math.abs(df) !== Math.abs(dr)) return false;
    return rayClear(chess, from, to, df, dr);
  }
  if (piece.type === 'r' || piece.type === 'q') {
    if (df !== 0 && dr !== 0) return false;
    return rayClear(chess, from, to, df, dr);
  }
  return false;
}

function rayClear(chess: Chess, from: Square, to: Square, df: number, dr: number): boolean {
  const [ff, fr] = coord(from), [tf, tr] = coord(to);
  const sf = Math.sign(df), sr = Math.sign(dr);
  let f = ff + sf, r = fr + sr;
  while (f !== tf || r !== tr) {
    if (chess.get(at(f, r)!)) return false;
    f += sf; r += sr;
  }
  return true;
}

/** Absolute pin: piece shields a higher-valued friendly piece (usually king) along a ray. */
export function detectAbsolutePin(chess: Chess, color: 'w' | 'b'): { square: Square; target: Square } | null {
  const enemy = color === 'w' ? 'b' : 'w';
  for (let r = 1; r <= 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = at(f, r)!;
      const p = chess.get(sq);
      if (!p || p.color !== color || p.type === 'k') continue;
      for (const dirs of [ROOK_DIRS, BISHOP_DIRS]) {
        for (const [df, dr] of dirs) {
          let f1 = f + df, r1 = r + dr;
          let screen: Square | null = null;
          while (at(f1, r1)) {
            const s = at(f1, r1)!;
            const occ = chess.get(s);
            if (occ) {
              if (!screen && occ.color === color) { screen = s; }
              else {
                if (screen && occ.color === enemy && (occ.type === 'q' || occ.type === 'r' || occ.type === 'b')) {
                  const sliderMatches = occ.type === 'q' || (dirs === ROOK_DIRS ? occ.type === 'r' : occ.type === 'b');
                  const screenVal = PIECE_VALUE[String(chess.get(screen)?.type)] ?? 0;
                  const targetVal = PIECE_VALUE[String(occ.type)] ?? 0;
                  if (sliderMatches && (occ.type === 'q' || screenVal < targetVal)) {
                    return { square: screen, target: s };
                  }
                }
                break;
              }
            }
            f1 += df; r1 += dr;
          }
        }
      }
    }
  }
  return null;
}

/** Skewer: an attacked valuable piece stands in front of another valuable piece on a ray. */
export function detectSkewer(chess: Chess, color: 'w' | 'b'): { square: Square; behind: Square } | null {
  const enemy = color === 'w' ? 'b' : 'w';
  for (let r = 1; r <= 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = at(f, r)!;
      const p = chess.get(sq);
      if (!p || p.color !== color || p.type === 'p' || p.type === 'k') continue;
      for (const dirs of [ROOK_DIRS, BISHOP_DIRS]) {
        for (const [df, dr] of dirs) {
          let f1 = f + df, r1 = r + dr;
          let front: Square | null = null;
          while (at(f1, r1)) {
            const s = at(f1, r1)!;
            const occ = chess.get(s);
            if (occ) {
              if (!front && occ.color === enemy) front = s;
              else if (front && occ.color === enemy) {
                const frontVal = PIECE_VALUE[String(chess.get(front)?.type)] ?? 0;
                const backVal = PIECE_VALUE[String(occ.type)] ?? 0;
                if (backVal > frontVal && wouldBeCapturedByPiece(chess, sq, front)) {
                  return { square: front, behind: s };
                }
                break;
              } else break;
            }
            f1 += df; r1 += dr;
          }
        }
      }
    }
  }
  return null;
}

export interface MoveMotifs {
  played: Motif[];
  best: Motif[];
  /** Strategic facts about the position after the played move */
  strategic: Motif[];
}

/** Rich tactical + strategic diagnosis of a single move, fully local and deterministic. */
export function diagnoseMove(before: Chess, after: Chess, uci: string, bestUci?: string): MoveMotifs {
  const mover = before.turn();
  const enemy = mover === 'w' ? 'b' : 'w';
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const moved = after.get(to);
  const played: Motif[] = [];
  const best: Motif[] = [];
  const strategic: Motif[] = [];

  if (after.isCheckmate()) played.push({ key: 'motif.mate', side: mover });
  if (after.inCheck()) played.push({ key: 'motif.check', side: mover });
  if (moved?.type === 'p' && (to[1] === '8' || to[1] === '1')) {
    played.push({ key: 'motif.promotion', side: mover, square: to });
  }
  if (uci.length === 5 && moved?.type === 'k' && Math.abs(FILES.indexOf(to[0]) - FILES.indexOf(from[0])) === 2) {
    played.push({ key: 'motif.castle', side: mover });
  }
  if (moved && before.get(from) && PIECE_VALUE[moved.type] >= 3 && PIECE_VALUE[moved.type] < PIECE_VALUE[String(after.get(to)?.type)]) {
    played.push({ key: 'motif.sacrifice', side: mover, square: to });
  }

  const forkAfter = detectFork(after, mover);
  if (forkAfter) played.push({ key: 'motif.fork', side: mover, square: forkAfter.square, target: forkAfter.targets.join(',') });
  const pinAfter = detectAbsolutePin(after, mover);
  if (pinAfter) played.push({ key: 'motif.pin', side: mover, square: pinAfter.square, target: pinAfter.target });
  const skewerAfter = detectSkewer(after, mover);
  if (skewerAfter) played.push({ key: 'motif.skewer', side: mover, square: skewerAfter.square, target: skewerAfter.behind });

  if (bestUci && bestUci !== uci) {
    const bestTo = bestUci.slice(2, 4) as Square;
    const bestFork = detectFork(after, mover);
    if (bestFork) best.push({ key: 'motif.bestFork', side: mover, square: bestFork.square });
    void bestTo;
  }

  // Strategic facts from the resulting position
  const enemyKing = findKing(after, enemy);
  if (enemyKing && after.isAttacked(enemyKing, mover)) {
    strategic.push({ key: 'motif.mateThreat', side: mover, square: enemyKing });
  }
  const enemyHanging = hangingPieces(after, enemy);
  if (enemyHanging.length) {
    strategic.push({ key: 'motif.enemyHanging', side: mover, square: enemyHanging[0].square, target: enemyHanging[0].type });
  }
  const ownHanging = hangingPieces(after, mover);
  if (ownHanging.length) {
    strategic.push({ key: 'motif.ownHanging', side: mover, square: ownHanging[0].square, target: ownHanging[0].type });
  }
  const passed = countPassedPawns(after, mover);
  if (passed.length) strategic.push({ key: 'motif.passedPawn', side: mover, square: passed[0], target: String(passed.length) });
  const openRook = openFileRooks(after, mover);
  if (openRook.length) strategic.push({ key: 'motif.openFile', side: mover, square: openRook[0] });

  return { played, best, strategic };
}

export function findKing(chess: Chess, color: 'w' | 'b'): Square | null {
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color && sq.type === 'k') return sq.square;
    }
  }
  return null;
}

export function hangingPieces(chess: Chess, color: 'w' | 'b'): { square: Square; type: string }[] {
  const enemy = color === 'w' ? 'b' : 'w';
  const out: { square: Square; type: string }[] = [];
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== color || sq.type === 'k') continue;
      if (!chess.isAttacked(sq.square, enemy)) continue;
      const atk = chess.attackers(sq.square, enemy).length;
      const def = chess.attackers(sq.square, color).length;
      if (atk > def) out.push({ square: sq.square, type: sq.type });
    }
  }
  return out.sort((a, b) => (PIECE_VALUE[b.type] ?? 0) - (PIECE_VALUE[a.type] ?? 0));
}

export function countPassedPawns(chess: Chess, color: 'w' | 'b'): Square[] {
  const enemy = color === 'w' ? 'b' : 'w';
  const board = chess.board();
  const out: Square[] = [];
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const sq = board[r][f];
      if (!sq || sq.color !== color || sq.type !== 'p') continue;
      let passed = true;
      for (let ef = Math.max(0, f - 1); ef <= Math.min(7, f + 1); ef++) {
        for (let er = 0; er < 8; er++) {
          const ahead = color === 'w' ? er > r : er < r;
          if (!ahead) continue;
          const ep = board[er][ef];
          if (ep && ep.color === enemy && ep.type === 'p') { passed = false; break; }
        }
        if (!passed) break;
      }
      if (passed) out.push(sq.square);
    }
  }
  return out;
}

export function openFileRooks(chess: Chess, color: 'w' | 'b'): Square[] {
  const board = chess.board();
  const out: Square[] = [];
  for (let f = 0; f < 8; f++) {
    const pawnOnFile = board.some((row) => row[f]?.type === 'p');
    if (pawnOnFile) continue;
    for (let r = 0; r < 8; r++) {
      const sq = board[r][f];
      if (sq && sq.color === color && sq.type === 'r') out.push(sq.square);
    }
  }
  return out;
}
