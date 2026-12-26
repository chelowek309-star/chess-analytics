import type { Language } from '@/types';
import type { PositionFeatures, SideFeatures } from './features';
import type { Motif } from './motifs';

export interface Plan {
  goals: string[];
  focusSquares: string[];
  summary: string;
}

const PIECE_RU: Record<string, string> = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
const PIECE_EN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

function sideOf(features: PositionFeatures, color: 'w' | 'b'): SideFeatures {
  return color === 'w' ? features.white : features.black;
}

/** Strategic plan distilled from concrete position features, not from a language model. */
export function buildPlan(features: PositionFeatures, color: 'w' | 'b', language: Language, motifs: Motif[] = []): Plan {
  const me = sideOf(features, color);
  const them = sideOf(features, color === 'w' ? 'b' : 'w');
  const ru = language === 'ru';
  const goals: string[] = [];
  const focus: string[] = [];

  if (me.hanging.length) {
    const h = me.hanging[0];
    goals.push(ru
      ? `Защитить ${PIECE_RU[h.piece] ?? 'фигуру'} на ${h.square}: она под боем без достаточной защиты.`
      : `Protect the ${PIECE_EN[h.piece] ?? 'piece'} on ${h.square}: it is attacked without enough defence.`);
    focus.push(h.square);
  }

  const enemyHang = them.hanging.sort((a, b) => b.value - a.value)[0];
  if (enemyHang) {
    goals.push(ru
      ? `Забрать или принудить защитить ${PIECE_RU[enemyHang.piece] ?? 'фигуру'} на ${enemyHang.square}.`
      : `Win or force the defence of the ${PIECE_EN[enemyHang.piece] ?? 'piece'} on ${enemyHang.square}.`);
    focus.push(enemyHang.square);
  }

  if (features.phase === 'opening') {
    if (me.developedMinors < 3) {
      goals.push(ru ? 'Завершить развитие лёгких фигур и не задерживать короля в центре.' : 'Finish developing the minor pieces and get the king to safety.');
    }
    if (!me.castled && features.phaseIndex < 0.35) {
      goals.push(ru ? 'Сделать рокировку и ввести ладьи в игру.' : 'Castle and connect the rooks.');
    }
    if (me.centerPawns < 1 && me.pawns >= 7) {
      goals.push(ru ? 'Закрепиться в центре пешками, не отдавая d4/e4 (d5/e5) без компенсации.' : 'Stake a claim in the centre with pawns, without conceding d4/e4 (d5/e5).');
    }
  }

  if (me.openFileRooks > 0 || me.semiOpenFileRooks > 0) {
    goals.push(ru ? 'Удвоить ладьи на открытой линии и проникнуть на 7-й ряд.' : 'Doubling rooks on the open file and invade the seventh rank.');
  } else if (features.phase === 'middlegame' && me.rooks > 0) {
    goals.push(ru ? 'Вскрыть линию для ладей, чтобы подключить их к атаке.' : 'Open a file for the rooks to join the play.');
  }

  if (me.passedPawns > 0) {
    goals.push(ru ? 'Продвинуть проходную пешку и поддержать её фигурами.' : 'Push the passed pawn with piece support.');
  }
  if (me.doubledPawns > 0) {
    goals.push(ru ? 'Избежать образования новых сдвоенных пешек и разменять слабую пару.' : 'Avoid new doubled pawns and trade off the weak pair.');
  }
  if (me.isolatedPawns > 0 && features.phase !== 'opening') {
    goals.push(ru ? 'Не отстаивать изолированную пешку ценой пассивности фигур.' : 'Do not tie passive pieces to defending an isolated pawn.');
  }
  if (me.bishopPair && features.phaseIndex > 0.2) {
    goals.push(ru ? 'Сохранить пару слонов: на открытой доске она даёт долгую инициативу.' : 'Keep the bishop pair: it brings lasting initiative on an open board.');
  }
  if (them.kingShield <= 1 && features.phase !== 'endgame') {
    goals.push(ru ? 'Усилить давление на ослабленного короля соперника.' : 'Increase pressure on the opponent’s exposed king.');
  }
  if (me.kingShield <= 1 && features.phase !== 'endgame') {
    goals.push(ru ? 'Укрепить пешечный щит собственного короля.' : 'Repair the pawn shield around your own king.');
  }
  if (me.seventhRankRooks > 0) {
    goals.push(ru ? 'Использовать ладью на 7-м ряду против пешек и короля.' : 'Use the seventh-rank rook against enemy pawns and king.');
  }

  for (const m of motifs) {
    if (m.side !== color) continue;
    if (m.key === 'motif.fork' && m.square) {
      goals.push(ru ? `Искать вилку с поля ${m.square}.` : `Look for a fork from ${m.square}.`);
      focus.push(m.square);
    }
    if (m.key === 'motif.pin' && m.square) {
      goals.push(ru ? `Использовать связку фигуры на ${m.square}.` : `Exploit the pin on ${m.square}.`);
      focus.push(m.square);
    }
  }

  // Keep top 3 most specific goals, avoid duplicate text
  const unique = [...new Set(goals)].slice(0, 3);
  if (unique.length === 0) {
    unique.push(ru
      ? 'Улучшить худшую фигуру и сохранить равновесие материала.'
      : 'Improve your worst piece and maintain material balance.');
  }
  const summary = unique[0];
  return { goals: unique, focusSquares: [...new Set(focus)].slice(0, 3), summary };
}
