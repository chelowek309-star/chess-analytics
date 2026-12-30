import { Chess, type Square } from 'chess.js';
import type { EngineScore, Language, LocalizedText } from '@/types';
import { stockfish } from '@/utils/stockfish';
import { assessPosition, type PositionalAssessment } from './evaluation';
import { analyzeTactics, type TacticalReport } from './tactics';

export interface DeepLine {
  rank: number;
  uci: string;
  san: string;
  score: EngineScore;
  pvUci: string[];
  pvSan: string;
  fenAfter: string;
}

export interface DeepComparison {
  playedSan: string;
  bestSan: string;
  lossCp: number;
  refutationSan: string;
  detail: LocalizedText;
}

export interface DeepReport {
  fen: string;
  depth: number;
  lines: DeepLine[];
  threatSan: string;
  threatSanLine: string;
  tactics: TacticalReport;
  factors: PositionalAssessment;
  explanations: Record<Language, string>;
  comparison?: DeepComparison;
}

function pvToSan(fen: string, pv: string[], limit = 6): { san: string[]; fenAfter: string } {
  const chess = new Chess(fen);
  const san: string[] = [];
  for (const uci of pv.slice(0, limit)) {
    if (uci.length < 4) break;
    try {
      const m = chess.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.slice(4) || undefined,
      });
      san.push(m.san);
    } catch { break; }
  }
  return { san, fenAfter: chess.fen() };
}

function scoreCp(score: EngineScore): number {
  return score.mate !== undefined ? Math.sign(score.mate) * 10000 : score.cp;
}

function formatScore(score: EngineScore, language: Language): string {
  if (score.mate !== undefined) {
    const n = Math.abs(score.mate);
    const MATE: Record<Language, string> = {
      ru: `мат за ${n}`,
      en: `mate in ${n}`,
      uk: `мат за ${n}`,
      de: `Matt in ${n}`,
      es: `mate en ${n}`,
      fr: `mat en ${n}`,
    };
    return MATE[language];
  }
  const cp = score.cp / 100;
  return `${cp >= 0 ? '+' : '−'}${Math.abs(cp).toFixed(1)}`;
}

