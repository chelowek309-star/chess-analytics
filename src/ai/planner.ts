import type { Language } from '@/types';
import type { PositionFeatures, SideFeatures } from './features';
import type { Motif } from './motifs';

export interface Plan {
  goals: string[];
  focusSquares: string[];
  summary: string;
}

const PIECE_ACC: Record<Language, Record<string, string>> = {
  ru: { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' },
  en: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
  uk: { p: 'пішку', n: 'коня', b: 'слона', r: 'туру', q: 'ферзя', k: 'короля' },
  de: { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' },
  es: { p: 'al peón', n: 'al caballo', b: 'al alfil', r: 'a la torre', q: 'a la dama', k: 'al rey' },
  fr: { p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi' },
};
const capFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function sideOf(features: PositionFeatures, color: 'w' | 'b'): SideFeatures {
  return color === 'w' ? features.white : features.black;
}

/** Strategic plan distilled from concrete position features, not from a language model. */
export function buildPlan(features: PositionFeatures, color: 'w' | 'b', language: Language, motifs: Motif[] = []): Plan {
  const me = sideOf(features, color);
  const them = sideOf(features, color === 'w' ? 'b' : 'w');
  const T = (table: Record<Language, string>): string => table[language];
  const goals: string[] = [];
  const focus: string[] = [];

  if (me.hanging.length) {
    const h = me.hanging[0];
    goals.push(T({
      ru: `Защитить ${PIECE_ACC.ru[h.piece] ?? 'фигуру'} на ${h.square}: она под боем без достаточной защиты.`,
      en: `Protect the ${PIECE_ACC.en[h.piece] ?? 'piece'} on ${h.square}: it is attacked without enough defence.`,
      uk: `Захистити ${PIECE_ACC.uk[h.piece] ?? 'фігуру'} на ${h.square}: загроза без достатнього захисту.`,
      de: `${capFirst(PIECE_ACC.de[h.piece] ?? 'die Figur')} auf ${h.square} schützen: unter Angriff ohne ausreichende Deckung.`,
      es: `Defender ${PIECE_ACC.es[h.piece] ?? 'la pieza'} en ${h.square}: está bajo ataque sin defensa suficiente.`,
      fr: `Défendre ${PIECE_ACC.fr[h.piece] ?? 'la pièce'} en ${h.square} : sous attaque, défense insuffisante.`,
    }));
    focus.push(h.square);
  }

  const enemyHang = [...them.hanging].sort((a, b) => b.value - a.value)[0];
  if (enemyHang) {
    goals.push(T({
      ru: `Забрать или принудить защитить ${PIECE_ACC.ru[enemyHang.piece] ?? 'фигуру'} на ${enemyHang.square}.`,
      en: `Win or force the defence of the ${PIECE_ACC.en[enemyHang.piece] ?? 'piece'} on ${enemyHang.square}.`,
      uk: `Забрати або змусити захистити ${PIECE_ACC.uk[enemyHang.piece] ?? 'фігуру'} на ${enemyHang.square}.`,
      de: `${capFirst(PIECE_ACC.de[enemyHang.piece] ?? 'die Figur')} auf ${enemyHang.square} gewinnen oder den Gegner zur Deckung zwingen.`,
      es: `Capturar o forzar la defensa de ${PIECE_ACC.es[enemyHang.piece] ?? 'la pieza'} en ${enemyHang.square}.`,
      fr: `Gagner ou forcer la défense de ${PIECE_ACC.fr[enemyHang.piece] ?? 'la pièce'} en ${enemyHang.square}.`,
    }));
    focus.push(enemyHang.square);
  }

  if (features.phase === 'opening') {
    if (me.developedMinors < 3) {
      goals.push(T({
        ru: 'Завершить развитие лёгких фигур и не задерживать короля в центре.',
        en: 'Finish developing the minor pieces and get the king to safety.',
        uk: 'Завершити розвиток легких фігур і не затримувати короля в центрі.',
        de: 'Leichtfiguren entwickeln und den König nicht im Zentrum lassen.',
        es: 'Completar el desarrollo de las piezas menores y no mantener al rey en el centro.',
        fr: 'Terminer le développement des pièces mineures sans laisser le roi au centre.',
      }));
    }
    if (!me.castled && features.phaseIndex < 0.35) {
      goals.push(T({
        ru: 'Сделать рокировку и ввести ладьи в игру.',
        en: 'Castle and connect the rooks.',
        uk: 'Зробити рокіровку і ввести тури в гру.',
        de: 'Rochieren und die Türme ins Spiel bringen.',
        es: 'Enrocar y poner las torres en juego.',
        fr: 'Roquer et mettre les tours en jeu.',
      }));
    }
    if (me.centerPawns < 1 && me.pawns >= 7) {
      goals.push(T({
        ru: 'Закрепиться в центре пешками, не отдавая d4/e4 (d5/e5) без компенсации.',
        en: 'Stake a claim in the centre with pawns, without conceding d4/e4 (d5/e5).',
        uk: 'Закріпитися в центрі пішаками, не віддаючи d4/e4 (d5/e5) без компенсації.',
        de: 'Im Zentrum mit Bauern Fuß fassen, ohne d4/e4 (d5/e5) unkompensiert abzugeben.',
        es: 'Afirmar el centro con peones, sin ceder d4/e4 (d5/e5) sin compensación.',
        fr: 'S’implanter au centre avec les pions, sans céder d4/e4 (d5/e5) sans compensation.',
      }));
    }
  }

  if (me.openFileRooks > 0 || me.semiOpenFileRooks > 0) {
    goals.push(T({
      ru: 'Удвоить ладьи на открытой линии и проникнуть на 7-й ряд.',
      en: 'Doubling rooks on the open file and invade the seventh rank.',
      uk: 'Подвоїти тури на відкритій лінії та проникнути на 7-й розряд.',
      de: 'Türme auf der offenen Linie verdoppeln und auf die 7. Reihe eindringen.',
      es: 'Doblar las torres en la columna abierta e invadir la séptima fila.',
      fr: 'Doubler les tours sur la colonne ouverte et pénétrer en septième rangée.',
    }));
  } else if (features.phase === 'middlegame' && me.rooks > 0) {
    goals.push(T({
      ru: 'Вскрыть линию для ладей, чтобы подключить их к атаке.',
      en: 'Open a file for the rooks to join the play.',
      uk: 'Відкрити лінію для тур, щоб підключити їх до атаки.',
      de: 'Eine Linie für die Türme öffnen, um sie ins Spiel zu bringen.',
      es: 'Abrir una columna para las torres e incorporarlas al juego.',
      fr: 'Ouvrir une colonne pour les tours afin de les mettre en jeu.',
    }));
  }

  if (me.passedPawns > 0) {
    goals.push(T({
      ru: 'Продвинуть проходную пешку и поддержать её фигурами.',
      en: 'Push the passed pawn with piece support.',
      uk: 'Просунути прохідного пішака та підтримати його фігурами.',
      de: 'Den Freibauern vorrücken und mit Figuren unterstützen.',
      es: 'Avanzar el peón pasado con apoyo de las piezas.',
      fr: 'Avancer le pion passé avec le soutien des pièces.',
    }));
  }
  if (me.doubledPawns > 0) {
    goals.push(T({
      ru: 'Избежать образования новых сдвоенных пешек и разменять слабую пару.',
      en: 'Avoid new doubled pawns and trade off the weak pair.',
      uk: 'Уникати утворення нових здвоєних пішаків та розміняти слабку пару.',
      de: 'Neue Doppelbauern vermeiden und das schwache Paar abtauschen.',
      es: 'Evitar nuevos peones doblados y cambiar la pareja débil.',
      fr: 'Éviter de nouveaux pions doublés et échanger la paire faible.',
    }));
  }
  if (me.isolatedPawns > 0 && features.phase !== 'opening') {
    goals.push(T({
      ru: 'Не отстаивать изолированную пешку ценой пассивности фигур.',
      en: 'Do not tie passive pieces to defending an isolated pawn.',
      uk: 'Не відстоювати ізольованого пішака ціною пасивності фігур.',
      de: 'Einen isolierten Bauern nicht auf Kosten passiver Figuren verteidigen.',
      es: 'No defender un peón aislado a costa de la pasividad de las piezas.',
      fr: 'Ne pas défendre un pion isolé au prix de la passivité des pièces.',
    }));
  }
  if (me.bishopPair && features.phaseIndex > 0.2) {
    goals.push(T({
      ru: 'Сохранить пару слонов: на открытой доске она даёт долгую инициативу.',
      en: 'Keep the bishop pair: it brings lasting initiative on an open board.',
      uk: 'Зберегти пару слонів: на відкритій дошці вона дає тривалу ініціативу.',
      de: 'Das Läuferpaar behalten: Auf offenem Brett bringt es dauerhafte Initiative.',
      es: 'Conservar la pareja de alfiles: en tablero abierto da iniciativa duradera.',
      fr: 'Conserver la paire de fous : sur échiquier ouvert, elle donne une initiative durable.',
    }));
  }
  if (them.kingShield <= 1 && features.phase !== 'endgame') {
    goals.push(T({
      ru: 'Усилить давление на ослабленного короля соперника.',
      en: 'Increase pressure on the opponent’s exposed king.',
      uk: 'Посилювати тиск на послабленого короля суперника.',
      de: 'Den Druck auf den geschwächten König des Gegners erhöhen.',
      es: 'Aumentar la presión sobre el rey rival debilitado.',
      fr: 'Accroître la pression sur le roi adverse affaibli.',
    }));
  }
  if (me.kingShield <= 1 && features.phase !== 'endgame') {
    goals.push(T({
      ru: 'Укрепить пешечный щит собственного короля.',
      en: 'Repair the pawn shield around your own king.',
      uk: 'Зміцнити пішачковий щит власного короля.',
      de: 'Den Bauernschild um den eigenen König reparieren.',
      es: 'Reforzar la barrera de peones de su propio rey.',
      fr: 'Réparer le bouclier de pions de son propre roi.',
    }));
  }
  if (me.seventhRankRooks > 0) {
    goals.push(T({
      ru: 'Использовать ладью на 7-м ряду против пешек и короля.',
      en: 'Use the seventh-rank rook against enemy pawns and king.',
      uk: 'Використати туру на 7-му розряді проти пішаків і короля.',
      de: 'Den Turm auf der 7. Reihe gegen Bauern und König einsetzen.',
      es: 'Usar la torre de la séptima fila contra peones y rey.',
      fr: 'Utiliser la tour de septième rangée contre les pions et le roi.',
    }));
  }

  for (const m of motifs) {
    if (m.side !== color) continue;
    if (m.key === 'motif.fork' && m.square) {
      goals.push(T({
        ru: `Искать вилку с поля ${m.square}.`,
        en: `Look for a fork from ${m.square}.`,
        uk: `Шукати вилку з поля ${m.square}.`,
        de: `Eine Gabel von ${m.square} suchen.`,
        es: `Buscar un tenedor desde ${m.square}.`,
        fr: `Chercher une fourchette depuis ${m.square}.`,
      }));
      focus.push(m.square);
    }
    if (m.key === 'motif.pin' && m.square) {
      goals.push(T({
        ru: `Использовать связку фигуры на ${m.square}.`,
        en: `Exploit the pin on ${m.square}.`,
        uk: `Використати звʼязку фігури на ${m.square}.`,
        de: `Die Fesselung auf ${m.square} ausnutzen.`,
        es: `Explotar la clavada en ${m.square}.`,
        fr: `Exploiter le clouage en ${m.square}.`,
      }));
      focus.push(m.square);
    }
  }

  // Keep top 3 most specific goals, avoid duplicate text
  const unique = [...new Set(goals)].slice(0, 3);
  if (unique.length === 0) {
    unique.push(T({
      ru: 'Улучшить худшую фигуру и сохранить равновесие материала.',
      en: 'Improve your worst piece and maintain material balance.',
      uk: 'Поліпшити найгіршу фігуру та зберегти рівновагу матеріалу.',
      de: 'Die schlechteste Figur verbessern und das Materialgleichgewicht halten.',
      es: 'Mejorar su peor pieza y mantener el equilibrio material.',
      fr: 'Améliorer sa pire pièce et conserver l’équilibre matériel.',
    }));
  }
  const summary = unique[0];
  return { goals: unique, focusSquares: [...new Set(focus)].slice(0, 3), summary };
}
