import { Chess, type Square } from 'chess.js';
import { extractFeatures } from './features';
import { diagnoseMove, type Motif } from './motifs';
import { captureSummary, seeCapture, type CaptureIdea } from './see';

export interface TacticFinding {
  key: string;
  side: 'w' | 'b';
  severity: 'winning' | 'equal' | 'losing' | 'info';
  cp: number;
  labelRu: string;
  labelEn: string;
  detailRu: string;
  detailEn: string;
  squares: string[];
}

export interface TacticalReport {
  side: 'w' | 'b';
  findings: TacticFinding[];
  winningCaptures: CaptureIdea[];
  losingCaptures: CaptureIdea[];
  mateInOne: string | null;
  opponentMateThreat: string | null;
}

const PIECE_RU: Record<string, string> = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
const PIECE_EN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const MOTIF_LABEL: Record<string, { ru: string; en: string }> = {
  'motif.fork': { ru: 'Вилка', en: 'Fork' },
  'motif.pin': { ru: 'Связка', en: 'Pin' },
  'motif.skewer': { ru: 'Протыкание', en: 'Skewer' },
  'motif.sacrifice': { ru: 'Жертва', en: 'Sacrifice' },
  'motif.promotion': { ru: 'Превращение', en: 'Promotion' },
  'motif.castle': { ru: 'Рокировка', en: 'Castling' },
};

function withTurn(fen: string, turn: 'w' | 'b'): string {
  const parts = fen.split(' ');
  parts[1] = turn;
  return parts.join(' ');
}

function findMateInOne(chess: Chess): string | null {
  try {
    const mate = chess.moves({ verbose: true }).find((m) => m.san.endsWith('#'));
    return mate?.san ?? null;
  } catch { return null; }
}

function cheapestAttacker(chess: Chess, square: Square, color: 'w' | 'b'): Square | null {
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
  const attackers = chess.attackers(square, color)
    .filter((sq) => chess.get(sq)?.type !== 'k')
    .sort((a, b) => values[chess.get(a)!.type] - values[chess.get(b)!.type]);
  return attackers[0] ?? null;
}

