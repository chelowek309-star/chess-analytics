import { Chess } from 'chess.js';
import type { Language, MoveEvaluation } from '@/types';
import { extractFeatures } from './features';
import { diagnoseMove, type Motif } from './motifs';
import { buildPlan } from './planner';
import { getBookVerdict } from './learning';
import type { LocalizedText } from '@/types';

export interface MoveNarration {
  /** Rich explanation of what happened, including tactical/strategic motifs */
  whatHappened: string;
  /** Short plan for the side to move after this ply */
  plan: string;
  /** Motif chips for the UI */
  tags: string[];
}

const MOTIF_TEXT: Record<string, LocalizedText> = {
  'motif.fork': { ru: 'вилка', en: 'fork', uk: 'вилка', de: 'Gabel', es: 'Tenedor', fr: 'Fourchette' },
  'motif.pin': { ru: 'связка', en: 'pin', uk: 'звʼязка', de: 'Fesselung', es: 'Clavada', fr: 'Clouage' },
  'motif.skewer': { ru: 'протыкание', en: 'skewer', uk: 'протикання', de: 'Spieß', es: 'Ensartada', fr: 'Brochette' },
  'motif.sacrifice': { ru: 'жертва', en: 'sacrifice', uk: 'жертва', de: 'Opfer', es: 'Sacrificio', fr: 'Sacrifice' },
  'motif.promotion': { ru: 'превращение пешки', en: 'pawn promotion', uk: 'перетворення пішки', de: 'Bauernumwandlung', es: 'Promoción del peón', fr: 'Promotion du pion' },
  'motif.castle': { ru: 'рокировка', en: 'castling', uk: 'рокіровка', de: 'Rochade', es: 'Enroque', fr: 'Roque' },
  'motif.passedPawn': { ru: 'проходная пешка', en: 'passed pawn', uk: 'прохідний пішак', de: 'Freibauer', es: 'Peón pasado', fr: 'Pion passé' },
  'motif.openFile': { ru: 'ладья на открытой линии', en: 'rook on an open file', uk: 'тура на відкритій лінії', de: 'Turm auf offener Linie', es: 'Torre en columna abierta', fr: 'Tour sur colonne ouverte' },
  'motif.enemyHanging': { ru: 'подставка соперника', en: 'hanging enemy piece', uk: 'підставка суперника', de: 'Hängende gegnerische Figur', es: 'Pieza rival colgante', fr: 'Pièce adverse pendante' },
  'motif.ownHanging': { ru: 'собственная подставка', en: 'hanging own piece', uk: 'власна підставка', de: 'Hängende eigene Figur', es: 'Pieza propia colgante', fr: 'Pièce propre pendante' },
};

