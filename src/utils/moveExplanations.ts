import type { Language, MoveEvaluation, MoveInsight } from '@/types';

const PIECE_NOM_RU: Record<string, string> = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };
const PIECE_NOM_EN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const PIECE_ACC_RU: Record<string, string> = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
const PIECE_GEN_RU: Record<string, string> = { p: 'пешки', n: 'коня', b: 'слона', r: 'ладьи', q: 'ферзя', k: 'короля' };
const PIECE_ACC_EN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const QUALITY_LABEL: Record<string, { ru: string; en: string; symbol: string; badge: boolean }> = {
  brilliant: { ru: 'Блестящий', en: 'Brilliant', symbol: '!!', badge: true },
  great: { ru: 'Отличный', en: 'Great', symbol: '!', badge: true },
  best: { ru: 'Лучший', en: 'Best', symbol: '★', badge: true },
  good: { ru: 'Хороший', en: 'Good', symbol: '·', badge: false },
  book: { ru: 'Теория', en: 'Book', symbol: '∞', badge: false },
  inaccuracy: { ru: 'Неточность', en: 'Inaccuracy', symbol: '?!', badge: true },
  mistake: { ru: 'Ошибка', en: 'Mistake', symbol: '?', badge: true },
  blunder: { ru: 'Зевок', en: 'Blunder', symbol: '??', badge: true },
  forced: { ru: 'Вынужденный', en: 'Forced', symbol: '·', badge: false },
};

const MOTIF_LABEL: Record<string, { ru: string; en: string }> = {
  'motif.mate': { ru: 'Мат', en: 'Checkmate' },
  'motif.forced': { ru: 'Вынужденно', en: 'Forced' },
  'motif.mateThreat': { ru: 'Матовая угроза', en: 'Mate threat' },
  'motif.hanging': { ru: 'Подставка фигуры', en: 'Hanging piece' },
  'motif.blunder': { ru: 'Потеря позиции', en: 'Positional collapse' },
  'motif.mistake': { ru: 'Ошибка', en: 'Mistake' },
  'motif.inaccuracy': { ru: 'Неточность', en: 'Inaccuracy' },
  'motif.brilliant': { ru: 'Жертва', en: 'Sacrifice' },
  'motif.book': { ru: 'Дебютная теория', en: 'Opening theory' },
  'motif.check': { ru: 'Шах с темпом', en: 'Check with tempo' },
  'motif.best': { ru: 'Лучший ход', en: 'Best move' },
  'motif.solid': { ru: 'Солидный ход', en: 'Solid move' },
};

export function qualityInfo(quality: string, language: Language) {
  const info = QUALITY_LABEL[quality] ?? QUALITY_LABEL.good;
  return {
    label: language === 'ru' ? info.ru : info.en,
    symbol: info.symbol,
    badge: info.badge,
    tone: `q-${quality in QUALITY_LABEL ? quality : 'good'}`,
  };
}

export function motifLabel(key: string | undefined, language: Language): string {
  if (!key) return '';
  const info = MOTIF_LABEL[key];
  return info ? (language === 'ru' ? info.ru : info.en) : '';
}

/** Concrete chess explanation of what the engine's best move accomplishes. */
export function bestMoveReason(evaluation: MoveEvaluation, language: Language): string {
  const p = evaluation.bestReasonParams ?? {};
  const nom = language === 'ru'
    ? (PIECE_NOM_RU[String(p.piece)] ?? 'фигура')
    : (PIECE_NOM_EN[String(p.piece)] ?? 'piece');
  const acc = language === 'ru'
    ? (PIECE_ACC_RU[String(p.captured ?? p.piece)] ?? 'фигуру')
    : (PIECE_ACC_EN[String(p.captured ?? p.piece)] ?? 'piece');
  const square = String(p.square ?? '');

  const ru: Record<string, string> = {
    'reason.bestCapture': `забирает ${acc} на ${square}`,
    'reason.bestCheck': `даёт шах с ${square}`,
    'reason.bestEscape': `уводит ${acc} с ${square} из-под боя`,
    'reason.bestCastle': 'делает рокировку: обезопасивает короля и вводит ладью',
    'reason.bestDefend': `защищает ${acc} на ${square}`,
    'reason.bestThreat': `создаёт угрозу ${acc} на ${square}`,
    'reason.bestPromote': `превращает пешку на ${square}`,
    'reason.bestDevelop': `развивает ${nom} на ${square}`,
    'reason.bestPositional': 'улучшает позицию без потери материала',
  };
  const en: Record<string, string> = {
    'reason.bestCapture': `captures the ${acc} on ${square}`,
    'reason.bestCheck': `gives check from ${square}`,
    'reason.bestEscape': `moves the ${nom} off ${square} out of attack`,
    'reason.bestCastle': 'castles for king safety and brings the rook into play',
    'reason.bestDefend': `defends the ${nom} on ${square}`,
    'reason.bestThreat': `threatens the ${nom} on ${square}`,
    'reason.bestPromote': `promotes the pawn on ${square}`,
    'reason.bestDevelop': `develops the ${nom} to ${square}`,
    'reason.bestPositional': 'improves the position without losing material',
  };
  const table = language === 'ru' ? ru : en;
  return table[evaluation.bestReasonKey ?? ''] ?? table['reason.bestPositional'];
}

