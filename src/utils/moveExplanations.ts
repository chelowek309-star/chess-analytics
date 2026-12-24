import type { Language, MoveEvaluation } from '@/types';

const PIECE_RU: Record<string, string> = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь' };
const PIECE_EN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

const QUALITY_LABEL: Record<string, { ru: string; en: string; icon: string }> = {
  brilliant: { ru: 'Блестящий', en: 'Brilliant', icon: '💎' },
  great: { ru: 'Отличный', en: 'Great', icon: '🌟' },
  best: { ru: 'Лучший', en: 'Best', icon: '✅' },
  good: { ru: 'Хороший', en: 'Good', icon: '👍' },
  book: { ru: 'Теория', en: 'Book', icon: '📖' },
  inaccuracy: { ru: 'Неточность', en: 'Inaccuracy', icon: '⚠️' },
  mistake: { ru: 'Ошибка', en: 'Mistake', icon: '❌' },
  blunder: { ru: 'Зевок', en: 'Blunder', icon: '💀' },
  forced: { ru: 'Вынужденный', en: 'Forced', icon: '🔒' },
};

export function qualityInfo(quality: string, language: Language) {
  const info = QUALITY_LABEL[quality] ?? QUALITY_LABEL.good;
  return { label: language === 'ru' ? info.ru : info.en, icon: info.icon };
}

export function explainMove(evaluation: MoveEvaluation, language: Language): string {
  const p = evaluation.reasonParams ?? {};
  const piece = language === 'ru'
    ? (PIECE_RU[String(p.piece)] ?? 'фигура')
    : (PIECE_EN[String(p.piece)] ?? 'piece');
  const square = String(p.square ?? '');
  const pawns = String(p.pawns ?? '0.0');
  const bestSan = evaluation.bestSan ? ` (${language === 'ru' ? 'лучше' : 'better'} ${evaluation.bestSan})` : '';

  const ru: Record<string, string> = {
    'reason.mate': 'Мат! Партия завершена.',
    'reason.forced': 'Единственный легальный ход в этой позиции.',
    'reason.missedMate': `Упущена возможность поставить мат${bestSan}.`,
    'reason.allowsMate': `Ход позволяет сопернику объявить мат${bestSan}.`,
    'reason.hanging': `Фигура на ${square} (${piece}) остаётся под боем без защиты${bestSan}.`,
    'reason.bigLoss': `Серьёзная потеря позиции: оценка ухудшилась примерно на ${pawns} пешки${bestSan}.`,
    'reason.loss': `Позиция ухудшилась примерно на ${pawns} пешки${bestSan}.`,
    'reason.inaccuracy': `Неточность: упущена более сильная идея, оценка просела на ${pawns} пешки${bestSan}.`,
    'reason.brilliant': 'Жертва, которая оправдана тактически: инициатива и атака компенсируют материал.',
    'reason.book': 'Ход соответствует дебютной теории и сохраняет равновесие.',
    'reason.check': 'Шах с темпом: соперник вынужден отвечать, инициатива на вашей стороне.',
    'reason.best': 'Лучший ход по решению Stockfish: сохраняет или улучшает оценку.',
    'reason.great': 'Сильный ход, почти не уступающий лучшему продолжению.',
    'reason.good': 'Солидный ход, сохраняющий хорошую позицию.',
  };
  const en: Record<string, string> = {
    'reason.mate': 'Checkmate! The game is over.',
    'reason.forced': 'The only legal move in this position.',
    'reason.missedMate': `Missed a forced mate${bestSan}.`,
    'reason.allowsMate': `This move allows the opponent to deliver mate${bestSan}.`,
    'reason.hanging': `The ${piece} on ${square} is left undefended and can be captured${bestSan}.`,
    'reason.bigLoss': `Major setback: the evaluation drops by about ${pawns} pawns${bestSan}.`,
    'reason.loss': `The evaluation drops by about ${pawns} pawns${bestSan}.`,
    'reason.inaccuracy': `Inaccuracy: a stronger continuation existed, losing about ${pawns} pawns${bestSan}.`,
    'reason.brilliant': 'A sound tactical sacrifice — the initiative and attack outweigh the material.',
    'reason.book': 'A theoretical opening move that holds the balance.',
    'reason.check': 'Check with tempo: the opponent must respond, keeping the initiative.',
    'reason.best': 'Stockfish’s top choice — maintains or improves the evaluation.',
    'reason.great': 'Strong move, very close to the engine’s best line.',
    'reason.good': 'Solid move that keeps a healthy position.',
  };
  const table = language === 'ru' ? ru : en;
  let text = table[evaluation.reasonKey] ?? table['reason.good'];
  if (evaluation.source === 'heuristic') {
    text += language === 'ru'
      ? ' (предварительная оценка, Stockfish загружается…)'
      : ' (preliminary estimate, Stockfish is loading…)';
  }
  return text;
}