// Accusative (object) and nominative-with-article (subject) piece names per language.
const PIECE_ACC: Record<Language, Record<string, string>> = {
  ru: { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' },
  en: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
  uk: { p: 'пішку', n: 'коня', b: 'слона', r: 'туру', q: 'ферзя', k: 'короля' },
  de: { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' },
  es: { p: 'al peón', n: 'al caballo', b: 'al alfil', r: 'a la torre', q: 'a la dama', k: 'al rey' },
  fr: { p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi' },
};
const PIECE_SUBJ: Record<Language, Record<string, string>> = {
  ru: PIECE_ACC.ru,
  en: PIECE_ACC.en,
  uk: { p: 'пішка', n: 'кінь', b: 'слон', r: 'тура', q: 'ферзь', k: 'король' },
  de: { p: 'der Bauer', n: 'der Springer', b: 'der Läufer', r: 'der Turm', q: 'die Dame', k: 'der König' },
  es: { p: 'el peón', n: 'el caballo', b: 'el alfil', r: 'la torre', q: 'la dama', k: 'el rey' },
  fr: { p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi' },
};
// Ukrainian dative, used by the "threatens X" sentence.
const PIECE_DAT_UK: Record<string, string> = { p: 'пішці', n: 'коню', b: 'слону', r: 'турі', q: 'ферзеві', k: 'королю' };

export function narrateMove(evaluation: MoveEvaluation, language: Language, baseText?: string): MoveNarration {
  const T = (table: Record<Language, string>): string => table[language];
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
    if (label) tags.push(label[language]);
    if (m.key === 'motif.fork' && m.square) {
      sentences.push(T({
        ru: `Фигура с ${m.square} создаёт вилку на ${m.target}.`,
        en: `The piece on ${m.square} delivers a fork on ${m.target}.`,
        uk: `Фігура з ${m.square} створює вилку на ${m.target}.`,
        de: `Die Figur auf ${m.square} richtet eine Gabel auf ${m.target} ein.`,
        es: `La pieza en ${m.square} crea un tenedor en ${m.target}.`,
        fr: `La pièce en ${m.square} crée une fourchette en ${m.target}.`,
      }));
    } else if (m.key === 'motif.pin' && m.square) {
      sentences.push(T({
        ru: `Возникает связка на ${m.square} ${m.target ? `против ${m.target}` : ''}.`,
        en: `A pin appears on ${m.square}${m.target ? ` against ${m.target}` : ''}.`,
        uk: `Виникає звʼязка на ${m.square} ${m.target ? `проти ${m.target}` : ''}.`,
        de: `Auf ${m.square} entsteht eine Fesselung${m.target ? ` gegen ${m.target}` : ''}.`,
        es: `Aparece una clavada en ${m.square}${m.target ? ` contra ${m.target}` : ''}.`,
        fr: `Un clouage apparaît en ${m.square}${m.target ? ` contre ${m.target}` : ''}.`,
      }));
    } else if (m.key === 'motif.skewer' && m.square) {
      sentences.push(T({
        ru: `Удар на ${m.square} протыкает линию до ${targetLabel(m.target, 'ru')}.`,
        en: `The strike on ${m.square} skewer-attacks through to ${targetLabel(m.target, 'en')}.`,
        uk: `Удар на ${m.square} протикає лінію до ${targetLabel(m.target, 'uk')}.`,
        de: `Der Stoß auf ${m.square} durchsticht die Linie bis zu ${targetLabel(m.target, 'de')}.`,
        es: `El golpe en ${m.square} ensarta la línea hasta ${targetLabel(m.target, 'es')}.`,
        fr: `Le coup en ${m.square} enfile la ligne jusqu’à ${targetLabel(m.target, 'fr')}.`,
      }));
    } else if (m.key === 'motif.sacrifice') {
      sentences.push(T({
        ru: 'Ход жертвует материал ради инициативы или вскрытия линий.',
        en: 'The move sacrifices material for initiative or to open lines.',
        uk: 'Хід жертвує матеріал заради ініціативи або відкриття ліній.',
        de: 'Der Zug opfert Material für Initiative oder Linienöffnung.',
        es: 'La jugada sacrifica material por la iniciativa o la apertura de líneas.',
        fr: 'Le coup sacrifie du matériel pour l’initiative ou l’ouverture de lignes.',
      }));
    } else if (m.key === 'motif.promotion' && m.square) {
      sentences.push(T({
        ru: `Пешка на ${m.square} превращается в фигуру.`,
        en: `The pawn on ${m.square} promotes.`,
        uk: `Пішка на ${m.square} перетворюється на фігуру.`,
        de: `Der Bauer auf ${m.square} wandelt sich in eine Figur um.`,
        es: `El peón en ${m.square} se corona como pieza.`,
        fr: `Le pion en ${m.square} se promeut en pièce.`,
      }));
    } else if (m.key === 'motif.castle') {
      sentences.push(T({
        ru: 'Рокировка уводит короля в безопасность и включает ладью.',
        en: 'Castling secures the king and activates a rook.',
        uk: 'Рокіровка відводить короля в безпеку і вводить туру.',
        de: 'Die Rochade bringt den König in Sicherheit und aktiviert einen Turm.',
        es: 'El enroque pone al rey a salvo y activa una torre.',
        fr: 'Le roque met le roi en sécurité et active une tour.',
      }));
    }
  }

  const me = afterMe === 'w' ? features.white : features.black;
  const them = afterMe === 'w' ? features.black : features.white;
  const ownHang = me.hanging[0];
  const enemyHang = [...them.hanging].sort((a, b) => b.value - a.value)[0];

  if (evaluation.quality === 'blunder' || evaluation.quality === 'mistake') {
    if (ownHang) {
      sentences.push(T({
        ru: `После хода ${PIECE_ACC.ru[ownHang.piece] ?? 'фигура'} на ${ownHang.square} остаётся под боем.`,
        en: `After the move, the ${PIECE_ACC.en[ownHang.piece] ?? 'piece'} on ${ownHang.square} is left hanging.`,
        uk: `Після ходу ${PIECE_ACC.uk[ownHang.piece] ?? 'фігура'} на ${ownHang.square} залишається під боєм.`,
        de: `Nach dem Zug hängt ${PIECE_SUBJ.de[ownHang.piece] ?? 'eine Figur'} auf ${ownHang.square} ohne Schutz.`,
        es: `Tras la jugada, ${PIECE_SUBJ.es[ownHang.piece] ?? 'la pieza'} en ${ownHang.square} queda colgante.`,
        fr: `Après le coup, ${PIECE_SUBJ.fr[ownHang.piece] ?? 'la pièce'} en ${ownHang.square} reste pendante.`,
      }));
      tags.push(T({
        ru: 'подставка', en: 'hanging piece', uk: 'підставка', de: 'hängende Figur',
        es: 'pieza colgante', fr: 'pièce pendante',
      }));
    }
    if (me.kingShield <= 1 && features.phase !== 'endgame') {
      sentences.push(T({
        ru: 'Пешечный щит короля ослаблен, что даёт сопернику цель для атаки.',
        en: 'The king’s pawn shield is weakened, giving the opponent an attacking target.',
        uk: 'Пішачковий щит короля послаблено, що дає супернику ціль для атаки.',
        de: 'Der Bauernschild des Königs ist geschwächt — ein Angriffsziel für den Gegner.',
        es: 'La barrera de peones del rey está debilitada, lo que da al rival un objetivo de ataque.',
        fr: 'Le bouclier de pions du roi est affaibli, ce qui offre une cible d’attaque à l’adversaire.',
      }));
    }
  }

  if (evaluation.quality === 'brilliant' || evaluation.quality === 'great') {
    if (enemyHang) {
      sentences.push(T({
        ru: `Создана угроза ${PIECE_ACC.ru[enemyHang.piece] ?? 'фигуре'} на ${enemyHang.square}.`,
        en: `Threatens the ${PIECE_ACC.en[enemyHang.piece] ?? 'piece'} on ${enemyHang.square}.`,
        uk: `Створено загрозу ${PIECE_DAT_UK[enemyHang.piece] ?? 'фігурі'} на ${enemyHang.square}.`,
        de: `Droht, ${PIECE_ACC.de[enemyHang.piece] ?? 'die Figur'} auf ${enemyHang.square} zu schlagen.`,
        es: `Amenaza ${PIECE_ACC.es[enemyHang.piece] ?? 'la pieza'} en ${enemyHang.square}.`,
        fr: `Menace ${PIECE_ACC.fr[enemyHang.piece] ?? 'la pièce'} en ${enemyHang.square}.`,
      }));
    }
    if (me.mobility > them.mobility + 6) {
      sentences.push(T({
        ru: 'Подвижность фигур резко выросла, соперник ограничен в защите.',
        en: 'Piece mobility jumps and the opponent is tied down.',
        uk: 'Рухливість фігур різко зросла, суперник обмежений у захисті.',
        de: 'Die Figurenmobilität steigt stark, der Gegner ist in der Verteidigung eingeschränkt.',
        es: 'La movilidad de las piezas aumenta bruscamente y el rival queda limitado en defensa.',
        fr: 'La mobilité des pièces augmente nettement, l’adversaire est limité en défense.',
      }));
    }
  }

  const strategicMotif = strategic[0];
  if (sentences.length === 0 && strategicMotif) {
    const s = MOTIF_TEXT[strategicMotif.key];
    if (s) tags.push(s[language]);
    if (strategicMotif.key === 'motif.passedPawn' && strategicMotif.square) {
      sentences.push(T({
        ru: `Появилась проходная пешка на ${strategicMotif.square} — долгосрочный актив.`,
        en: `A passed pawn on ${strategicMotif.square} creates a long-term asset.`,
        uk: `Зʼявилася прохідна пішка на ${strategicMotif.square} — довгостроковий актив.`,
        de: `Ein Freibauer auf ${strategicMotif.square} entsteht — ein langfristiges Aktivum.`,
        es: `Aparece un peón pasado en ${strategicMotif.square}: un activo a largo plazo.`,
        fr: `Un pion passé apparaît en ${strategicMotif.square} — un atout à long terme.`,
      }));
    } else if (strategicMotif.key === 'motif.openFile' && strategicMotif.square) {
      sentences.push(T({
        ru: `Ладья на ${strategicMotif.square} занимает открытую линию.`,
        en: `The rook on ${strategicMotif.square} occupies an open file.`,
        uk: `Тура на ${strategicMotif.square} займає відкриту лінію.`,
        de: `Der Turm auf ${strategicMotif.square} besetzt eine offene Linie.`,
        es: `La torre en ${strategicMotif.square} ocupa una columna abierta.`,
        fr: `La tour en ${strategicMotif.square} occupe une colonne ouverte.`,
      }));
    }
  }

  // Catalog-trained opening-book verdict for the played move.
  const book = getBookVerdict(evaluation.fenBefore, evaluation.san);
  if ((book.status === 'mainline' || book.status === 'book') && book.total >= 20) {
    tags.push(T({
      ru: 'книжный ход', en: 'book move', uk: 'книжний хід', de: 'Buchzug',
      es: 'jugada de libro', fr: 'coup de livre',
    }));
  } else if (book.status === 'rare') {
    tags.push(T({
      ru: 'редкий ход', en: 'rare move', uk: 'рідкісний хід', de: 'seltener Zug',
      es: 'jugada rara', fr: 'coup rare',
    }));
    if (evaluation.quality === 'mistake' || evaluation.quality === 'blunder' || evaluation.quality === 'inaccuracy') {
      sentences.push(T({
        ru: `Ход не входит в книжный топ каталога (позиция встречалась в ${book.total} партиях).`,
        en: `This move is outside the catalog book top (the position occurred in ${book.total} games).`,
        uk: `Хід не входить до книжкового топу каталогу (позиція зустрічалася в ${book.total} партіях).`,
        de: `Der Zug gehört nicht zum Buchtop des Katalogs (die Stellung kam in ${book.total} Partien vor).`,
        es: `La jugada no está en el top de libro del catálogo (la posición apareció en ${book.total} partidas).`,
        fr: `Le coup n’est pas dans le top de livre du catalogue (la position est apparue dans ${book.total} parties).`,
      }));
    }
  }

  // Append factual change in material balance when significant
  const beforeFeatures = extractFeatures(evaluation.fenBefore, evaluation.ply);
  const swing = features.materialBalance - beforeFeatures.materialBalance;
  if (Math.abs(swing) >= 1) {
    const who: Record<Language, string> = {
      ru: swing > 0 ? 'белые' : 'чёрные',
      en: swing > 0 ? 'White' : 'Black',
      uk: swing > 0 ? 'білі' : 'чорні',
      de: swing > 0 ? 'Weiß' : 'Schwarz',
      es: swing > 0 ? 'las blancas' : 'las negras',
      fr: swing > 0 ? 'les blancs' : 'les noirs',
    };
    sentences.push(T({
      ru: `Материальный баланс сместился на ${Math.abs(swing)} в пользу ${who.ru}.`,
      en: `Material balance shifts by ${Math.abs(swing)} in ${who.en}’s favour.`,
      uk: `Матеріальний баланс змістився на ${Math.abs(swing)} на користь ${who.uk}.`,
      de: `Die Materialbilanz verschiebt sich um ${Math.abs(swing)} zugunsten von ${who.de}.`,
      es: `El balance material se desplaza ${Math.abs(swing)} a favor de ${who.es}.`,
      fr: `Le bilan matériel bascule de ${Math.abs(swing)} en faveur de ${who.fr}.`,
    }));
  }

  const whatHappened = sentences.length
    ? [...new Set(sentences)].join(' ')
    : (baseText ?? T({
      ru: 'Позиционное улучшение без немедленной тактической угрозы.',
      en: 'A positional improvement with no immediate tactical threat.',
      uk: 'Позиційне поліпшення без негайної тактичної загрози.',
      de: 'Eine positionelle Verbesserung ohne unmittelbare taktische Drohung.',
      es: 'Una mejora posicional sin amenaza táctica inmediata.',
      fr: 'Une amélioration positionnelle sans menace tactique immédiate.',
    }));

  return { whatHappened, plan: plan.summary, tags: [...new Set(tags)].slice(0, 3) };
}

function targetLabel(target: string | undefined, language: Language): string {
  if (!target) {
    const BEHIND: Record<Language, string> = {
      ru: 'дальней фигуры', en: 'a piece behind', uk: 'дальньої фігури',
      de: 'eine dahinterstehende Figur', es: 'una pieza detrás', fr: 'une pièce derrière',
    };
    return BEHIND[language];
  }
  return target;
}

export function collectMotifs(evaluation: MoveEvaluation): Motif[] {
  try {
    return diagnoseMove(new Chess(evaluation.fenBefore), new Chess(evaluation.fenAfter), evaluation.uci, evaluation.bestMove).played;
  } catch {
    return [];
  }
}
