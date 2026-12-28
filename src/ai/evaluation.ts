import { Chess, type Square } from 'chess.js';
import { extractFeatures, type GamePhase } from './features';
import { PIECE_CP } from './see';

export interface PositionFactor {
  key: string;
  side: 'w' | 'b';
  cp: number; // signed contribution to White's score
  labelRu: string;
  labelEn: string;
  detailRu: string;
  detailEn: string;
  squares: string[];
}

export interface PositionalAssessment {
  phase: GamePhase;
  scoreCp: number;
  factors: PositionFactor[];
  focusSquares: string[];
  summaryRu: string;
  summaryEn: string;
}

type Color = 'w' | 'b';
const FILES = 'abcdefgh';
const flip = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const sign = (c: Color) => (c === 'w' ? 1 : -1);
const rankOf = (sq: Square) => Number(sq[1]);
const fileOf = (sq: Square) => FILES.indexOf(sq[0]);
const sqAt = (file: number, rank: number): Square => `${FILES[file]}${rank}` as Square;
const isLight = (sq: Square) => (fileOf(sq) + rankOf(sq)) % 2 === 0;

interface SideData {
  pawns: Square[];
  knights: Square[];
  bishops: Square[];
  rooks: Square[];
  queens: Square[];
  king: Square;
}

function collect(chess: Chess, color: Color): SideData {
  const d: SideData = { pawns: [], knights: [], bishops: [], rooks: [], queens: [], king: 'e1' };
  for (let r = 1; r <= 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = sqAt(f, r);
      const p = chess.get(sq);
      if (!p || p.color !== color) continue;
      if (p.type === 'p') d.pawns.push(sq);
      else if (p.type === 'n') d.knights.push(sq);
      else if (p.type === 'b') d.bishops.push(sq);
      else if (p.type === 'r') d.rooks.push(sq);
      else if (p.type === 'q') d.queens.push(sq);
      else if (p.type === 'k') d.king = sq;
    }
  }
  return d;
}

function pushFactor(
  out: PositionFactor[],
  side: Color,
  key: string,
  cp: number,
  labelRu: string,
  labelEn: string,
  detailRu: string,
  detailEn: string,
  squares: string[],
) {
  if (cp === 0) return;
  out.push({
    key, side, cp: cp * sign(side), labelRu, labelEn, detailRu, detailEn, squares: [...new Set(squares)].slice(0, 4),
  });
}

