import { Chess, type Square } from 'chess.js';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export interface SideFeatures {
  material: number;
  pawns: number;
  knights: number;
  bishops: number;
  rooks: number;
  queens: number;
  bishopPair: boolean;
  doubledPawns: number;
  isolatedPawns: number;
  passedPawns: number;
  connectedPawns: number;
  advancedPawns: number;
  centerPawns: number;
  developedMinors: number;
  castled: boolean;
  kingShield: number;
  kingOpenFiles: number;
  kingAttackers: number;
  openFileRooks: number;
  semiOpenFileRooks: number;
  seventhRankRooks: number;
  hanging: { square: Square; piece: string; value: number }[];
  mobility: number;
}

export interface PositionFeatures {
  fen: string;
  phase: GamePhase;
  phaseIndex: number; // 0 opening -> 1 endgame
  turn: 'w' | 'b';
  white: SideFeatures;
  black: SideFeatures;
  materialBalance: number;
  centerControl: number;
  tension: number;
}

const FILES = 'abcdefgh';
const CENTER = new Set<Square>(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set<Square>(['c3', 'c4', 'c5', 'c6', 'd3', 'd6', 'e3', 'e6', 'f3', 'f4', 'f5', 'f6']);
const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function isSquareAttackedBy(chess: Chess, square: Square, by: 'w' | 'b'): boolean {
  return chess.isAttacked(square, by);
}

function sideFeatures(chess: Chess, color: 'w' | 'b'): SideFeatures {
  const board = chess.board();
  const enemy = color === 'w' ? 'b' : 'w';
  const pawnsByFile: number[][] = Array.from({ length: 8 }, () => []);
  const pieces: { square: Square; type: string }[] = [];
  const pawnSquares: Square[] = [];

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r][f];
      if (!sq || sq.color !== color) continue;
      pieces.push({ square: sq.square, type: sq.type });
      if (sq.type === 'p') {
        pawnsByFile[f].push(r);
        pawnSquares.push(sq.square);
      }
    }
  }

  const count = (type: string) => pieces.filter((p) => p.type === type).length;

  let doubledPawns = 0, isolatedPawns = 0, passedPawns = 0, connectedPawns = 0, advancedPawns = 0, centerPawns = 0;
  for (let f = 0; f < 8; f++) {
    const rows = pawnsByFile[f];
    if (rows.length > 1) doubledPawns += rows.length - 1;
    if (rows.length > 0) {
      const hasNeighbour = (f > 0 && pawnsByFile[f - 1].length > 0) || (f < 7 && pawnsByFile[f + 1].length > 0);
      if (!hasNeighbour) isolatedPawns += rows.length;
      for (const r of rows) {
        // chess.board() rows run rank 8 -> rank 1, so convert to a rank index (0 = rank 1).
        const rankIdx = 7 - r;
        const sq = `${FILES[f]}${rankIdx + 1}` as Square;
        const adv = color === 'w' ? rankIdx : 7 - rankIdx;
        if (adv >= 4) advancedPawns++;
        if (CENTER.has(sq)) centerPawns++;
        // passed pawn: no enemy pawns on same or adjacent files ahead
        let passed = true;
        for (let ef = Math.max(0, f - 1); ef <= Math.min(7, f + 1); ef++) {
          for (let rr = 0; rr < 8; rr++) {
            if (rr === r) continue;
            const eRankIdx = 7 - rr; // board row -> rank index (0 = rank 1)
            const esq = `${FILES[ef]}${eRankIdx + 1}` as Square;
            const ep = chess.get(esq);
            if (!ep || ep.color !== enemy || ep.type !== 'p') continue;
            const ahead = color === 'w' ? eRankIdx > rankIdx : eRankIdx < rankIdx;
            if (ahead) { passed = false; break; }
          }
          if (!passed) break;
        }
        if (passed) passedPawns++;
        // connected pawn: friendly pawn on adjacent file within 1 rank
        for (let nf = Math.max(0, f - 1); nf <= Math.min(7, f + 1); nf++) {
          if (nf === f) continue;
          if (pawnsByFile[nf].some((nr) => Math.abs(nr - r) <= 1)) { connectedPawns++; break; }
        }
      }
    }
  }

  const startRank = color === 'w' ? 1 : 8;
  const developedMinors = pieces.filter((p) =>
    (p.type === 'n' || p.type === 'b') && Number(p.square[1]) !== startRank).length;

  let kingSquare: Square | null = null;
  for (const p of pieces) if (p.type === 'k') kingSquare = p.square;
  const kf = kingSquare ? FILES.indexOf(kingSquare[0]) : 4;
  const kr = kingSquare ? Number(kingSquare[1]) : (color === 'w' ? 1 : 8);
  const castled = kingSquare !== null && Math.abs(kf - 4) >= 2;

  let kingShield = 0;
  for (let df = -1; df <= 1; df++) {
    const f = kf + df;
    if (f < 0 || f > 7) continue;
    const front = color === 'w' ? kr + 1 : kr - 1;
    const sq = `${FILES[f]}${front}` as Square;
    const p = chess.get(sq);
    if (p && p.color === color && p.type === 'p') kingShield++;
  }

  let kingOpenFiles = 0;
  for (let df = -1; df <= 1; df++) {
    const f = kf + df;
    if (f < 0 || f > 7) continue;
    if (pawnsByFile[f].length === 0) kingOpenFiles++;
  }

  let kingAttackers = 0;
  if (kingSquare) {
    for (let df = -2; df <= 2; df++) {
      for (let dr = -2; dr <= 2; dr++) {
        const f = kf + df, r = kr + dr;
        if (f < 0 || f > 7 || r < 1 || r > 8) continue;
        const sq = `${FILES[f]}${r}` as Square;
        if (isSquareAttackedBy(chess, sq, enemy)) kingAttackers++;
      }
    }
  }

  let openFileRooks = 0, semiOpenFileRooks = 0, seventhRankRooks = 0;
  for (const p of pieces) {
    if (p.type !== 'r') continue;
    const f = FILES.indexOf(p.square[0]);
    if (pawnsByFile[f].length === 0) openFileRooks++;
    else {
      const enemyPawns = board.some((row) => row[f]?.color === enemy && row[f]?.type === 'p');
      if (!enemyPawns) semiOpenFileRooks++;
    }
    if (Number(p.square[1]) === (color === 'w' ? 7 : 2)) seventhRankRooks++;
  }

  const hanging: SideFeatures['hanging'] = [];
  for (const p of pieces) {
    if (p.type === 'k') continue;
    if (!isSquareAttackedBy(chess, p.square, enemy)) continue;
    // defended by own side?
    const defended = isSquareAttackedBy(chess, p.square, color);
    const attackers = chess.attackers(p.square, enemy).length;
    const defenders = chess.attackers(p.square, color).length;
    if (!defended || attackers > defenders) {
      hanging.push({ square: p.square, piece: p.type, value: PIECE_VALUE[p.type] });
    }
  }

  let mobility = 0;
  try {
    const probe = chess.turn() === color
      ? chess
      : new Chess(chess.fen().replace(/ (w|b) \S+ /, ` ${color} - `)); // clear en-passant when flipping the turn
    mobility = probe.moves({ verbose: true }).length;
  } catch { mobility = 0; }

  return {
    material: count('p') + 3 * count('n') + 3 * count('b') + 5 * count('r') + 9 * count('q'),
    pawns: count('p'), knights: count('n'), bishops: count('b'), rooks: count('r'), queens: count('q'),
    bishopPair: count('b') >= 2,
    doubledPawns, isolatedPawns, passedPawns, connectedPawns, advancedPawns, centerPawns,
    developedMinors, castled, kingShield, kingOpenFiles, kingAttackers,
    openFileRooks, semiOpenFileRooks, seventhRankRooks, hanging, mobility,
  };
}

