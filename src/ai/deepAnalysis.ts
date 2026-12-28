import { Chess, type Square } from 'chess.js';
import type { EngineScore } from '@/types';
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
  detailRu: string;
  detailEn: string;
}

export interface DeepReport {
  fen: string;
  depth: number;
  lines: DeepLine[];
  threatSan: string;
  threatSanLine: string;
  tactics: TacticalReport;
  factors: PositionalAssessment;
  explanationRu: string;
  explanationEn: string;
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

function formatScore(score: EngineScore, ru: boolean): string {
  if (score.mate !== undefined) {
    const n = Math.abs(score.mate);
    return ru ? `мат за ${n}` : `mate in ${n}`;
  }
  const cp = score.cp / 100;
  return `${cp >= 0 ? '+' : '−'}${Math.abs(cp).toFixed(1)}`;
}

export interface DeepAnalysisParams {
  fen: string;
  depth?: number;
  count?: number;
  played?: { fenBefore: string; fenAfter: string; uci: string; san: string; bestUci?: string; loss: number };
  isCancelled?: () => boolean;
}

/** On-demand deep analysis: MultiPV at higher depth + tactical verification + positional factors. */
export async function runDeepAnalysis(params: DeepAnalysisParams): Promise<DeepReport | null> {
  const { fen, depth = 13, count = 3, played, isCancelled } = params;
  if (!stockfish.isReady) return null;
  const evals = await stockfish.analyzeMultiPv(fen, count, depth);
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
  const reply = await stockfish.analyzeMultiPv(answerFen, 1, Math.min(depth - 2, 11));
  if (!isCancelled?.() && reply.length > 0) {
    const { san } = pvToSan(answerFen, reply[0].pv, 4);
    threatSan = san[0] ?? reply[0].bestMove;
    threatSanLine = san.join(' ');
    if (played && played.uci !== top.uci) {
      const lossPawns = (played.loss / 100).toFixed(1);
      comparison = {
        playedSan: played.san,
        bestSan: top.san,
        lossCp: played.loss,
        refutationSan: threatSan,
        detailRu: `Вместо ${played.san} сильнее ${top.san} (${formatScore(top.score, true)}). После ${played.san} у соперника есть конкретный ответ ${threatSan}${threatSanLine.includes(' ') ? ` (${threatSanLine})` : ''}; потеря точности ≈ ${lossPawns} пешки.`,
        detailEn: `Instead of ${played.san}, ${top.san} is stronger (${formatScore(top.score, false)}). After ${played.san}, the opponent has ${threatSan}${threatSanLine.includes(' ') ? ` (${threatSanLine})` : ''}; accuracy loss ≈ ${lossPawns} pawns.`,
      };
    }
  }

  const windowFinding = tactics.findings.find((f) => f.severity === 'winning' || f.severity === 'losing');
  const factor = factors.factors[0];
  const topFactorRu = factor
    ? `${factor.labelRu.toLowerCase()} (${(Math.abs(factor.cp) / 100).toFixed(1)} пешки в пользу ${factor.cp >= 0 ? 'белых' : 'чёрных'})`
    : 'структурного равновесия';
  const topFactorEn = factor
    ? `${factor.labelEn.toLowerCase()} (${(Math.abs(factor.cp) / 100).toFixed(1)} pawns for ${factor.cp >= 0 ? 'White' : 'Black'})`
    : 'structural balance';
  const tacticNoteRu = windowFinding ? ` ${windowFinding.labelRu}: ${windowFinding.detailRu}` : '';
  const tacticNoteEn = windowFinding ? ` ${windowFinding.labelEn}: ${windowFinding.detailEn}` : '';
  const threatNoteRu = threatSan ? ` Главное продолжение: ${top.pvSan}; ответ соперника — ${threatSan}.` : '';
  const threatNoteEn = threatSan ? ` Main line: ${top.pvSan}; opponent's reply — ${threatSan}.` : '';

  return {
    fen, depth, lines, threatSan, threatSanLine, tactics, factors, comparison,
    explanationRu: `Глубокий разбор d${depth}: лучший ход ${top.san}, оценка ${formatScore(top.score, true)}.${threatNoteRu}${tacticNoteRu} Ключевой позиционный фактор — ${topFactorRu}.`,
    explanationEn: `Deep analysis d${depth}: best move ${top.san}, evaluation ${formatScore(top.score, false)}.${threatNoteEn}${tacticNoteEn} Key positional factor — ${topFactorEn}.`,
  };
}

export { scoreCp };
