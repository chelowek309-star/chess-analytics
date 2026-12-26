import type { Language, MoveEvaluation, MoveQuality } from '@/types';
import { accuracyFromEvaluations, qualityCounts } from '@/utils/chess';
import { evalToWinProbability } from '@/utils/chessEngine';
import { phaseOf, type GamePhase } from './features';

export interface KeyMoment {
  ply: number;
  san: string;
  color: 'w' | 'b';
  kind: 'best' | 'blunder' | 'missedWin' | 'turningPoint';
  loss: number;
  label: string;
  detail: string;
}

export interface PhaseStat {
  phase: GamePhase;
  moves: number;
  whiteAccuracy: number;
  blackAccuracy: number;
}

export interface GameReview {
  whiteAccuracy: number;
  blackAccuracy: number;
  phases: PhaseStat[];
  moments: KeyMoment[];
  verdict: string;
  counts: {
    white: Partial<Record<MoveQuality, number>>;
    black: Partial<Record<MoveQuality, number>>;
  };
  swing: number;
}

const PHASE_RU: Record<GamePhase, string> = { opening: 'Дебют', middlegame: 'Миттельшпиль', endgame: 'Эндшпиль' };
const PHASE_EN: Record<GamePhase, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };
const KIND_RU: Record<KeyMoment['kind'], string> = {
  best: 'Лучший ход', blunder: 'Зевок', missedWin: 'Упущенная победа', turningPoint: 'Переломный момент',
};
const KIND_EN: Record<KeyMoment['kind'], string> = {
  best: 'Best move', blunder: 'Blunder', missedWin: 'Missed win', turningPoint: 'Turning point',
};