function pawnStructure(chess: Chess, me: SideData, them: SideData, color: Color, phase: GamePhase, out: PositionFactor[]) {
  const byFile: number[][] = Array.from({ length: 8 }, () => []);
  for (const sq of me.pawns) byFile[fileOf(sq)].push(rankOf(sq));
  for (const f of byFile) f.sort((a, b) => a - b);

  // Pawn islands
  let islands = 0;
  for (let f = 0; f < 8; f++) {
    if (byFile[f].length === 0 || (f > 0 && byFile[f - 1].length === 0)) islands++;
  }
  if (islands >= 3) {
    pushFactor(out, flip(color), 'pawnIslands', (islands - 2) * 18,
      'Пешечные острова', 'Pawn islands',
      `У ${color === 'w' ? 'белых' : 'чёрных'} ${islands} пешечные группы — слабости труднее защищать.`,
      `${color === 'w' ? 'White' : 'Black'} have ${islands} pawn islands — weaknesses are harder to defend.`,
      me.pawns.slice(0, 3));
  }

  // Backward pawns: no friendly pawn on adjacent files ahead, and square in front attacked by enemy pawn
  const backward: Square[] = [];
  for (const sq of me.pawns) {
    const f = fileOf(sq), r = rankOf(sq);
    const dir = color === 'w' ? 1 : -1;
    const ahead = byFile[f].some((x) => (x - r) * dir > 0);
    if (ahead) continue;
    const neighbourAhead = (f > 0 && byFile[f - 1].some((x) => (x - r) * dir > 0))
      || (f < 7 && byFile[f + 1].some((x) => (x - r) * dir > 0));
    const front = sqAt(f, r + dir);
    if (!neighbourAhead && front && chess.isAttacked(front, flip(color))) backward.push(sq);
  }
  if (backward.length) {
    pushFactor(out, flip(color), 'backwardPawns', backward.length * 22,
      'Отсталые пешки', 'Backward pawns',
      `Отсталая пешка на ${backward[0]} не может продвинуться без потери.`,
      `The backward pawn on ${backward[0]} cannot advance safely.`,
      backward);
  }

  // Passed pawns with rank-dependent bonus
  const enemyFiles = new Set(them.pawns.map(fileOf));
  const passed = me.pawns.filter((sq) => {
    const f = fileOf(sq), r = rankOf(sq);
    const dir = color === 'w' ? 1 : -1;
    for (let df = -1; df <= 1; df++) {
      const nf = f + df;
      if (nf < 0 || nf > 7) continue;
      if (them.pawns.some((e) => fileOf(e) === nf && (rankOf(e) - r) * dir > 0)) return false;
    }
    return enemyFiles.size >= 0;
  });
  if (passed.length) {
    let bonus = 0;
    let topSq = passed[0];
    let topRank = 0;
    for (const sq of passed) {
      const advanced = color === 'w' ? rankOf(sq) : 9 - rankOf(sq);
      const protectedPawn = chess.isAttacked(sq, color);
      bonus += 14 + advanced * advanced * 6 + (protectedPawn ? 22 : 0);
      if (advanced > topRank) { topRank = advanced; topSq = sq; }
    }
    pushFactor(out, color, 'passedPawns', bonus,
      'Проходные пешки', 'Passed pawns',
      `Проходная на ${topSq} (${topRank}-й ряд) — реальный кандидат на превращение.`,
      `A passed pawn on ${topSq} (rank ${topRank}) is a genuine promotion candidate.`,
      passed);
  }

  // Pawn majority on kingside / queenside
  const myWing = me.pawns.filter((sq) => fileOf(sq) >= 4).length;
  const theirWing = them.pawns.filter((sq) => fileOf(sq) >= 4).length;
  if (phase === 'endgame' && Math.abs(myWing - theirWing) >= 2) {
    const side = myWing > theirWing ? color : flip(color);
    pushFactor(out, side, 'pawnMajority', Math.abs(myWing - theirWing) * 28,
      'Пешечное большинство', 'Pawn majority',
      `Большинство на королевском фланге (+${Math.abs(myWing - theirWing)} пешки) создаёт проходную в эндшпиле.`,
      `A +${Math.abs(myWing - theirWing)} pawn majority on the kingside creates a passed pawn in the endgame.`,
      side === color ? me.pawns.filter((sq) => fileOf(sq) >= 4) : them.pawns.filter((sq) => fileOf(sq) >= 4));
  }
}