/** On-demand deep analysis: MultiPV at higher depth + tactical verification + positional factors. */
export async function runDeepAnalysis(params: DeepAnalysisParams): Promise<DeepReport | null> {
  const { fen, depth = 13, count = 3, played, isCancelled } = params;
  if (!stockfish.isReady) return null;
  const evals = await stockfish.analyzeMultiPv(fen, count, depth).catch(() => []);
  if (isCancelled?.() || evals.length === 0) return null;

  const lines: DeepLine[] = [];
  for (let i = 0; i < evals.length; i++) {
    const e = evals[i];
    const uci = e.bestMove || e.pv[0] || '';
    if (uci.length < 4) continue;
    const { san, fenAfter } = pvToSan(fen, e.pv.length ? e.pv : [uci], 6);
    lines.push({
      rank: i + 1,
      uci,
      san: san[0] ?? uci,
      score: e,
      pvUci: e.pv,
      pvSan: san.join(' '),
      fenAfter,
    });
  }
  if (lines.length === 0) return null;

  const top = lines[0];
  const tactics = analyzeTactics(fen, played ? {
    fenBefore: played.fenBefore, fenAfter: played.fenAfter,
    uci: played.uci, bestUci: played.bestUci, loss: played.loss,
  } : undefined);
  const factors = assessPosition(top.fenAfter);

  // Opponent's best answer to the played move (concrete refutation) or to the top line
  let threatSan = '';
  let threatSanLine = '';
  let comparison: DeepComparison | undefined;
  const answerFen = (played && played.uci !== top.uci) ? played.fenAfter : top.fenAfter;
  const reply = await stockfish.analyzeMultiPv(answerFen, 1, Math.min(depth - 2, 11)).catch(() => []);
  if (!isCancelled?.() && reply.length > 0) {
    const { san } = pvToSan(answerFen, reply[0].pv, 4);
    threatSan = san[0] ?? reply[0].bestMove;
    threatSanLine = san.join(' ');
    if (played && played.uci !== top.uci) {
      const lossPawns = (played.loss / 100).toFixed(1);
      const lineSuffix = threatSanLine.includes(' ') ? ` (${threatSanLine})` : '';
      comparison = {
        playedSan: played.san,
        bestSan: top.san,
        lossCp: played.loss,
        refutationSan: threatSan,
        detail: {
          ru: `Вместо ${played.san} сильнее ${top.san} (${formatScore(top.score, 'ru')}). После ${played.san} у соперника есть конкретный ответ ${threatSan}${lineSuffix}; потеря точности ≈ ${lossPawns} пешки.`,
          en: `Instead of ${played.san}, ${top.san} is stronger (${formatScore(top.score, 'en')}). After ${played.san}, the opponent has ${threatSan}${lineSuffix}; accuracy loss ≈ ${lossPawns} pawns.`,
          uk: `Замість ${played.san} сильніше ${top.san} (${formatScore(top.score, 'uk')}). Після ${played.san} у суперника є конкретна відповідь ${threatSan}${lineSuffix}; втрата точності ≈ ${lossPawns} пішки.`,
          de: `Statt ${played.san} ist ${top.san} stärker (${formatScore(top.score, 'de')}). Nach ${played.san} hat der Gegner die konkrete Antwort ${threatSan}${lineSuffix}; Genauigkeitsverlust ≈ ${lossPawns} Bauern.`,
          es: `En lugar de ${played.san}, ${top.san} es más fuerte (${formatScore(top.score, 'es')}). Tras ${played.san}, el rival tiene la respuesta concreta ${threatSan}${lineSuffix}; pérdida de precisión ≈ ${lossPawns} peones.`,
          fr: `Au lieu de ${played.san}, ${top.san} est plus fort (${formatScore(top.score, 'fr')}). Après ${played.san}, l’adversaire a la réponse concrète ${threatSan}${lineSuffix} ; perte de précision ≈ ${lossPawns} pions.`,
        },
      };
    }
  }

  const windowFinding = tactics.findings.find((f) => f.severity === 'winning' || f.severity === 'losing');
  const factor = factors.factors[0];
  const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
  const fp = factor ? (Math.abs(factor.cp) / 100).toFixed(1) : '';
  const forWhite = factor ? factor.cp >= 0 : true;
  const topFactor = (lang: Language): string => {
    if (!factor) {
      const NONE: Record<Language, string> = {
        ru: 'структурного равновесия', en: 'structural balance', uk: 'структурної рівноваги',
        de: 'strukturelles Gleichgewicht', es: 'equilibrio estructural', fr: 'équilibre structurel',
      };
      return NONE[lang];
    }
    const W: Record<Language, string> = {
      ru: `${lowerFirst(factor.label.ru)} (${fp} пешки в пользу ${factor.cp >= 0 ? 'белых' : 'чёрных'})`,
      en: `${lowerFirst(factor.label.en)} (${fp} pawns for ${factor.cp >= 0 ? 'White' : 'Black'})`,
      uk: `${lowerFirst(factor.label.uk)} (${fp} пішки на користь ${factor.cp >= 0 ? 'білих' : 'чорних'})`,
      de: `${lowerFirst(factor.label.de)} (${fp} Bauern für ${factor.cp >= 0 ? 'Weiß' : 'Schwarz'})`,
      es: `${lowerFirst(factor.label.es)} (${fp} peones para ${forWhite ? 'las blancas' : 'las negras'})`,
      fr: `${lowerFirst(factor.label.fr)} (${fp} pions pour ${forWhite ? 'les blancs' : 'les noirs'})`,
    };
    return W[lang];
  };
  const tacticNote = (lang: Language) => (windowFinding ? ` ${windowFinding.label[lang]}: ${windowFinding.detail[lang]}` : '');
  const threatNote = (lang: Language): string => {
    if (!threatSan) return '';
    const T: Record<Language, string> = {
      ru: ` Главное продолжение: ${top.pvSan}; ответ соперника — ${threatSan}.`,
      en: ` Main line: ${top.pvSan}; opponent's reply — ${threatSan}.`,
      uk: ` Головне продовження: ${top.pvSan}; відповідь суперника — ${threatSan}.`,
      de: ` Hauptlinie: ${top.pvSan}; Gegnerantwort — ${threatSan}.`,
      es: ` Línea principal: ${top.pvSan}; respuesta del rival: ${threatSan}.`,
      fr: ` Ligne principale : ${top.pvSan} ; réponse de l’adversaire — ${threatSan}.`,
    };
    return T[lang];
  };
  const explanations: Record<Language, string> = {
    ru: `Глубокий разбор d${depth}: лучший ход ${top.san}, оценка ${formatScore(top.score, 'ru')}.${threatNote('ru')}${tacticNote('ru')} Ключевой позиционный фактор — ${topFactor('ru')}.`,
    en: `Deep analysis d${depth}: best move ${top.san}, evaluation ${formatScore(top.score, 'en')}.${threatNote('en')}${tacticNote('en')} Key positional factor — ${topFactor('en')}.`,
    uk: `Глибокий розбір d${depth}: найкращий хід ${top.san}, оцінка ${formatScore(top.score, 'uk')}.${threatNote('uk')}${tacticNote('uk')} Ключовий позиційний фактор — ${topFactor('uk')}.`,
    de: `Tiefenanalyse d${depth}: bester Zug ${top.san}, Bewertung ${formatScore(top.score, 'de')}.${threatNote('de')}${tacticNote('de')} Schlüsselfaktor der Stellung — ${topFactor('de')}.`,
    es: `Análisis profundo d${depth}: mejor jugada ${top.san}, valoración ${formatScore(top.score, 'es')}.${threatNote('es')}${tacticNote('es')} Factor posicional clave — ${topFactor('es')}.`,
    fr: `Analyse approfondie d${depth} : meilleur coup ${top.san}, évaluation ${formatScore(top.score, 'fr')}.${threatNote('fr')}${tacticNote('fr')} Facteur positionnel clé — ${topFactor('fr')}.`,
  };

  return {
    fen, depth, lines, threatSan, threatSanLine, tactics, factors, comparison,
    explanations,
  };
}

export interface DeepAnalysisParams {
  fen: string;
  depth?: number;
  count?: number;
  played?: { fenBefore: string; fenAfter: string; uci: string; san: string; bestUci?: string; loss: number };
  isCancelled?: () => boolean;
}

export { scoreCp };
