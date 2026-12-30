import type { Language, MoveEvaluation, MoveInsight } from '@/types';

const PIECE_NOM: Record<Language, Record<string, string>> = {
  ru: { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' },
  en: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
  uk: { p: 'пішка', n: 'кінь', b: 'слон', r: 'тура', q: 'ферзь', k: 'король' },
  de: { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' },
  es: { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' },
  fr: { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' },
};
// Accusative forms as used by the templates below (de/es/fr include the article).
const PIECE_ACC: Record<Language, Record<string, string>> = {
  ru: { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' },
  en: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
  uk: { p: 'пішку', n: 'коня', b: 'слона', r: 'туру', q: 'ферзя', k: 'короля' },
  de: { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' },
  es: { p: 'al peón', n: 'al caballo', b: 'al alfil', r: 'a la torre', q: 'a la dama', k: 'al rey' },
  fr: { p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi' },
};
const PIECE_GEN: Record<Language, Record<string, string>> = {
  ru: { p: 'пешки', n: 'коня', b: 'слона', r: 'ладьи', q: 'ферзя', k: 'короля' },
  en: PIECE_NOM.en,
  uk: { p: 'пішки', n: 'коня', b: 'слона', r: 'тури', q: 'ферзя', k: 'короля' },
  de: PIECE_NOM.de,
  es: PIECE_NOM.es,
  fr: PIECE_NOM.fr,
};
const PIECE_FALLBACK: Record<Language, { nom: string; acc: string; gen: string }> = {
  ru: { nom: 'фигура', acc: 'фигуру', gen: 'фигуры' },
  en: { nom: 'piece', acc: 'piece', gen: 'piece' },
  uk: { nom: 'фігура', acc: 'фігуру', gen: 'фігури' },
  de: { nom: 'Figur', acc: 'Figur', gen: 'Figur' },
  es: { nom: 'pieza', acc: 'pieza', gen: 'pieza' },
  fr: { nom: 'pièce', acc: 'pièce', gen: 'pièce' },
};

interface QualityMeta {
  ru: string; en: string; uk: string; de: string; es: string; fr: string;
  symbol: string; badge: boolean;
}

const QUALITY_LABEL: Record<string, QualityMeta> = {
  brilliant: { ru: 'Блестящий', en: 'Brilliant', uk: 'Блискучий', de: 'Brillant', es: 'Brillante', fr: 'Brillant', symbol: '!!', badge: true },
  great: { ru: 'Отличный', en: 'Great', uk: 'Відмінний', de: 'Ausgezeichnet', es: 'Excelente', fr: 'Excellent', symbol: '!', badge: true },
  best: { ru: 'Лучший', en: 'Best', uk: 'Найкращий', de: 'Bester', es: 'Mejor', fr: 'Meilleur', symbol: '★', badge: true },
  good: { ru: 'Хороший', en: 'Good', uk: 'Хороший', de: 'Gut', es: 'Buena', fr: 'Bon', symbol: '·', badge: false },
  book: { ru: 'Теория', en: 'Book', uk: 'Теорія', de: 'Theorie', es: 'Teoría', fr: 'Théorie', symbol: '∞', badge: false },
  inaccuracy: { ru: 'Неточность', en: 'Inaccuracy', uk: 'Неточність', de: 'Ungenauigkeit', es: 'Imprecisión', fr: 'Imprécision', symbol: '?!', badge: true },
  mistake: { ru: 'Ошибка', en: 'Mistake', uk: 'Помилка', de: 'Fehler', es: 'Error', fr: 'Erreur', symbol: '?', badge: true },
  blunder: { ru: 'Зевок', en: 'Blunder', uk: 'Зевок', de: 'Grober Fehler', es: 'Error grave', fr: 'Grosse erreur', symbol: '??', badge: true },
  forced: { ru: 'Вынужденный', en: 'Forced', uk: 'Вимушений', de: 'Erzwungen', es: 'Forzada', fr: 'Forcé', symbol: '·', badge: false },
};

const MOTIF_LABEL: Record<string, Omit<QualityMeta, 'symbol' | 'badge'>> = {
  'motif.mate': { ru: 'Мат', en: 'Checkmate', uk: 'Мат', de: 'Matt', es: 'Mate', fr: 'Mat' },
  'motif.forced': { ru: 'Вынужденно', en: 'Forced', uk: 'Вимушено', de: 'Erzwungen', es: 'Forzado', fr: 'Forcé' },
  'motif.mateThreat': { ru: 'Матовая угроза', en: 'Mate threat', uk: 'Матова загроза', de: 'Mattdrohung', es: 'Amenaza de mate', fr: 'Menace de mat' },
  'motif.hanging': { ru: 'Подставка фигуры', en: 'Hanging piece', uk: 'Підставка фігури', de: 'Hängende Figur', es: 'Pieza colgante', fr: 'Pièce pendante' },
  'motif.blunder': { ru: 'Потеря позиции', en: 'Positional collapse', uk: 'Втрата позиції', de: 'Stellungsverlust', es: 'Colapso posicional', fr: 'Effondrement positionnel' },
  'motif.mistake': { ru: 'Ошибка', en: 'Mistake', uk: 'Помилка', de: 'Fehler', es: 'Error', fr: 'Erreur' },
  'motif.inaccuracy': { ru: 'Неточность', en: 'Inaccuracy', uk: 'Неточність', de: 'Ungenauigkeit', es: 'Imprecisión', fr: 'Imprécision' },
  'motif.brilliant': { ru: 'Жертва', en: 'Sacrifice', uk: 'Жертва', de: 'Opfer', es: 'Sacrificio', fr: 'Sacrifice' },
  'motif.book': { ru: 'Дебютная теория', en: 'Opening theory', uk: 'Дебютна теорія', de: 'Eröffnungstheorie', es: 'Teoría de aperturas', fr: 'Théorie d’ouverture' },
  'motif.check': { ru: 'Шах с темпом', en: 'Check with tempo', uk: 'Шах із темпом', de: 'Schach mit Tempo', es: 'Jaque con tempo', fr: 'Échec avec tempo' },
  'motif.best': { ru: 'Лучший ход', en: 'Best move', uk: 'Найкращий хід', de: 'Bester Zug', es: 'Mejor jugada', fr: 'Meilleur coup' },
  'motif.solid': { ru: 'Солидный ход', en: 'Solid move', uk: 'Надійний хід', de: 'Solider Zug', es: 'Jugada sólida', fr: 'Coup solide' },
};

export function qualityInfo(quality: string, language: Language) {
  const info = QUALITY_LABEL[quality] ?? QUALITY_LABEL.good;
  return {
    label: info[language],
    symbol: info.symbol,
    badge: info.badge,
    tone: `q-${quality in QUALITY_LABEL ? quality : 'good'}`,
  };
}

export function motifLabel(key: string | undefined, language: Language): string {
  if (!key) return '';
  const info = MOTIF_LABEL[key];
  return info ? info[language] : '';
}

/** Concrete chess explanation of what the engine's best move accomplishes. */
export function bestMoveReason(evaluation: MoveEvaluation, language: Language): string {
  const p = evaluation.bestReasonParams ?? {};
  const fb = PIECE_FALLBACK[language];
  const nom = PIECE_NOM[language][String(p.piece)] ?? fb.nom;
  const acc = PIECE_ACC[language][String(p.captured ?? p.piece)] ?? fb.acc;
  const square = String(p.square ?? '');

  const T: Record<Language, Record<string, string>> = {
    ru: {
      'reason.bestCapture': `забирает ${acc} на ${square}`,
      'reason.bestCheck': `даёт шах с ${square}`,
      'reason.bestEscape': `уводит ${acc} с ${square} из-под боя`,
      'reason.bestCastle': 'делает рокировку: обезопасивает короля и вводит ладью',
      'reason.bestDefend': `защищает ${acc} на ${square}`,
      'reason.bestThreat': `создаёт угрозу ${acc} на ${square}`,
      'reason.bestPromote': `превращает пешку на ${square}`,
      'reason.bestDevelop': `развивает ${nom} на ${square}`,
      'reason.bestPositional': 'улучшает позицию без потери материала',
    },
    en: {
      'reason.bestCapture': `captures the ${acc} on ${square}`,
      'reason.bestCheck': `gives check from ${square}`,
      'reason.bestEscape': `moves the ${nom} off ${square} out of attack`,
      'reason.bestCastle': 'castles for king safety and brings the rook into play',
      'reason.bestDefend': `defends the ${nom} on ${square}`,
      'reason.bestThreat': `threatens the ${nom} on ${square}`,
      'reason.bestPromote': `promotes the pawn on ${square}`,
      'reason.bestDevelop': `develops the ${nom} to ${square}`,
      'reason.bestPositional': 'improves the position without losing material',
    },
    uk: {
      'reason.bestCapture': `забирає ${acc} на ${square}`,
      'reason.bestCheck': `дає шах із ${square}`,
      'reason.bestEscape': `відводить ${acc} із ${square} з-під бою`,
      'reason.bestCastle': 'робить рокіровку: убезпечує короля і вводить туру',
      'reason.bestDefend': `захищає ${acc} на ${square}`,
      'reason.bestThreat': `створює загрозу ${acc} на ${square}`,
      'reason.bestPromote': `перетворює пішку на ${square}`,
      'reason.bestDevelop': `розвиває ${acc} на ${square}`,
      'reason.bestPositional': 'покращує позицію без втрати матеріалу',
    },
    de: {
      'reason.bestCapture': `schlägt ${acc} auf ${square}`,
      'reason.bestCheck': `gibt Schach von ${square}`,
      'reason.bestEscape': `zieht ${acc} von ${square} aus dem Angriff`,
      'reason.bestCastle': 'rochiert: sichert den König und aktiviert den Turm',
      'reason.bestDefend': `verteidigt ${acc} auf ${square}`,
      'reason.bestThreat': `droht ${acc} auf ${square}`,
      'reason.bestPromote': `wandelt den Bauern auf ${square} um`,
      'reason.bestDevelop': `entwickelt ${acc} nach ${square}`,
      'reason.bestPositional': 'verbessert die Stellung ohne Materialverlust',
    },
    es: {
      'reason.bestCapture': `captura ${acc} en ${square}`,
      'reason.bestCheck': `da jaque desde ${square}`,
      'reason.bestEscape': `retira ${acc} de ${square} fuera de ataque`,
      'reason.bestCastle': 'enroca: asegura al rey y activa la torre',
      'reason.bestDefend': `defiende ${acc} en ${square}`,
      'reason.bestThreat': `amenaza ${acc} en ${square}`,
      'reason.bestPromote': `corona el peón en ${square}`,
      'reason.bestDevelop': `desarrolla ${acc} a ${square}`,
      'reason.bestPositional': 'mejora la posición sin perder material',
    },
    fr: {
      'reason.bestCapture': `prend ${acc} en ${square}`,
      'reason.bestCheck': `donne échec depuis ${square}`,
      'reason.bestEscape': `retire ${acc} de ${square} hors d’attaque`,
      'reason.bestCastle': 'roque : sécurise le roi et active la tour',
      'reason.bestDefend': `défend ${acc} en ${square}`,
      'reason.bestThreat': `menace ${acc} en ${square}`,
      'reason.bestPromote': `promet le pion en ${square}`,
      'reason.bestDevelop': `développe ${acc} en ${square}`,
      'reason.bestPositional': 'améliore la position sans perte de matériel',
    },
  };
  const table = T[language];
  return table[evaluation.bestReasonKey ?? ''] ?? table['reason.bestPositional'];
}

export function explainMove(evaluation: MoveEvaluation, language: Language): string {
  const p = evaluation.reasonParams ?? {};
  const fb = PIECE_FALLBACK[language];
  const piece = PIECE_NOM[language][String(p.piece)] ?? fb.nom;
  const square = String(p.square ?? '');
  const pawns = String(p.pawns ?? '0.0');

  const T: Record<Language, Record<string, string>> = {
    ru: {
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
    },
    en: {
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
    },
    uk: {
      'reason.mate': 'Мат! Партію завершено.',
      'reason.forced': 'Єдиний легальний хід у цій позиції.',
      'reason.missedMate': 'Втрачено можливість поставити мат.',
      'reason.allowsMate': 'Хід дозволяє супернику оголосити мат.',
      'reason.hanging': `Фігура на ${square} (${piece}) залишається під боєм без захисту.`,
      'reason.bigLoss': `Серйозна втрата позиції: оцінка погіршилася приблизно на ${pawns} пішки.`,
      'reason.loss': `Позиція погіршилася приблизно на ${pawns} пішки.`,
      'reason.inaccuracy': `Неточність: втрачено сильнішу ідею, оцінка просіла на ${pawns} пішки.`,
      'reason.brilliant': 'Жертва, яка виправдана тактично: ініціатива й атака компенсують матеріал.',
      'reason.book': 'Хід відповідає дебютній теорії та зберігає рівновагу.',
      'reason.check': 'Шах із темпом: суперник змушений відповідати, ініціатива на вашому боці.',
      'reason.best': 'Найкращий хід за рішенням Stockfish: зберігає або покращує оцінку.',
      'reason.great': 'Сильний хід, майже не поступається найкращому продовженню.',
      'reason.good': 'Надійний хід, що зберігає хорошу позицію.',
    },
    de: {
      'reason.mate': 'Matt! Die Partie ist beendet.',
      'reason.forced': 'Der einzige legale Zug in dieser Stellung.',
      'reason.missedMate': 'Chance auf Matt verpasst.',
      'reason.allowsMate': 'Der Zug erlaubt dem Gegner, Matt zu setzen.',
      'reason.hanging': `Die Figur auf ${square} (${piece}) bleibt ungedeckt unter Angriff.`,
      'reason.bigLoss': `Schwerer Rückschlag: Die Bewertung fällt um etwa ${pawns} Bauern.`,
      'reason.loss': `Die Bewertung fällt um etwa ${pawns} Bauern.`,
      'reason.inaccuracy': `Ungenauigkeit: Eine stärkere Idee war möglich, Bewertung −${pawns} Bauern.`,
      'reason.brilliant': 'Ein taktisches Opfer, das sich lohnt: Initiative und Angriff gleichen das Material aus.',
      'reason.book': 'Ein theoretischer Eröffnungszug, der das Gleichgewicht hält.',
      'reason.check': 'Schach mit Tempo: Der Gegner muss antworten, die Initiative liegt bei Ihnen.',
      'reason.best': 'Die beste Wahl von Stockfish — hält oder verbessert die Bewertung.',
      'reason.great': 'Starker Zug, sehr nahe an der besten Linie.',
      'reason.good': 'Solider Zug, der eine gesunde Stellung behält.',
    },
    es: {
      'reason.mate': '¡Mate! La partida ha terminado.',
      'reason.forced': 'La única jugada legal en esta posición.',
      'reason.missedMate': 'Oportunidad de dar mate desaprovechada.',
      'reason.allowsMate': 'Esta jugada permite al rival dar mate.',
      'reason.hanging': `La pieza en ${square} (${piece}) queda bajo ataque y sin defensa.`,
      'reason.bigLoss': `Contratiempo grave: la valoración baja unas ${pawns} piezas.`,
      'reason.loss': `La valoración baja unas ${pawns} piezas.`,
      'reason.inaccuracy': `Imprecisión: existía una idea más fuerte; se pierden unas ${pawns} piezas.`,
      'reason.brilliant': 'Un sacrificio tácticamente correcto: la iniciativa y el ataque compensan el material.',
      'reason.book': 'Jugada teórica de apertura que mantiene el equilibrio.',
      'reason.check': 'Jaque con tempo: el rival debe responder y la iniciativa es suya.',
      'reason.best': 'La mejor elección de Stockfish: mantiene o mejora la valoración.',
      'reason.great': 'Jugada fuerte, muy cercana a la mejor línea.',
      'reason.good': 'Jugada sólida que mantiene una posición sana.',
    },
    fr: {
      'reason.mate': 'Mat ! La partie est terminée.',
      'reason.forced': 'Le seul coup légal dans cette position.',
      'reason.missedMate': 'Occasion de mater manquée.',
      'reason.allowsMate': 'Ce coup permet à l’adversaire de mater.',
      'reason.hanging': `La pièce en ${square} (${piece}) reste sous attaque sans défense.`,
      'reason.bigLoss': `Gros revers : l’évaluation chute d’environ ${pawns} pions.`,
      'reason.loss': `L’évaluation chute d’environ ${pawns} pions.`,
      'reason.inaccuracy': `Imprécision : une idée plus forte existait, perte d’environ ${pawns} pions.`,
      'reason.brilliant': 'Un sacrifice tactiquement justifié : l’initiative et l’attaque compensent le matériel.',
      'reason.book': 'Un coup théorique d’ouverture qui conserve l’équilibre.',
      'reason.check': 'Échec avec tempo : l’adversaire doit répondre, l’initiative est de votre côté.',
      'reason.best': 'Le meilleur choix de Stockfish : conserve ou améliore l’évaluation.',
      'reason.great': 'Coup fort, très proche de la meilleure ligne.',
      'reason.good': 'Coup solide qui conserve une bonne position.',
    },
  };
  const table = T[language];
  let text = table[evaluation.reasonKey] ?? table['reason.good'];

  const bestSan = evaluation.bestSan ?? evaluation.bestMove;
  const insteadText: Record<Language, string> = {
    ru: ` Вместо ${evaluation.san} лучше ${bestSan}: ${bestMoveReason(evaluation, language)}.`,
    en: ` Instead of ${evaluation.san}, ${bestSan} is better: ${bestMoveReason(evaluation, language)}.`,
    uk: ` Замість ${evaluation.san} краще ${bestSan}: ${bestMoveReason(evaluation, language)}.`,
    de: ` Statt ${evaluation.san} ist ${bestSan} besser: ${bestMoveReason(evaluation, language)}.`,
    es: ` En lugar de ${evaluation.san}, ${bestSan} es mejor: ${bestMoveReason(evaluation, language)}.`,
    fr: ` Au lieu de ${evaluation.san}, ${bestSan} est meilleur : ${bestMoveReason(evaluation, language)}.`,
  };
  const afterText: Record<Language, string> = {
    ru: ` После ${evaluation.san} у соперника есть ответ ${evaluation.threatSan}.`,
    en: ` After ${evaluation.san}, the opponent can reply ${evaluation.threatSan}.`,
    uk: ` Після ${evaluation.san} у суперника є відповідь ${evaluation.threatSan}.`,
    de: ` Nach ${evaluation.san} hat der Gegner die Antwort ${evaluation.threatSan}.`,
    es: ` Tras ${evaluation.san}, el rival puede responder ${evaluation.threatSan}.`,
    fr: ` Après ${evaluation.san}, l’adversaire peut répondre ${evaluation.threatSan}.`,
  };
  const prelimText: Record<Language, string> = {
    ru: ' (предварительная оценка, Stockfish загружается…)',
    en: ' (preliminary estimate, Stockfish is loading…)',
    uk: ' (попередня оцінка, Stockfish завантажується…)',
    de: ' (vorläufige Einschätzung, Stockfish lädt…)',
    es: ' (valoración preliminar, Stockfish se está cargando…)',
    fr: ' (estimation préliminaire, Stockfish se charge…)',
  };

  if (evaluation.bestMove && evaluation.bestMove !== evaluation.uci) {
    text += insteadText[language];
    if (evaluation.threatSan) text += afterText[language];
  }
  if (evaluation.source === 'heuristic') {
    text += prelimText[language];
  }
  return text;
}

const TAG_LABEL: Record<string, Omit<QualityMeta, 'symbol' | 'badge'>> = {
  fork: { ru: 'Вилка', en: 'Fork', uk: 'Вилка', de: 'Gabel', es: 'Tenedor', fr: 'Fourchette' },
  pin: { ru: 'Связка', en: 'Pin', uk: 'Звʼязка', de: 'Fesselung', es: 'Clavada', fr: 'Clouage' },
  capture: { ru: 'Потеря материала', en: 'Material loss', uk: 'Втрата матеріалу', de: 'Materialverlust', es: 'Pérdida de material', fr: 'Perte de matériel' },
  exposed: { ru: 'Под боем', en: 'Hanging', uk: 'Під боєм', de: 'Hängend', es: 'Colgante', fr: 'Pendante' },
  opening: { ru: 'Дебют', en: 'Opening', uk: 'Дебют', de: 'Eröffnung', es: 'Apertura', fr: 'Ouverture' },
  castle: { ru: 'Рокировка', en: 'Castling', uk: 'Рокіровка', de: 'Rochade', es: 'Enroque', fr: 'Roque' },
};

export function insightTagLabel(tag: string, language: Language): string {
  const info = TAG_LABEL[tag];
  if (!info) return '';
  return info[language];
}

/** Structured, concrete narration built from verified board facts. */
export function insightText(insight: MoveInsight, language: Language) {
  const cp = insight.consequenceParams ?? {};
  const bp = insight.bestPurposeParams ?? {};
  const tp = insight.threatParams ?? {};
  const fb = PIECE_FALLBACK[language];
  const nom = (key: string) => PIECE_NOM[language][key] ?? fb.nom;
  const gen = (key: string) => PIECE_GEN[language][key] ?? fb.gen;
  const acc = (key: string) => PIECE_ACC[language][key] ?? fb.acc;

  const CONSEQ: Record<Language, Record<string, string>> = {
    ru: {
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
    },
    en: {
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
    },
    uk: {
      'tactic.consequenceMate': 'Партію завершено матом.',
      'tactic.consequenceMissedMate': 'Втрачено можливість оголосити мат.',
      'tactic.consequenceAllowsMate': 'Хід дозволяє супернику поставити мат.',
      'tactic.consequenceCapture': `Суперник забирає ${acc(String(cp.victim))} на ${cp.square} ходом ${gen(String(cp.attacker))} із ${cp.from}: матеріал ≈${cp.gain} пішки, оцінка −${cp.pawns} пішки.`,
      'tactic.consequenceExposed': `Фігура на ${cp.square} (${nom(String(cp.piece))}) одразу опиняється під боєм — втрата близько ${cp.pawns} пішки.`,
      'tactic.consequenceQueenEarly': `Ранній вихід ферзя в дебюті: суперник виграє темпи (≈${cp.pawns} пішки).`,
      'tactic.consequenceMaterial': `Порівняно з найкращою лінією втрачається матеріал (~${cp.pawns} пішки), загальна втрата оцінки — ${cp.loss} пішки.`,
      'tactic.consequenceWinDrop': `Ймовірність перемоги падає з ${cp.before}% до ${cp.after}% (оцінка −${cp.loss} пішки).`,
      'tactic.consequenceInaccuracy': `Втрачено сильнішу ідею: оцінка просіла на ~${cp.pawns} пішки.`,
      'tactic.consequenceLoss': `Позиція погіршилася приблизно на ${cp.pawns} пішки.`,
      'tactic.consequenceBrilliant': 'Коректна жертва: ініціатива й атака переважують відданий матеріал.',
      'tactic.consequenceFork': `Вилка: під боєм ${acc(String(cp.target))} на ${cp.targetSquare} і ще одна фігура.`,
      'tactic.consequencePin': `Звʼязка: ${acc(String(cp.pinned))} на ${cp.pinnedSquare} привʼязаний до короля по лінії з ${cp.pinnerSquare}.`,
      'tactic.consequenceBook': 'Хід відповідає дебютній теорії та зберігає рівновагу.',
      'tactic.consequenceCheck': 'Шах із темпом: суперник змушений відповідати.',
      'tactic.consequenceBest': 'Точний хід — найкращий вибір Stockfish у цій позиції.',
      'tactic.consequenceSolid': 'Надійне продовження без тактичних втрат.',
    },
    de: {
      'tactic.consequenceMate': 'Matt — die Partie ist beendet.',
      'tactic.consequenceMissedMate': 'Chance auf Matt vergeben.',
      'tactic.consequenceAllowsMate': 'Dieser Zug lässt den Gegner mattsetzen.',
      'tactic.consequenceCapture': `Der Gegner gewinnt ${acc(String(cp.victim))} auf ${cp.square} (von ${cp.from}): ≈${cp.gain} Bauern Material, Bewertung −${cp.pawns}.`,
      'tactic.consequenceExposed': `Die Figur auf ${cp.square} (${nom(String(cp.piece))}) wird sofort angegriffen — etwa ${cp.pawns} Bauern verloren.`,
      'tactic.consequenceQueenEarly': `Früher Damenausflug in der Eröffnung: Der Gegner gewinnt Tempi (≈${cp.pawns} Bauern).`,
      'tactic.consequenceMaterial': `Gegenüber der besten Linie gehen ~${cp.pawns} Bauern Material verloren; Bewertungsschwung insgesamt ${cp.loss}.`,
      'tactic.consequenceWinDrop': `Die Gewinnchancen fallen von ${cp.before}% auf ${cp.after}% (Bewertung −${cp.loss}).`,
      'tactic.consequenceInaccuracy': `Eine stärkere Idee war verfügbar: Die Bewertung fällt um ~${cp.pawns} Bauern.`,
      'tactic.consequenceLoss': `Die Bewertung fällt um etwa ${cp.pawns} Bauern.`,
      'tactic.consequenceBrilliant': 'Ein korrektes Opfer — Initiative und Angriff überwiegen das geopferte Material.',
      'tactic.consequenceFork': `Gabel: ${acc(String(cp.target))} auf ${cp.targetSquare} und eine weitere Figur sind beide angegriffen.`,
      'tactic.consequencePin': `Fesselung: ${acc(String(cp.pinned))} auf ${cp.pinnedSquare} ist entlang der Linie von ${cp.pinnerSquare} an den König gebunden.`,
      'tactic.consequenceBook': 'Ein Zug aus der Eröffnungstheorie, der das Gleichgewicht hält.',
      'tactic.consequenceCheck': 'Schach mit Tempo: Der Gegner muss antworten.',
      'tactic.consequenceBest': 'Genauer Zug — die beste Wahl von Stockfish in dieser Stellung.',
      'tactic.consequenceSolid': 'Eine solide Fortsetzung ohne taktische Verluste.',
    },
    es: {
      'tactic.consequenceMate': 'Mate: la partida ha terminado.',
      'tactic.consequenceMissedMate': 'Se desaprovechó la oportunidad de dar mate.',
      'tactic.consequenceAllowsMate': 'Esta jugada permite al rival dar mate.',
      'tactic.consequenceCapture': `El rival gana ${acc(String(cp.victim))} en ${cp.square} (desde ${cp.from}): ≈${cp.gain} de material, valoración −${cp.pawns}.`,
      'tactic.consequenceExposed': `La pieza en ${cp.square} (${nom(String(cp.piece))}) es atacada de inmediato: unas ${cp.pawns} piezas menos.`,
      'tactic.consequenceQueenEarly': `Salida temprana de la dama en la apertura: el rival gana tiempos (≈${cp.pawns} piezas).`,
      'tactic.consequenceMaterial': `Frente a la mejor línea se pierden ~${cp.pawns} piezas; swing total de valoración ${cp.loss}.`,
      'tactic.consequenceWinDrop': `La probabilidad de victoria cae del ${cp.before}% al ${cp.after}% (valoración −${cp.loss}).`,
      'tactic.consequenceInaccuracy': `Había una idea más fuerte: la valoración baja ~${cp.pawns} piezas.`,
      'tactic.consequenceLoss': `La valoración baja unas ${cp.pawns} piezas.`,
      'tactic.consequenceBrilliant': 'Un sacrificio correcto: la iniciativa y el ataque superan el material entregado.',
      'tactic.consequenceFork': `Tenedor: ${acc(String(cp.target))} en ${cp.targetSquare} y otra pieza están bajo ataque.`,
      'tactic.consequencePin': `Clavada: ${acc(String(cp.pinned))} en ${cp.pinnedSquare} está ligado al rey por la línea desde ${cp.pinnerSquare}.`,
      'tactic.consequenceBook': 'Jugada de teoría de aperturas que mantiene el equilibrio.',
      'tactic.consequenceCheck': 'Jaque con tempo: el rival debe responder.',
      'tactic.consequenceBest': 'Jugada precisa: la mejor elección de Stockfish en esta posición.',
      'tactic.consequenceSolid': 'Una continuación sólida sin pérdidas tácticas.',
    },
    fr: {
      'tactic.consequenceMate': 'Mat — la partie est terminée.',
      'tactic.consequenceMissedMate': 'Occasion de mater manquée.',
      'tactic.consequenceAllowsMate': 'Ce coup permet à l’adversaire de mater.',
      'tactic.consequenceCapture': `L’adversaire gagne ${acc(String(cp.victim))} en ${cp.square} (depuis ${cp.from}) : ≈${cp.gain} de matériel, évaluation −${cp.pawns}.`,
      'tactic.consequenceExposed': `La pièce en ${cp.square} (${nom(String(cp.piece))}) est aussitôt attaquée — environ ${cp.pawns} pions perdus.`,
      'tactic.consequenceQueenEarly': `Sortie précoce de la dame dans l’ouverture : l’adversaire gagne des tempi (≈${cp.pawns} pions).`,
      'tactic.consequenceMaterial': `Par rapport à la meilleure ligne, ~${cp.pawns} pions de matériel sont perdus ; swing total d’évaluation ${cp.loss}.`,
      'tactic.consequenceWinDrop': `La probabilité de victoire chute de ${cp.before}% à ${cp.after}% (évaluation −${cp.loss}).`,
      'tactic.consequenceInaccuracy': `Une idée plus forte existait : l’évaluation chute d’environ ${cp.pawns} pions.`,
      'tactic.consequenceLoss': `L’évaluation chute d’environ ${cp.pawns} pions.`,
      'tactic.consequenceBrilliant': 'Un sacrifice correct — l’initiative et l’attaque l’emportent sur le matériel abandonné.',
      'tactic.consequenceFork': `Fourchette : ${acc(String(cp.target))} en ${cp.targetSquare} et une autre pièce sont tous deux attaqués.`,
      'tactic.consequencePin': `Clouage : ${acc(String(cp.pinned))} en ${cp.pinnedSquare} est lié au roi le long de la ligne depuis ${cp.pinnerSquare}.`,
      'tactic.consequenceBook': 'Un coup de théorie d’ouverture qui conserve l’équilibre.',
      'tactic.consequenceCheck': 'Échec avec tempo : l’adversaire doit répondre.',
      'tactic.consequenceBest': 'Coup précis — le meilleur choix de Stockfish dans cette position.',
      'tactic.consequenceSolid': 'Une continuation solide sans perte tactique.',
    },
  };

  const BESTP: Record<Language, Record<string, string>> = {
    ru: {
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
    },
    en: {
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
    },
    uk: {
      'tactic.bestMate': 'ставить мат',
      'tactic.bestCapture': `забирає ${acc(String(bp.captured))} на ${bp.square}`,
      'tactic.bestPromote': `перетворює пішку на ${bp.square}`,
      'tactic.bestCheck': `дає шах із ${bp.square}`,
      'tactic.bestFork': `створює вилку на ${acc(String(bp.target))} (${bp.targetSquare})`,
      'tactic.bestPin': `звʼязує ${acc(String(bp.pinned))} на ${bp.pinnedSquare}`,
      'tactic.bestEscape': `відводить ${acc(String(bp.piece))} із ${bp.square} з-під бою`,
      'tactic.bestCastle': 'рокірує: убезпечує короля і вводить туру',
      'tactic.bestThreat': `погрожує забрати ${acc(String(bp.threat))} на ${bp.threatSquare}`,
      'tactic.bestDefend': `захищає ${acc(String(bp.piece))} на ${bp.square}`,
      'tactic.bestBlock': `парує загрозу на ${bp.victimSquare}: поле ${bp.square} під захистом`,
      'tactic.bestDevelop': `розвиває ${acc(String(bp.piece))} на ${bp.square}`,
      'tactic.bestPositional': 'покращує позицію без втрати матеріалу',
    },
    de: {
      'tactic.bestMate': 'setzt Matt',
      'tactic.bestCapture': `schlägt ${acc(String(bp.captured))} auf ${bp.square}`,
      'tactic.bestPromote': `wandelt den Bauern auf ${bp.square} um`,
      'tactic.bestCheck': `gibt Schach von ${bp.square}`,
      'tactic.bestFork': `gabelt ${acc(String(bp.target))} auf ${bp.targetSquare}`,
      'tactic.bestPin': `fesselt ${acc(String(bp.pinned))} auf ${bp.pinnedSquare}`,
      'tactic.bestEscape': `zieht ${acc(String(bp.piece))} von ${bp.square} aus dem Angriff`,
      'tactic.bestCastle': 'rochiert für Königssicherheit und Turmaktivität',
      'tactic.bestThreat': `droht, ${acc(String(bp.threat))} auf ${bp.threatSquare} zu schlagen`,
      'tactic.bestDefend': `verteidigt ${acc(String(bp.piece))} auf ${bp.square}`,
      'tactic.bestBlock': `pariert die Drohung auf ${bp.victimSquare} und verteidigt ${bp.square}`,
      'tactic.bestDevelop': `entwickelt ${acc(String(bp.piece))} nach ${bp.square}`,
      'tactic.bestPositional': 'verbessert die Stellung ohne Materialverlust',
    },
    es: {
      'tactic.bestMate': 'da mate',
      'tactic.bestCapture': `captura ${acc(String(bp.captured))} en ${bp.square}`,
      'tactic.bestPromote': `corona el peón en ${bp.square}`,
      'tactic.bestCheck': `da jaque desde ${bp.square}`,
      'tactic.bestFork': `crea un tenedor contra ${acc(String(bp.target))} en ${bp.targetSquare}`,
      'tactic.bestPin': `clava ${acc(String(bp.pinned))} en ${bp.pinnedSquare}`,
      'tactic.bestEscape': `retira ${acc(String(bp.piece))} de ${bp.square} fuera de ataque`,
      'tactic.bestCastle': 'enroca para seguridad del rey y actividad de la torre',
      'tactic.bestThreat': `amenaza con capturar ${acc(String(bp.threat))} en ${bp.threatSquare}`,
      'tactic.bestDefend': `defiende ${acc(String(bp.piece))} en ${bp.square}`,
      'tactic.bestBlock': `para la amenaza en ${bp.victimSquare} defendiendo ${bp.square}`,
      'tactic.bestDevelop': `desarrolla ${acc(String(bp.piece))} a ${bp.square}`,
      'tactic.bestPositional': 'mejora la posición sin perder material',
    },
    fr: {
      'tactic.bestMate': 'donne mat',
      'tactic.bestCapture': `prend ${acc(String(bp.captured))} en ${bp.square}`,
      'tactic.bestPromote': `promet le pion en ${bp.square}`,
      'tactic.bestCheck': `donne échec depuis ${bp.square}`,
      'tactic.bestFork': `crée une fourchette contre ${acc(String(bp.target))} en ${bp.targetSquare}`,
      'tactic.bestPin': `cloue ${acc(String(bp.pinned))} en ${bp.pinnedSquare}`,
      'tactic.bestEscape': `retire ${acc(String(bp.piece))} de ${bp.square} hors d’attaque`,
      'tactic.bestCastle': 'roque pour la sécurité du roi et l’activité de la tour',
      'tactic.bestThreat': `menace de prendre ${acc(String(bp.threat))} en ${bp.threatSquare}`,
      'tactic.bestDefend': `défend ${acc(String(bp.piece))} en ${bp.square}`,
      'tactic.bestBlock': `pare la menace en ${bp.victimSquare} en défendant ${bp.square}`,
      'tactic.bestDevelop': `développe ${acc(String(bp.piece))} en ${bp.square}`,
      'tactic.bestPositional': 'améliore la position sans perte de matériel',
    },
  };

  const replyPrefix = tp.reply ? `${String(tp.reply)}: ` : '';
  const THREAT: Record<Language, string> = {
    ru: insight.threatKey === 'tactic.threatCapture'
      ? `${replyPrefix}${gen(String(tp.attacker))} с ${tp.from} забирает ${acc(String(tp.victim))} на ${tp.square}`
      : (tp.reply ? `Сильнейший ответ соперника: ${String(tp.reply)}` : ''),
    en: insight.threatKey === 'tactic.threatCapture'
      ? `${replyPrefix}the ${nom(String(tp.attacker))} from ${tp.from} captures the ${nom(String(tp.victim))} on ${tp.square}`
      : (tp.reply ? `Opponent's strongest reply: ${String(tp.reply)}` : ''),
    uk: insight.threatKey === 'tactic.threatCapture'
      ? `${replyPrefix}${gen(String(tp.attacker))} із ${tp.from} забирає ${acc(String(tp.victim))} на ${tp.square}`
      : (tp.reply ? `Найсильніша відповідь суперника: ${String(tp.reply)}` : ''),
    de: insight.threatKey === 'tactic.threatCapture'
      ? `${replyPrefix}auf ${tp.square} geht ${acc(String(tp.victim))} verloren (von ${tp.from})`
      : (tp.reply ? `Stärkste Gegnerantwort: ${String(tp.reply)}` : ''),
    es: insight.threatKey === 'tactic.threatCapture'
      ? `${replyPrefix}gana ${acc(String(tp.victim))} en ${tp.square} desde ${tp.from}`
      : (tp.reply ? `La respuesta más fuerte del rival: ${String(tp.reply)}` : ''),
    fr: insight.threatKey === 'tactic.threatCapture'
      ? `${replyPrefix}gagne ${acc(String(tp.victim))} en ${tp.square} depuis ${tp.from}`
      : (tp.reply ? `La meilleure réponse de l’adversaire : ${String(tp.reply)}` : ''),
  };

  return {
    consequence: CONSEQ[language][insight.consequenceKey] ?? CONSEQ[language]['tactic.consequenceSolid'],
    bestPurpose: BESTP[language][insight.bestPurposeKey] ?? BESTP[language]['tactic.bestPositional'],
    threat: insight.threatKey ? THREAT[language] : '',
    tags: insight.tags.map((tag) => insightTagLabel(tag, language)).filter(Boolean),
  };
}
