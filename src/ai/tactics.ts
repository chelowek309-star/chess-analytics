import { Chess, type Square } from 'chess.js';
import { extractFeatures } from './features';
import { diagnoseMove, type Motif } from './motifs';
import { captureSummary, seeCapture, type CaptureIdea } from './see';
import type { LocalizedText } from '../types';

export interface TacticFinding {
  key: string;
  side: 'w' | 'b';
  severity: 'winning' | 'equal' | 'losing' | 'info';
  cp: number;
  label: LocalizedText;
  detail: LocalizedText;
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

// Attacker (subject) and victim (object) names per language. RU/EN keep the legacy forms byte-identical.
const PIECE_ATT: Record<string, Record<string, string>> = {
  ru: { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' },
  en: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
  uk: { p: 'пішка', n: 'кінь', b: 'слон', r: 'тура', q: 'ферзь', k: 'король' },
  de: { p: 'der Bauer', n: 'der Springer', b: 'der Läufer', r: 'der Turm', q: 'die Dame', k: 'der König' },
  es: { p: 'el peón', n: 'el caballo', b: 'el alfil', r: 'la torre', q: 'la dama', k: 'el rey' },
  fr: { p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi' },
};
const PIECE_VIC: Record<string, Record<string, string>> = {
  ru: { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' },
  en: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
  uk: { p: 'пішку', n: 'коня', b: 'слона', r: 'туру', q: 'ферзя', k: 'короля' },
  de: { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' },
  es: { p: 'al peón', n: 'al caballo', b: 'al alfil', r: 'a la torre', q: 'a la dama', k: 'al rey' },
  fr: { p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi' },
};
const PIECE_NOM_BARE: Record<string, Record<string, string>> = {
  uk: { p: 'пішка', n: 'кінь', b: 'слон', r: 'тура', q: 'ферзь', k: 'король' },
  de: { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' },
  es: { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' },
  fr: { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' },
};

const MOTIF_LABEL: Record<string, LocalizedText> = {
  'motif.fork': { ru: 'Вилка', en: 'Fork', uk: 'Вилка', de: 'Gabel', es: 'Tenedor', fr: 'Fourchette' },
  'motif.pin': { ru: 'Связка', en: 'Pin', uk: 'Звʼязка', de: 'Fesselung', es: 'Clavada', fr: 'Clouage' },
  'motif.skewer': { ru: 'Протыкание', en: 'Skewer', uk: 'Протикання', de: 'Spieß', es: 'Ensartada', fr: 'Brochette' },
  'motif.sacrifice': { ru: 'Жертва', en: 'Sacrifice', uk: 'Жертва', de: 'Opfer', es: 'Sacrificio', fr: 'Sacrifice' },
  'motif.promotion': { ru: 'Превращение', en: 'Promotion', uk: 'Перетворення', de: 'Umwandlung', es: 'Coronación', fr: 'Promotion' },
  'motif.castle': { ru: 'Рокировка', en: 'Castling', uk: 'Рокіровка', de: 'Rochade', es: 'Enroque', fr: 'Roque' },
};

function withTurn(fen: string, turn: 'w' | 'b'): string {
  const parts = fen.split(' ');
  parts[1] = turn;
  if (parts.length > 3) parts[3] = '-'; // en-passant square is illegal for the flipped side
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
  const sideName: Record<string, string> = {
    ru: side === 'w' ? 'белые' : 'чёрные',
    en: side === 'w' ? 'White' : 'Black',
    uk: side === 'w' ? 'білі' : 'чорні',
    de: side === 'w' ? 'Weiß' : 'Schwarz',
    es: side === 'w' ? 'Las blancas' : 'Las negras',
    fr: side === 'w' ? 'Les blancs' : 'Les noirs',
  };
  const enemyName: Record<string, string> = {
    ru: enemy === 'w' ? 'белые' : 'чёрные',
    en: enemy === 'w' ? 'White' : 'Black',
    uk: enemy === 'w' ? 'білі' : 'чорні',
    de: enemy === 'w' ? 'Weiß' : 'Schwarz',
    es: enemy === 'w' ? 'las blancas' : 'las negras',
    fr: enemy === 'w' ? 'les blancs' : 'les noirs',
  };

  if (mateInOne) {
    findings.push({
      key: 'tactic.mateInOne', side, severity: 'winning', cp: 10000,
      label: {
        ru: 'Мат в один ход', en: 'Mate in one', uk: 'Мат в один хід', de: 'Matt in einem Zug',
        es: 'Mate en una jugada', fr: 'Mat en un coup',
      },
      detail: {
        ru: `${sideName.ru} могут объявить мат ходом ${mateInOne}.`,
        en: `${sideName.en} have mate in one with ${mateInOne}.`,
        uk: `${sideName.uk} можуть оголосити мат ходом ${mateInOne}.`,
        de: `${sideName.de} kann mit ${mateInOne} Matt setzen.`,
        es: `${sideName.es} pueden dar mate con ${mateInOne}.`,
        fr: `${sideName.fr} peuvent mater avec ${mateInOne}.`,
      },
      squares: [],
    });
  }
  if (opponentMateThreat) {
    findings.push({
      key: 'tactic.opponentMate', side: enemy, severity: 'losing', cp: -10000,
      label: {
        ru: 'Угроза мата', en: 'Mate threat', uk: 'Загроза мата', de: 'Mattdrohung',
        es: 'Amenaza de mate', fr: 'Menace de mat',
      },
      detail: {
        ru: `Если передать ход, ${enemyName.ru} объявят мат: ${opponentMateThreat}.`,
        en: `If we pass, ${enemyName.en} deliver mate with ${opponentMateThreat}.`,
        uk: `Якщо передати хід, ${enemyName.uk} оголосять мат: ${opponentMateThreat}.`,
        de: `Wenn wir den Zug übergeben, setzt ${enemyName.de} Matt: ${opponentMateThreat}.`,
        es: `Si pasamos el turno, ${enemyName.es} dan mate: ${opponentMateThreat}.`,
        fr: `Si l’on passe le tour, ${enemyName.fr} matent : ${opponentMateThreat}.`,
      },
      squares: [],
    });
  }

  for (const c of summary.winning.slice(0, 2)) {
    findings.push({
      key: 'tactic.winningCapture', side, severity: 'winning', cp: c.see,
      label: {
        ru: 'Выгодное взятие', en: 'Winning capture', uk: 'Вигідне взяття', de: 'Gewinnbringendes Schlagen',
        es: 'Captura ganadora', fr: 'Prise gagnante',
      },
      detail: {
        ru: `${c.from}→${c.to}: ${PIECE_ATT.ru[c.attacker]} берёт ${PIECE_VIC.ru[c.victim]}, чистый выигрыш ${(c.see / 100).toFixed(1)} пешки по SEE.`,
        en: `${c.from}→${c.to}: ${PIECE_ATT.en[c.attacker]} takes ${PIECE_VIC.en[c.victim]}, net ${(c.see / 100).toFixed(1)} pawns by SEE.`,
        uk: `${c.from}→${c.to}: ${PIECE_ATT.uk[c.attacker]} бере ${PIECE_VIC.uk[c.victim]}, чистий виграш ${(c.see / 100).toFixed(1)} пішки за SEE.`,
        de: `${c.from}→${c.to}: ${PIECE_ATT.de[c.attacker]} schlägt ${PIECE_VIC.de[c.victim]}, Netto ${(c.see / 100).toFixed(1)} Bauern nach SEE.`,
        es: `${c.from}→${c.to}: ${PIECE_ATT.es[c.attacker]} captura ${PIECE_VIC.es[c.victim]}, ganancia neta ${(c.see / 100).toFixed(1)} peones según SEE.`,
        fr: `${c.from}→${c.to}: ${PIECE_ATT.fr[c.attacker]} prend ${PIECE_VIC.fr[c.victim]}, gain net ${(c.see / 100).toFixed(1)} pions selon SEE.`,
      },
      squares: [c.from, c.to],
    });
  }
  for (const c of summary.losing.slice(0, 2)) {
    findings.push({
      key: 'tactic.badCapture', side, severity: 'losing', cp: c.see,
      label: {
        ru: 'Невыгодное взятие', en: 'Losing capture', uk: 'Невідгідне взяття', de: 'Verlierendes Schlagen',
        es: 'Captura perdedora', fr: 'Prise perdante',
      },
      detail: {
        ru: `${c.from}→${c.to}: размен завершится потерей ${(Math.abs(c.see) / 100).toFixed(1)} пешки по SEE.`,
        en: `${c.from}→${c.to}: the exchange loses ${(Math.abs(c.see) / 100).toFixed(1)} pawns by SEE.`,
        uk: `${c.from}→${c.to}: розмін завершиться втратою ${(Math.abs(c.see) / 100).toFixed(1)} пішки за SEE.`,
        de: `${c.from}→${c.to}: Der Abtausch kostet ${(Math.abs(c.see) / 100).toFixed(1)} Bauern nach SEE.`,
        es: `${c.from}→${c.to}: el cambio termina en pérdida de ${(Math.abs(c.see) / 100).toFixed(1)} peones según SEE.`,
        fr: `${c.from}→${c.to}: l’échange se termine par une perte de ${(Math.abs(c.see) / 100).toFixed(1)} pions selon SEE.`,
      },
      squares: [c.from, c.to],
    });
  }

  // Hanging pieces verified by SEE (cheapest attacker)
  const fenParts = fen.split(' ');
  const approxPly = (Number(fenParts[5] ?? 1) - 1) * 2 + (fenParts[1] === 'b' ? 1 : 0);
  const feat = extractFeatures(fen, approxPly);
  const hanging = [...feat.white.hanging, ...feat.black.hanging]
    .sort((a, b) => b.value - a.value)[0];
  if (hanging) {
    const defender = chess.get(hanging.square)?.color ?? enemy;
    const from = cheapestAttacker(chess, hanging.square, enemy);
    const see = from ? seeCapture(chess, from, hanging.square) : 0;
    if (see >= 80) {
      findings.push({
        key: 'tactic.hanging', side: enemy, severity: 'winning', cp: see,
        label: {
          ru: 'Подставка под удар', en: 'Hanging piece', uk: 'Підставка під удар', de: 'Hängende Figur',
          es: 'Pieza colgante', fr: 'Pièce pendante',
        },
        detail: {
          ru: `${defender === 'w' ? 'Белая' : 'Чёрная'} ${PIECE_ATT.ru[hanging.piece] ?? 'фигура'} на ${hanging.square} может быть взята с выгодой (${(see / 100).toFixed(1)} пешки).`,
          en: `The ${defender === 'w' ? 'white' : 'black'} ${PIECE_ATT.en[hanging.piece] ?? 'piece'} on ${hanging.square} can be won (${(see / 100).toFixed(1)} pawns).`,
          uk: `${PIECE_NOM_BARE.uk[hanging.piece] ?? 'фігура'} на ${hanging.square} можна взяти з вигодою (${(see / 100).toFixed(1)} пішки).`,
          de: `Die ${defender === 'w' ? 'weiße' : 'schwarze'} Figur auf ${hanging.square} (${PIECE_NOM_BARE.de[hanging.piece] ?? 'Figur'}) kann mit Gewinn genommen werden (${(see / 100).toFixed(1)} Bauern).`,
          es: `La pieza en ${hanging.square} (${PIECE_NOM_BARE.es[hanging.piece] ?? 'pieza'}) puede tomarse con ventaja (${(see / 100).toFixed(1)} peones).`,
          fr: `La pièce en ${hanging.square} (${PIECE_NOM_BARE.fr[hanging.piece] ?? 'pièce'}) peut être prise avec un gain (${(see / 100).toFixed(1)} pions).`,
        },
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
        label,
        detail: {
          ru: confirmed
            ? `Ход создал ${label.ru.toLowerCase()}${m.square ? ` на ${m.square}` : ''}; движок подтверждает идею как сильнейшую.`
            : `Идея ${label.ru.toLowerCase()}${m.square ? ` на ${m.square}` : ''} присутствует, но движок находит более сильное продолжение (потеря ${(played.loss / 100).toFixed(1)} пешки).`,
          en: confirmed
            ? `The move creates a ${label.en.toLowerCase()}${m.square ? ` on ${m.square}` : ''}; the engine confirms it as best.`
            : `A ${label.en.toLowerCase()}${m.square ? ` on ${m.square}` : ''} appears, but the engine prefers another move (loss ${(played.loss / 100).toFixed(1)} pawns).`,
          uk: confirmed
            ? `Хід створив ${label.uk.toLowerCase()}${m.square ? ` на ${m.square}` : ''}; движок підтверджує ідею як найсильнішу.`
            : `Ідея ${label.uk.toLowerCase()}${m.square ? ` на ${m.square}` : ''} присутня, але движок знаходить сильніше продовження (втрата ${(played.loss / 100).toFixed(1)} пішки).`,
          de: confirmed
            ? `Der Zug schafft: ${label.de}${m.square ? ` auf ${m.square}` : ''}; die Engine bestätigt die Idee als stärkste.`
            : `Die Idee ${label.de}${m.square ? ` auf ${m.square}` : ''} ist vorhanden, aber die Engine findet eine stärkere Fortsetzung (Verlust ${(played.loss / 100).toFixed(1)} Bauern).`,
          es: confirmed
            ? `La jugada crea: ${label.es}${m.square ? ` en ${m.square}` : ''}; el motor confirma la idea como la más fuerte.`
            : `La idea ${label.es}${m.square ? ` en ${m.square}` : ''} está presente, pero el motor encuentra una continuación más fuerte (pérdida de ${(played.loss / 100).toFixed(1)} peones).`,
          fr: confirmed
            ? `Le coup crée : ${label.fr}${m.square ? ` en ${m.square}` : ''} ; le moteur confirme l’idée comme la plus forte.`
            : `L’idée ${label.fr}${m.square ? ` en ${m.square}` : ''} est présente, mais le moteur trouve une continuation plus forte (perte de ${(played.loss / 100).toFixed(1)} pions).`,
        },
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