/** Verify tactical ideas with SEE and mate checks, optionally cross-checking a played move. */
export function analyzeTactics(fen: string, played?: { fenBefore: string; fenAfter: string; uci: string; bestUci?: string; loss: number }): TacticalReport {
  const chess = new Chess(fen);
  const side = chess.turn();
  const enemy: 'w' | 'b' = side === 'w' ? 'b' : 'w';
  const summary = captureSummary(chess, side);
  const findings: TacticFinding[] = [];
  const mateInOne = findMateInOne(chess);
  const opponentMateThreat = findMateInOne(new Chess(withTurn(fen, enemy)));
  const sideRu = side === 'w' ? 'белые' : 'чёрные';
  const sideEn = side === 'w' ? 'White' : 'Black';

  if (mateInOne) {
    findings.push({
      key: 'tactic.mateInOne', side, severity: 'winning', cp: 10000,
      labelRu: 'Мат в один ход', labelEn: 'Mate in one',
      detailRu: `${sideRu} могут объявить мат ходом ${mateInOne}.`,
      detailEn: `${sideEn} have mate in one with ${mateInOne}.`,
      squares: [],
    });
  }
  if (opponentMateThreat) {
    findings.push({
      key: 'tactic.opponentMate', side: enemy, severity: 'losing', cp: -10000,
      labelRu: 'Угроза мата', labelEn: 'Mate threat',
      detailRu: `Если передать ход, ${enemy === 'w' ? 'белые' : 'чёрные'} объявят мат: ${opponentMateThreat}.`,
      detailEn: `If we pass, ${enemy === 'w' ? 'White' : 'Black'} deliver mate with ${opponentMateThreat}.`,
      squares: [],
    });
  }

  for (const c of summary.winning.slice(0, 2)) {
    findings.push({
      key: 'tactic.winningCapture', side, severity: 'winning', cp: c.see,
      labelRu: 'Выгодное взятие', labelEn: 'Winning capture',
      detailRu: `${c.from}→${c.to}: ${PIECE_RU[c.attacker]} берёт ${PIECE_RU[c.victim]}, чистый выигрыш ${(c.see / 100).toFixed(1)} пешки по SEE.`,
      detailEn: `${c.from}→${c.to}: ${PIECE_EN[c.attacker]} takes ${PIECE_EN[c.victim]}, net ${(c.see / 100).toFixed(1)} pawns by SEE.`,
      squares: [c.from, c.to],
    });
  }
  for (const c of summary.losing.slice(0, 2)) {
    findings.push({
      key: 'tactic.badCapture', side, severity: 'losing', cp: c.see,
      labelRu: 'Невыгодное взятие', labelEn: 'Losing capture',
      detailRu: `${c.from}→${c.to}: размен завершится потерей ${(Math.abs(c.see) / 100).toFixed(1)} пешки по SEE.`,
      detailEn: `${c.from}→${c.to}: the exchange loses ${(Math.abs(c.see) / 100).toFixed(1)} pawns by SEE.`,
      squares: [c.from, c.to],
    });
  }

  // Hanging pieces verified by SEE (cheapest attacker)
  const feat = extractFeatures(fen, 0);
  const hanging = [...feat.white.hanging, ...feat.black.hanging]
    .sort((a, b) => b.value - a.value)[0];
  if (hanging) {
    const defender = chess.get(hanging.square)?.color ?? enemy;
    const from = cheapestAttacker(chess, hanging.square, enemy);
    const see = from ? seeCapture(chess, from, hanging.square) : 0;
    if (see >= 80) {
      findings.push({
        key: 'tactic.hanging', side: enemy, severity: 'winning', cp: see,
        labelRu: 'Подставка под удар', labelEn: 'Hanging piece',
        detailRu: `${defender === 'w' ? 'Белая' : 'Чёрная'} ${PIECE_RU[hanging.piece] ?? 'фигура'} на ${hanging.square} может быть взята с выгодой (${(see / 100).toFixed(1)} пешки).`,
        detailEn: `The ${defender === 'w' ? 'white' : 'black'} ${PIECE_EN[hanging.piece] ?? 'piece'} on ${hanging.square} can be won (${(see / 100).toFixed(1)} pawns).`,
        squares: [hanging.square, ...(from ? [from] : [])],
      });
    }
  }

  // Cross-check tactical motifs of the played move against the engine's verdict
  if (played) {
    let playedMotifs: Motif[] = [];
    try {
      playedMotifs = diagnoseMove(new Chess(played.fenBefore), new Chess(played.fenAfter), played.uci, played.bestUci).played;
    } catch { /* ignore invalid position */ }
    const confirmed = played.bestUci === played.uci && played.loss <= 30;
    for (const m of playedMotifs) {
      const label = MOTIF_LABEL[m.key];
      if (!label) continue;
      findings.push({
        key: `tactic.played.${m.key}`, side: enemy,
        severity: confirmed ? 'winning' : (played.loss > 120 ? 'losing' : 'info'),
        cp: confirmed ? 120 : -played.loss,
        labelRu: label.ru, labelEn: label.en,
        detailRu: confirmed
          ? `Ход создал ${label.ru.toLowerCase()}${m.square ? ` на ${m.square}` : ''}; движок подтверждает идею как сильнейшую.`
          : `Идея ${label.ru.toLowerCase()}${m.square ? ` на ${m.square}` : ''} присутствует, но движок находит более сильное продолжение (потеря ${(played.loss / 100).toFixed(1)} пешки).`,
        detailEn: confirmed
          ? `The move creates a ${label.en.toLowerCase()}${m.square ? ` on ${m.square}` : ''}; the engine confirms it as best.`
          : `A ${label.en.toLowerCase()}${m.square ? ` on ${m.square}` : ''} appears, but the engine prefers another move (loss ${(played.loss / 100).toFixed(1)} pawns).`,
        squares: m.square ? [m.square] : [],
      });
    }
  }

  const rank = { winning: 0, losing: 1, info: 2, equal: 3 };
  findings.sort((a, b) => rank[a.severity] - rank[b.severity] || Math.abs(b.cp) - Math.abs(a.cp));
  return {
    side, findings: findings.slice(0, 8),
    winningCaptures: summary.winning, losingCaptures: summary.losing,
    mateInOne, opponentMateThreat,
  };
}