function kingSafety(chess: Chess, me: SideData, them: SideData, color: Color, phase: GamePhase, out: PositionFactor[]) {
  if (phase === 'endgame') {
    const dist = Math.abs(fileOf(me.king) - 3.5) + Math.abs(rankOf(me.king) - 4.5);
    const theirDist = Math.abs(fileOf(them.king) - 3.5) + Math.abs(rankOf(them.king) - 4.5);
    if (Math.abs(dist - theirDist) >= 1) {
      const better = dist < theirDist ? color : flip(color);
      pushFactor(out, better, 'kingActivity', Math.abs(dist - theirDist) * 32,
        'Активность короля', 'King activity',
        `Король ${better === 'w' ? 'белых' : 'чёрных'} ближе к центру (${better === 'w' ? me.king : them.king}) — в эндшпиле это фигура.`,
        `The ${better === 'w' ? 'White' : 'Black'} king is closer to the centre (${better === 'w' ? me.king : them.king}) — a key endgame asset.`,
        [better === 'w' ? me.king : them.king]);
    }
    return;
  }
  const kf = fileOf(me.king), kr = rankOf(me.king);
  const dir = color === 'w' ? 1 : -1;
  let shield = 0;
  let openNear = 0;
  for (let df = -1; df <= 1; df++) {
    const f = kf + df;
    if (f < 0 || f > 7) { openNear++; continue; }
    const front = me.pawns.find((sq) => fileOf(sq) === f && (rankOf(sq) - kr) * dir > 0);
    if (!front) openNear++;
    else if ((rankOf(front) - kr) * dir <= 2) shield++;
  }
  if (openNear >= 2) {
    pushFactor(out, flip(color), 'kingShelter', openNear * 26,
      'Ослабленный щит короля', 'Weakened king shelter',
      `У короля на ${me.king} открыто ${openNear} линии рядом — мишень для атаки.`,
      `The king on ${me.king} has ${openNear} exposed adjacent files — an attacking target.`,
      [me.king]);
  } else if (shield >= 2) {
    pushFactor(out, color, 'kingShelter', shield * 10,
      'Надёжный щит короля', 'Solid king shelter',
      `Пешечный щит вокруг ${me.king} ограничено ${shield} пешками.`,
      `The pawn shield around ${me.king} holds ${shield} pawns.`,
      [me.king]);
  }

  // Attack units: enemy heavy/minor pieces aimed at king zone
  let attackers = 0;
  const zone: Square[] = [];
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    const f = kf + df, r = kr + dr;
    if (f >= 0 && f < 8 && r >= 1 && r <= 8) zone.push(sqAt(f, r));
  }
  for (const sq of zone) {
    if (chess.isAttacked(sq, flip(color))) attackers++;
  }
  if (attackers >= 3) {
    pushFactor(out, flip(color), 'kingAttack', (attackers - 2) * 16,
      'Давление на короля', 'King pressure',
      `${attackers} полей в зоне короля ${me.king} под боем — атака назревает.`,
      `${attackers} squares around the king on ${me.king} are attacked — an attack is building.`,
      zone.filter((sq) => chess.isAttacked(sq, flip(color))));
  }
}

function pieceActivity(chess: Chess, me: SideData, them: SideData, color: Color, out: PositionFactor[]) {
  if (me.bishops.length >= 2) {
    pushFactor(out, color, 'bishopPair', 34,
      'Пара слонов', 'Bishop pair',
      'Два слона контролируют оба цвета и усиливают давление на открытой доске.',
      'Two bishops cover both colours and gain value on an open board.',
      me.bishops);
  }
  // Bad bishop: many friendly centre pawns on the bishop's colour
  for (const bsq of me.bishops) {
    const sameColor = me.pawns.filter((p) => isLight(p) === isLight(bsq) && fileOf(p) >= 2 && fileOf(p) <= 5).length;
    if (sameColor >= 3) {
      pushFactor(out, flip(color), 'badBishop', (sameColor - 2) * 15,
        'Плохой слон', 'Bad bishop',
        `Слон на ${bsq} упирается в собственные пешки того же цвета.`,
        `The bishop on ${bsq} is restricted by friendly pawns on the same colour.`,
        [bsq]);
      break;
    }
  }
  // Knight outpost: defended by pawn, no enemy pawn can attack it
  for (const nsq of me.knights) {
    const r = rankOf(nsq), f = fileOf(nsq);
    const advanced = color === 'w' ? r : 9 - r;
    if (advanced < 4 || !chess.isAttacked(nsq, color)) continue;
    const dir = color === 'w' ? 1 : -1;
    const canBeChased = [-1, 1].some((df) => them.pawns.some((p) =>
      fileOf(p) === f + df && (rankOf(p) - r) * dir > 0));
    if (!canBeChased) {
      pushFactor(out, color, 'outpost', 36,
        'Конь на аванпосте', 'Knight outpost',
        `Конь на ${nsq} защищён пешкой и не может быть прогнан вражечной пешкой.`,
        `The knight on ${nsq} is pawn-protected and cannot be driven away by a pawn.`,
        [nsq]);
      break;
    }
  }
  // Rooks on open / semi-open files and 7th rank
  for (const rsq of me.rooks) {
    const f = fileOf(rsq);
    const ownPawn = me.pawns.some((p) => fileOf(p) === f);
    const enemyPawn = them.pawns.some((p) => fileOf(p) === f);
    if (!ownPawn && !enemyPawn) {
      pushFactor(out, color, 'openFileRook', 30,
        'Ладья на открытой линии', 'Rook on an open file',
        `Ладья на ${rsq} стоит на полностью открытой линии.`,
        `The rook on ${rsq} occupies a fully open file.`,
        [rsq]);
      break;
    }
  }
  if (me.rooks.some((sq) => rankOf(sq) === (color === 'w' ? 7 : 2))) {
    const r7 = me.rooks.find((sq) => rankOf(sq) === (color === 'w' ? 7 : 2))!;
    pushFactor(out, color, 'seventhRank', 40,
      'Ладья на 7-м ряду', 'Rook on the seventh rank',
      `Ладья на ${r7} атакует пешки и отрезает короля соперника.`,
      `The rook on ${r7} hits enemy pawns and confines the opposing king.`,
      [r7]);
  }
  // Mobility differential
  const feat = extractFeatures(chess.fen(), 0);
  const mine = color === 'w' ? feat.white.mobility : feat.black.mobility;
  const theirs = color === 'w' ? feat.black.mobility : feat.white.mobility;
  if (Math.abs(mine - theirs) >= 6) {
    const better = mine > theirs ? color : flip(color);
    pushFactor(out, better, 'mobility', Math.min(Math.abs(mine - theirs) * 3, 60),
      'Подвижность фигур', 'Piece mobility',
      `Разница в подвижности: ${Math.abs(mine - theirs)} ходов в пользу ${better === 'w' ? 'белых' : 'чёрных'}.`,
      `Mobility edge of ${Math.abs(mine - theirs)} legal moves for ${better === 'w' ? 'White' : 'Black'}.`,
      []);
  }
}