export function explainMove(evaluation: MoveEvaluation, language: Language): string {
  const p = evaluation.reasonParams ?? {};
  const piece = language === 'ru'
    ? (PIECE_NOM_RU[String(p.piece)] ?? 'фигура')
    : (PIECE_NOM_EN[String(p.piece)] ?? 'piece');
  const square = String(p.square ?? '');
  const pawns = String(p.pawns ?? '0.0');

  const ru: Record<string, string> = {
    'reason.mate': 'Мат! Партия завершена.',
    'reason.forced': 'Единственный легальный ход в этой позиции.',
    'reason.missedMate': `Упущена возможность поставить мат.`,
    'reason.allowsMate': `Ход позволяет сопернику объявить мат.`,
    'reason.hanging': `Фигура на ${square} (${piece}) остаётся под боем без защиты.`,
    'reason.bigLoss': `Серьёзная потеря позиции: оценка ухудшилась примерно на ${pawns} пешки.`,
    'reason.loss': `Позиция ухудшилась примерно на ${pawns} пешки.`,
    'reason.inaccuracy': `Неточность: упущена более сильная идея, оценка просела на ${pawns} пешки.`,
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
    'reason.missedMate': `Missed a forced mate.`,
    'reason.allowsMate': `This move allows the opponent to deliver mate.`,
    'reason.hanging': `The ${piece} on ${square} is left undefended and can be captured.`,
    'reason.bigLoss': `Major setback: the evaluation drops by about ${pawns} pawns.`,
    'reason.loss': `The evaluation drops by about ${pawns} pawns.`,
    'reason.inaccuracy': `Inaccuracy: a stronger continuation existed, losing about ${pawns} pawns.`,
    'reason.brilliant': 'A sound tactical sacrifice — the initiative and attack outweigh the material.',
    'reason.book': 'A theoretical opening move that holds the balance.',
    'reason.check': 'Check with tempo: the opponent must respond, keeping the initiative.',
    'reason.best': 'Stockfish’s top choice — maintains or improves the evaluation.',
    'reason.great': 'Strong move, very close to the engine’s best line.',
    'reason.good': 'Solid move that keeps a healthy position.',
  };
  const table = language === 'ru' ? ru : en;
  let text = table[evaluation.reasonKey] ?? table['reason.good'];

  if (evaluation.bestMove && evaluation.bestMove !== evaluation.uci) {
    const better = bestMoveReason(evaluation, language);
    text += language === 'ru'
      ? ` Вместо ${evaluation.san} лучше ${evaluation.bestSan ?? evaluation.bestMove}: ${better}.`
      : ` Instead of ${evaluation.san}, ${evaluation.bestSan ?? evaluation.bestMove} is better: ${better}.`;
    if (evaluation.threatSan) {
      text += language === 'ru'
        ? ` После ${evaluation.san} у соперника есть ответ ${evaluation.threatSan}.`
        : ` After ${evaluation.san}, the opponent can reply ${evaluation.threatSan}.`;
    }
  }
  if (evaluation.source === 'heuristic') {
    text += language === 'ru'
      ? ' (предварительная оценка, Stockfish загружается…)'
      : ' (preliminary estimate, Stockfish is loading…)';
  }
  return text;
}

const TAG_LABEL: Record<string, { ru: string; en: string }> = {
  fork: { ru: 'Вилка', en: 'Fork' },
  pin: { ru: 'Связка', en: 'Pin' },
  capture: { ru: 'Потеря материала', en: 'Material loss' },
  exposed: { ru: 'Под боем', en: 'Hanging' },
  opening: { ru: 'Дебют', en: 'Opening' },
  castle: { ru: 'Рокировка', en: 'Castling' },
};

export function insightTagLabel(tag: string, language: Language): string {
  const info = TAG_LABEL[tag];
  if (!info) return '';
  return language === 'ru' ? info.ru : info.en;
}

