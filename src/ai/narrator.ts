import { Chess } from 'chess.js';
import type { Language, MoveEvaluation } from '@/types';
import { extractFeatures } from './features';
import { diagnoseMove, type Motif } from './motifs';
import { buildPlan } from './planner';

export interface MoveNarration {
  /** Rich explanation of what happened, including tactical/strategic motifs */
  whatHappened: string;
  /** Short plan for the side to move after this ply */
  plan: string;
  /** Motif chips for the UI */
  tags: string[];
}

const MOTIF_TEXT: Record<string, { ru: string; en: string }> = {
  'motif.fork': { ru: 'вилка', en: 'fork' },
  'motif.pin': { ru: 'связка', en: 'pin' },
  'motif.skewer': { ru: 'протыкание', en: 'skewer' },
  'motif.sacrifice': { ru: 'жертва', en: 'sacrifice' },
  'motif.promotion': { ru: 'превращение пешки', en: 'pawn promotion' },
  'motif.castle': { ru: 'рокировка', en: 'castling' },
  'motif.passedPawn': { ru: 'проходная пешка', en: 'passed pawn' },
  'motif.openFile': { ru: 'ладья на открытой линии', en: 'rook on an open file' },
  'motif.enemyHanging': { ru: 'подставка соперника', en: 'hanging enemy piece' },
  'motif.ownHanging': { ru: 'собственная подставка', en: 'hanging own piece' },
};

const PIECE_RU: Record<string, string> = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
const PIECE_EN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export function narrateMove(evaluation: MoveEvaluation, language: Language, baseText?: string): MoveNarration {
  const ru = language === 'ru';
  let before: Chess, after: Chess;
  try {
    before = new Chess(evaluation.fenBefore);
    after = new Chess(evaluation.fenAfter);
  } catch {
    return { whatHappened: baseText ?? '', plan: '', tags: [] };
  }

  const mover = before.turn();
  const afterMe = mover; // side that just moved
  const nextSide = after.turn();
  const { played, strategic } = diagnoseMove(before, after, evaluation.uci, evaluation.bestMove);
  const features = extractFeatures(evaluation.fenAfter, evaluation.ply + 1);
  const plan = buildPlan(features, nextSide, language, strategic);

  const sentences: string[] = [];
  const tags: string[] = [];

  for (const m of played) {
    const label = MOTIF_TEXT[m.key];
    if (label) tags.push(ru ? label.ru : label.en);
    if (m.key === 'motif.fork' && m.square) {
      sentences.push(ru
        ? `Фигура с ${m.square} создаёт вилку на ${m.target}.`
        : `The piece on ${m.square} delivers a fork on ${m.target}.`);
    } else if (m.key === 'motif.pin' && m.square) {
      sentences.push(ru
        ? `Возникает связка на ${m.square} ${m.target ? `против ${m.target}` : ''}.`
        : `A pin appears on ${m.square}${m.target ? ` against ${m.target}` : ''}.`);
    } else if (m.key === 'motif.skewer' && m.square) {
      sentences.push(ru
        ? `Удар на ${m.square} протыкает линию до ${targetLabel(m.target, ru)}.`
        : `The strike on ${m.square} skewer-attacks through to ${targetLabel(m.target, ru)}.`);
    } else if (m.key === 'motif.sacrifice') {
      sentences.push(ru
        ? 'Ход жертвует материал ради инициативы или вскрытия линий.'
        : 'The move sacrifices material for initiative or to open lines.');
    } else if (m.key === 'motif.promotion' && m.square) {
      sentences.push(ru ? `Пешка на ${m.square} превращается в фигуру.` : `The pawn on ${m.square} promotes.`);
    } else if (m.key === 'motif.castle') {
      sentences.push(ru ? 'Рокировка уводит короля в безопасность и включает ладью.' : 'Castling secures the king and activates a rook.');
    }
  }

  const me = afterMe === 'w' ? features.white : features.black;
  const them = afterMe === 'w' ? features.black : features.white;
  const ownHang = me.hanging[0];
  const enemyHang = them.hanging.sort((a, b) => b.value - a.value)[0];

  if (evaluation.quality === 'blunder' || evaluation.quality === 'mistake') {
    if (ownHang) {
      sentences.push(ru
        ? `После хода ${PIECE_RU[ownHang.piece] ?? 'фигура'} на ${ownHang.square} остаётся под боем.`
        : `After the move, the ${PIECE_EN[ownHang.piece] ?? 'piece'} on ${ownHang.square} is left hanging.`);
      tags.push(ru ? 'подставка' : 'hanging piece');
    }
    if (me.kingShield <= 1 && features.phase !== 'endgame') {
      sentences.push(ru
        ? 'Пешечный щит короля ослаблен, что даёт сопернику цель для атаки.'
        : 'The king’s pawn shield is weakened, giving the opponent an attacking target.');
    }
  }

  if (evaluation.quality === 'brilliant' || evaluation.quality === 'great') {
    if (enemyHang) {
      sentences.push(ru
        ? `Создана угроза ${PIECE_RU[enemyHang.piece] ?? 'фигуре'} на ${enemyHang.square}.`
        : `Threatens the ${PIECE_EN[enemyHang.piece] ?? 'piece'} on ${enemyHang.square}.`);
    }
    if (me.mobility > them.mobility + 6) {
      sentences.push(ru ? 'Подвижность фигур резко выросла, соперник ограничен в защите.' : 'Piece mobility jumps and the opponent is tied down.');
    }
  }

  const strategicMotif = strategic[0];
  if (sentences.length === 0 && strategicMotif) {
    const s = MOTIF_TEXT[strategicMotif.key];
    if (s) tags.push(ru ? s.ru : s.en);
    if (strategicMotif.key === 'motif.passedPawn' && strategicMotif.square) {
      sentences.push(ru
        ? `Появилась проходная пешка на ${strategicMotif.square} — долгосрочный актив.`
        : `A passed pawn on ${strategicMotif.square} creates a long-term asset.`);
    } else if (strategicMotif.key === 'motif.openFile' && strategicMotif.square) {
      sentences.push(ru
        ? `Ладья на ${strategicMotif.square} занимает открытую линию.`
        : `The rook on ${strategicMotif.square} occupies an open file.`);
    }
  }

  // Append factual change in material balance when significant
  const beforeFeatures = extractFeatures(evaluation.fenBefore, evaluation.ply);
  const swing = features.materialBalance - beforeFeatures.materialBalance;
  if (Math.abs(swing) >= 1) {
    const who = swing > 0 ? (ru ? 'белые' : 'White') : (ru ? 'чёрные' : 'Black');
    sentences.push(ru
      ? `Материальный баланс сместился на ${Math.abs(swing)} в пользу ${who}.`
      : `Material balance shifts by ${Math.abs(swing)} in ${who}’s favour.`);
  }

  const whatHappened = sentences.length
    ? [...new Set(sentences)].join(' ')
    : (baseText ?? (ru
      ? 'Позиционное улучшение без немедленной тактической угрозы.'
      : 'A positional improvement with no immediate tactical threat.'));

  return { whatHappened, plan: plan.summary, tags: [...new Set(tags)].slice(0, 3) };
}

function targetLabel(target: string | undefined, ru: boolean): string {
  if (!target) return ru ? 'дальней фигуры' : 'a piece behind';
  return target;
}

export function collectMotifs(evaluation: MoveEvaluation): Motif[] {
  try {
    return diagnoseMove(new Chess(evaluation.fenBefore), new Chess(evaluation.fenAfter), evaluation.uci, evaluation.bestMove).played;
  } catch {
    return [];
  }
}