/** Explainable factor model of a position, independent of Stockfish's centipawn output. */
export function assessPosition(fen: string, ply?: number): PositionalAssessment {
  const chess = new Chess(fen);
  const parts = fen.split(' ');
  const approxPly = ply ?? ((Number(parts[5] ?? 1) - 1) * 2 + (parts[1] === 'b' ? 1 : 0));
  const feat = extractFeatures(fen, approxPly);
  const factors: PositionFactor[] = [];
  const white = collect(chess, 'w');
  const black = collect(chess, 'b');
  for (const color of ['w', 'b'] as Color[]) {
    const me = color === 'w' ? white : black;
    const them = color === 'w' ? black : white;
    pawnStructure(chess, me, them, color, feat.phase, factors);
    kingSafety(chess, me, them, color, feat.phase, factors);
    pieceActivity(chess, me, them, color, factors);
  }
  // Merge repeated factors of the same key/side (keep strongest)
  const merged = new Map<string, PositionFactor>();
  for (const f of factors) {
    const k = `${f.side}|${f.key}`;
    const prev = merged.get(k);
    if (!prev || Math.abs(f.cp) > Math.abs(prev.cp)) merged.set(k, f);
  }
  const ranked = [...merged.values()].sort((a, b) => Math.abs(b.cp) - Math.abs(a.cp)).slice(0, 6);
  const scoreCp = ranked.reduce((sum, f) => sum + f.cp, 0);
  const top = ranked[0];
  const ruLeader = scoreCp >= 0 ? 'белые' : 'чёрные';
  const enLeader = scoreCp >= 0 ? 'White' : 'Black';
  return {
    phase: feat.phase,
    scoreCp,
    factors: ranked,
    focusSquares: ranked.flatMap((f) => f.squares).slice(0, 5),
    summaryRu: top
      ? `Ключевой фактор: ${top.labelRu.toLowerCase()} (${ruLeader}).`
      : 'Позиция без выраженных структурных перевесов.',
    summaryEn: top
      ? `Key factor: ${top.labelEn.toLowerCase()} (${enLeader}).`
      : 'No pronounced structural imbalance.',
  };
}

export function factorScoreLabel(cp: number): string {
  const signChar = cp > 0 ? '+' : '−';
  return `${signChar}${(Math.abs(cp) / 100).toFixed(1)}`;
}

export const MATERIAL_CP = PIECE_CP;