/** Structured, concrete Russian/English narration built from verified board facts. */
export function insightText(insight: MoveInsight, language: Language) {
  const cp = insight.consequenceParams ?? {};
  const bp = insight.bestPurposeParams ?? {};
  const tp = insight.threatParams ?? {};
  const nom = (key: string) => language === 'ru'
    ? (PIECE_NOM_RU[key] ?? 'фигура')
    : (PIECE_NOM_EN[key] ?? 'piece');
  const gen = (key: string) => language === 'ru'
    ? (PIECE_GEN_RU[key] ?? 'фигуры')
    : (PIECE_NOM_EN[key] ?? 'piece');
  const acc = (key: string) => language === 'ru'
    ? (PIECE_ACC_RU[key] ?? 'фигуру')
    : (PIECE_ACC_EN[key] ?? 'piece');

  const ru: Record<string, string> = {
    'tactic.consequenceMate': 'Партия завершена матом.',
    'tactic.consequenceMissedMate': 'Упущена возможность объявить мат.',
    'tactic.consequenceAllowsMate': 'Ход позволяет сопернику поставить мат.',
    'tactic.consequenceCapture': `Соперник забирает ${acc(String(cp.victim))} на ${cp.square} ходом ${gen(String(cp.attacker))} с ${cp.from}: материал ≈${cp.gain} пеш., оценка −${cp.pawns} пеш.`,
    'tactic.consequenceExposed': `Фигура на ${cp.square} (${nom(String(cp.piece))}) сразу оказывается под боем — потеря около ${cp.pawns} пеш.`,
    'tactic.consequenceQueenEarly': `Ранний выход ферзя в дебюте: соперник выигрывает темпы (≈${cp.pawns} пеш.).`,
    'tactic.consequenceMaterial': `По сравнению с лучшей линией теряется материал (~${cp.pawns} пеш.), общая потеря оценки — ${cp.loss} пеш.`,
    'tactic.consequenceWinDrop': `Вероятность победы падает с ${cp.before}% до ${cp.after}% (оценка −${cp.loss} пеш.).`,
    'tactic.consequenceInaccuracy': `Упущена более сильная идея: оценка просела на ~${cp.pawns} пешки.`,
    'tactic.consequenceLoss': `Позиция ухудшилась примерно на ${cp.pawns} пешки.`,
    'tactic.consequenceBrilliant': 'Корректная жертва: инициатива и атака перевешивают отданный материал.',
    'tactic.consequenceFork': `Вилка: под боем ${acc(String(cp.target))} на ${cp.targetSquare} и ещё одна фигура.`,
    'tactic.consequencePin': `Связка: ${acc(String(cp.pinned))} на ${cp.pinnedSquare} привязан к королю по линии с ${cp.pinnerSquare}.`,
    'tactic.consequenceBook': 'Ход соответствует дебютной теории и сохраняет равновесие.',
    'tactic.consequenceCheck': 'Шах с темпом: соперник вынужден отвечать.',
    'tactic.consequenceBest': 'Точный ход — лучший выбор Stockfish в этой позиции.',
    'tactic.consequenceSolid': 'Солидное продолжение без тактических потерь.',
  };
  const en: Record<string, string> = {
    'tactic.consequenceMate': 'Checkmate — the game is over.',
    'tactic.consequenceMissedMate': 'Missed the chance to deliver checkmate.',
    'tactic.consequenceAllowsMate': 'This move lets the opponent mate.',
    'tactic.consequenceCapture': `The opponent captures the ${nom(String(cp.victim))} on ${cp.square} with the ${nom(String(cp.attacker))} from ${cp.from}: ≈${cp.gain} pawns of material, evaluation −${cp.pawns} pawns.`,
    'tactic.consequenceExposed': `The ${nom(String(cp.piece))} on ${cp.square} is immediately attacked — about ${cp.pawns} pawns lost.`,
    'tactic.consequenceQueenEarly': `Early queen sortie in the opening: the opponent gains tempi (≈${cp.pawns} pawns).`,
    'tactic.consequenceMaterial': `Compared with the best line, ~${cp.pawns} pawns of material are lost; total evaluation swing ${cp.loss} pawns.`,
    'tactic.consequenceWinDrop': `Win probability drops from ${cp.before}% to ${cp.after}% (evaluation −${cp.loss} pawns).`,
    'tactic.consequenceInaccuracy': `A stronger idea was available: the evaluation drops by ~${cp.pawns} pawns.`,
    'tactic.consequenceLoss': `The evaluation drops by about ${cp.pawns} pawns.`,
    'tactic.consequenceBrilliant': 'A sound sacrifice — the initiative and attack outweigh the material.',
    'tactic.consequenceFork': `Fork: the ${nom(String(cp.target))} on ${cp.targetSquare} and another piece are both attacked.`,
    'tactic.consequencePin': `Pin: the ${nom(String(cp.pinned))} on ${cp.pinnedSquare} is tied to the king along the line from ${cp.pinnerSquare}.`,
    'tactic.consequenceBook': 'An opening-theory move that holds the balance.',
    'tactic.consequenceCheck': 'Check with tempo: the opponent must respond.',
    'tactic.consequenceBest': 'Accurate move — Stockfish’s top choice in this position.',
    'tactic.consequenceSolid': 'A solid continuation without tactical loss.',
  };
  const bpRu: Record<string, string> = {
    'tactic.bestMate': 'ставит мат',
    'tactic.bestCapture': `забирает ${acc(String(bp.captured))} на ${bp.square}`,
    'tactic.bestPromote': `превращает пешку на ${bp.square}`,
    'tactic.bestCheck': `даёт шах с ${bp.square}`,
    'tactic.bestFork': `создаёт вилку на ${acc(String(bp.target))} (${bp.targetSquare})`,
    'tactic.bestPin': `связывает ${acc(String(bp.pinned))} на ${bp.pinnedSquare}`,
    'tactic.bestEscape': `уводит ${acc(String(bp.piece))} с ${bp.square} из-под боя`,
    'tactic.bestCastle': 'рокирует: обезопасивает короля и вводит ладью',
    'tactic.bestThreat': `угрожает забрать ${acc(String(bp.threat))} на ${bp.threatSquare}`,
    'tactic.bestDefend': `защищает ${acc(String(bp.piece))} на ${bp.square}`,
    'tactic.bestBlock': `парирует угрозу на ${bp.victimSquare}: поле ${bp.square} под защитой`,
    'tactic.bestDevelop': `развивает ${acc(String(bp.piece))} на ${bp.square}`,
    'tactic.bestPositional': 'улучшает позицию без потери материала',
  };
  const bpEn: Record<string, string> = {
    'tactic.bestMate': 'delivers checkmate',
    'tactic.bestCapture': `captures the ${nom(String(bp.captured))} on ${bp.square}`,
    'tactic.bestPromote': `promotes the pawn on ${bp.square}`,
    'tactic.bestCheck': `gives check from ${bp.square}`,
    'tactic.bestFork': `forks the ${nom(String(bp.target))} on ${bp.targetSquare}`,
    'tactic.bestPin': `pins the ${nom(String(bp.pinned))} on ${bp.pinnedSquare}`,
    'tactic.bestEscape': `moves the ${nom(String(bp.piece))} off ${bp.square} out of attack`,
    'tactic.bestCastle': 'castles for king safety and rook activity',
    'tactic.bestThreat': `threatens to capture the ${nom(String(bp.threat))} on ${bp.threatSquare}`,
    'tactic.bestDefend': `defends the ${nom(String(bp.piece))} on ${bp.square}`,
    'tactic.bestBlock': `parries the threat on ${bp.victimSquare} by defending ${bp.square}`,
    'tactic.bestDevelop': `develops the ${nom(String(bp.piece))} to ${bp.square}`,
    'tactic.bestPositional': 'improves the position without losing material',
  };
  const replyPrefix = tp.reply ? `${String(tp.reply)}: ` : '';
  const threatRu = insight.threatKey === 'tactic.threatCapture'
    ? `${replyPrefix}${gen(String(tp.attacker))} с ${tp.from} забирает ${acc(String(tp.victim))} на ${tp.square}`
    : (tp.reply ? `Сильнейший ответ соперника: ${String(tp.reply)}` : '');
  const threatEn = insight.threatKey === 'tactic.threatCapture'
    ? `${replyPrefix}the ${nom(String(tp.attacker))} from ${tp.from} captures the ${nom(String(tp.victim))} on ${tp.square}`
    : (tp.reply ? `Opponent's strongest reply: ${String(tp.reply)}` : '');

  return {
    consequence: (language === 'ru' ? ru : en)[insight.consequenceKey] ?? (language === 'ru' ? ru['tactic.consequenceSolid'] : en['tactic.consequenceSolid']),
    bestPurpose: (language === 'ru' ? bpRu : bpEn)[insight.bestPurposeKey] ?? (language === 'ru' ? bpRu['tactic.bestPositional'] : bpEn['tactic.bestPositional']),
    threat: insight.threatKey ? (language === 'ru' ? threatRu : threatEn) : '',
    tags: insight.tags.map((tag) => insightTagLabel(tag, language)).filter(Boolean),
  };
}