/** Deterministic game review computed entirely from existing evaluations. */
export function buildGameReview(evaluations: MoveEvaluation[], language: Language, totalPlies?: number): GameReview {
  const ru = language === 'ru';
  const total = totalPlies ?? evaluations.length;
  const whiteAccuracy = accuracyFromEvaluations(evaluations, 'w');
  const blackAccuracy = accuracyFromEvaluations(evaluations, 'b');
  const counts = {
    white: qualityCounts(evaluations, 'w'),
    black: qualityCounts(evaluations, 'b'),
  };

  const phases: PhaseStat[] = (['opening', 'middlegame', 'endgame'] as GamePhase[]).map((phase) => {
    const list = evaluations.filter((e) => phaseOf(e.ply, total) === phase);
    return {
      phase,
      moves: list.length,
      whiteAccuracy: accuracyFromEvaluations(list, 'w'),
      blackAccuracy: accuracyFromEvaluations(list, 'b'),
    };
  }).filter((p) => p.moves > 0);

  const moments: KeyMoment[] = [];
  const blunders = evaluations
    .filter((e) => e.quality === 'blunder')
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 3);
  for (const e of blunders) {
    const color: 'w' | 'b' = e.ply % 2 === 0 ? 'w' : 'b';
    moments.push({
      ply: e.ply + 1,
      san: e.san,
      color,
      kind: 'blunder',
      loss: e.loss,
      label: KIND_RU.blunder,
      detail: ru
        ? `${e.san} стоит ${(e.loss / 100).toFixed(1)} пешки${e.bestSan ? `; лучше ${e.bestSan}` : ''}`
        : `${e.san} costs ${(e.loss / 100).toFixed(1)} pawns${e.bestSan ? `; ${e.bestSan} was stronger` : ''}`,
    });
  }

  // Missed win: mover had >= 72% win probability before, dropped below 55%
  for (const e of evaluations) {
    const color: 'w' | 'b' = e.ply % 2 === 0 ? 'w' : 'b';
    const before = evalToWinProbability(e.scoreBefore) * 100;
    const after = evalToWinProbability(e.scoreAfter) * 100;
    const advantage = color === 'w' ? before - after : after - before;
    if (before >= 72 && advantage >= 18 && !moments.some((m) => m.ply === e.ply + 1)) {
      moments.push({
        ply: e.ply + 1,
        san: e.san,
        color,
        kind: 'missedWin',
        loss: e.loss,
        label: KIND_RU.missedWin,
        detail: ru
          ? `После ${e.san} преимущество сократилось с ${Math.round(before)}% до ${Math.round(after)}%`
          : `After ${e.san}, win probability fell from ${Math.round(before)}% to ${Math.round(after)}%`,
      });
      break;
    }
  }

  // Biggest swing between consecutive evaluations = turning point
  let bestSwing = 0, swingPly = -1;
  for (let i = 1; i < evaluations.length; i++) {
    const p0 = evalToWinProbability(evaluations[i - 1].scoreAfter) * 100;
    const p1 = evalToWinProbability(evaluations[i].scoreAfter) * 100;
    const d = Math.abs(p1 - p0);
    if (d > bestSwing) { bestSwing = d; swingPly = i; }
  }
  if (swingPly >= 0 && bestSwing >= 20 && !moments.some((m) => m.ply === evaluations[swingPly].ply + 1)) {
    const e = evaluations[swingPly];
    moments.push({
      ply: e.ply + 1,
      san: e.san,
      color: e.ply % 2 === 0 ? 'w' : 'b',
      kind: 'turningPoint',
      loss: e.loss,
      label: KIND_RU.turningPoint,
      detail: ru
        ? `Оценка изменилась на ${Math.round(bestSwing)}% вероятности победы после ${e.san}`
        : `Win probability shifted by ${Math.round(bestSwing)}% after ${e.san}`,
    });
  }

  // Best tactics: brilliant / great moves
  const highlights = evaluations
    .filter((e) => e.quality === 'brilliant' || e.quality === 'great')
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 2);
  for (const e of highlights) {
    moments.push({
      ply: e.ply + 1,
      san: e.san,
      color: e.ply % 2 === 0 ? 'w' : 'b',
      kind: 'best',
      loss: e.loss,
      label: KIND_RU.best,
      detail: ru
        ? `${e.san} — сильнейшее продолжение в позиции`
        : `${e.san} — the strongest continuation in the position`,
    });
  }

  if (moments.length === 0 && evaluations.length > 0) {
    const worst = [...evaluations].sort((a, b) => b.loss - a.loss).slice(0, 2);
    for (const e of worst) {
      moments.push({
        ply: e.ply + 1,
        san: e.san,
        color: e.ply % 2 === 0 ? 'w' : 'b',
        kind: 'turningPoint',
        loss: e.loss,
        label: KIND_RU.turningPoint,
        detail: ru
          ? `Наибольшая потеря точности: ${(e.loss / 100).toFixed(1)} пешки${e.bestSan ? `, лучше ${e.bestSan}` : ''}`
          : `Largest accuracy dip: ${(e.loss / 100).toFixed(1)} pawns${e.bestSan ? `, ${e.bestSan} was better` : ''}`,
      });
    }
  }

  moments.sort((a, b) => a.ply - b.ply);
  const swing = whiteAccuracy - blackAccuracy;
  const verdict = (() => {
    if (evaluations.length === 0) return ru ? 'Разбор ещё не завершён.' : 'Analysis is still running.';
    const diff = Math.abs(swing);
    if (diff < 4) return ru
      ? 'Равный разбор: обе стороны играли на сопоставимом уровне.'
      : 'Balanced game: both sides played at a comparable level.';
    const stronger = swing > 0 ? (ru ? 'белые' : 'White') : (ru ? 'чёрные' : 'Black');
    if (diff >= 12) return ru
      ? `Преимущество ${stronger}: разница в точности ${Math.round(diff)} п.п.`
      : `${stronger} clearly held the edge: ${Math.round(diff)} percentage points accuracy gap.`;
    return ru
      ? `Небольшой перевес ${stronger}: разница в точности ${Math.round(diff)} п.п.`
      : `${stronger} had a slight edge: ${Math.round(diff)} percentage points accuracy gap.`;
  })();

  return { whiteAccuracy, blackAccuracy, phases, moments: moments.slice(0, 6), verdict, counts, swing };
}

export function phaseLabel(phase: GamePhase, language: Language): string {
  return language === 'ru' ? PHASE_RU[phase] : PHASE_EN[phase];
}

export function momentKindLabel(kind: KeyMoment['kind'], language: Language): string {
  return language === 'ru' ? KIND_RU[kind] : KIND_EN[kind];
}