const featuresCache = new Map<string, PositionFeatures>();
const FEATURES_CACHE_LIMIT = 256;

/**
 * Cached feature extraction. The ply argument only affects the phase label
 * through the `ply < 10` opening condition, so the cache key buckets it.
 * Callers must not mutate the returned object (narrator/planner copy arrays
 * before sorting).
 */
export function extractFeatures(fen: string, ply = 0): PositionFeatures {
  const key = `${fen}|${ply < 10 ? 1 : 0}`;
  const hit = featuresCache.get(key);
  if (hit) return hit;
  const feat = extractFeaturesUncached(fen, ply);
  if (featuresCache.size >= FEATURES_CACHE_LIMIT) {
    const oldest = featuresCache.keys().next().value;
    if (oldest) featuresCache.delete(oldest);
  }
  featuresCache.set(key, feat);
  return feat;
}

function extractFeaturesUncached(fen: string, ply = 0): PositionFeatures {
  const chess = new Chess(fen);
  const white = sideFeatures(chess, 'w');
  const black = sideFeatures(chess, 'b');
  // Piece-value based phase: 40 = full non-pawn material, 0 = pure king + pawns.
  const nonPawnMaterial = (white.knights + black.knights) * 3 + (white.bishops + black.bishops) * 3 +
    (white.rooks + black.rooks) * 5 + (white.queens + black.queens) * 9;
  const phaseIndex = Math.max(0, Math.min(1, (40 - nonPawnMaterial) / 40));
  const phase: GamePhase = ply < 10 && nonPawnMaterial >= 34
    ? 'opening'
    : (nonPawnMaterial <= 13 || phaseIndex > 0.72 ? 'endgame' : 'middlegame');

  let centerControl = 0;
  for (const sq of CENTER) {
    if (chess.isAttacked(sq, 'w')) centerControl++;
    if (chess.isAttacked(sq, 'b')) centerControl--;
  }
  let extended = 0;
  for (const sq of EXTENDED_CENTER) {
    if (chess.isAttacked(sq, 'w')) extended++;
    if (chess.isAttacked(sq, 'b')) extended--;
  }

  return {
    fen,
    phase,
    phaseIndex,
    turn: chess.turn(),
    white,
    black,
    materialBalance: white.material - black.material,
    centerControl: centerControl + extended * 0.25,
    tension: white.hanging.length + black.hanging.length,
  };
}

export function phaseOf(ply: number, totalPlies: number): GamePhase {
  if (ply < Math.min(16, Math.max(8, Math.round(totalPlies * 0.25)))) return 'opening';
  if (ply > Math.round(totalPlies * 0.68)) return 'endgame';
  return 'middlegame';
}
