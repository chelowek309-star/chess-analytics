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

const PHASE_LABEL: Record<Language, Record<GamePhase, string>> = {
  ru: { opening: 'Дебют', middlegame: 'Миттельшпиль', endgame: 'Эндшпиль' },
  en: { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' },
  uk: { opening: 'Дебют', middlegame: 'Міттельшпіль', endgame: 'Ендшпіль' },
  de: { opening: 'Eröffnung', middlegame: 'Mittelspiel', endgame: 'Endspiel' },
  es: { opening: 'Apertura', middlegame: 'Juego medio', endgame: 'Final' },
  fr: { opening: 'Ouverture', middlegame: 'Jeu milieu', endgame: 'Finale' },
};
const KIND_LABEL: Record<Language, Record<KeyMoment['kind'], string>> = {
  ru: { best: 'Лучший ход', blunder: 'Зевок', missedWin: 'Упущенная победа', turningPoint: 'Переломный момент' },
  en: { best: 'Best move', blunder: 'Blunder', missedWin: 'Missed win', turningPoint: 'Turning point' },
  uk: { best: 'Найкращий хід', blunder: 'Зевок', missedWin: 'Втрачена перемога', turningPoint: 'Переламний момент' },
  de: { best: 'Bester Zug', blunder: 'Grober Fehler', missedWin: 'Verpasster Gewinn', turningPoint: 'Wendepunkt' },
  es: { best: 'Mejor jugada', blunder: 'Error grave', missedWin: 'Victoria desaprovechada', turningPoint: 'Momento decisivo' },
  fr: { best: 'Meilleur coup', blunder: 'Grosse erreur', missedWin: 'Victoire manquée', turningPoint: 'Tournant' },
};

/** Deterministic game review computed entirely from existing evaluations. */
export function buildGameReview(evaluations: MoveEvaluation[], language: Language, totalPlies?: number): GameReview {
  const T = (table: Record<Language, string>): string => table[language];
  const kindLabel = (kind: KeyMoment['kind']): string => KIND_LABEL[language][kind];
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
      label: kindLabel('blunder'),
      detail: T({
        ru: `${e.san} стоит ${(e.loss / 100).toFixed(1)} пешки${e.bestSan ? `; лучше ${e.bestSan}` : ''}`,
        en: `${e.san} costs ${(e.loss / 100).toFixed(1)} pawns${e.bestSan ? `; ${e.bestSan} was stronger` : ''}`,
        uk: `${e.san} коштує ${(e.loss / 100).toFixed(1)} пішки${e.bestSan ? `; краще ${e.bestSan}` : ''}`,
        de: `${e.san} kostet ${(e.loss / 100).toFixed(1)} Bauern${e.bestSan ? `; ${e.bestSan} war stärker` : ''}`,
        es: `${e.san} cuesta ${(e.loss / 100).toFixed(1)} peones${e.bestSan ? `; ${e.bestSan} era más fuerte` : ''}`,
        fr: `${e.san} coûte ${(e.loss / 100).toFixed(1)} pions${e.bestSan ? ` ; ${e.bestSan} était plus fort` : ''}`,
      }),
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
        label: kindLabel('missedWin'),
        detail: T({
          ru: `После ${e.san} преимущество сократилось с ${Math.round(before)}% до ${Math.round(after)}%`,
          en: `After ${e.san}, win probability fell from ${Math.round(before)}% to ${Math.round(after)}%`,
          uk: `Після ${e.san} перевага скоротилася з ${Math.round(before)}% до ${Math.round(after)}%`,
          de: `Nach ${e.san} sank der Vorteil von ${Math.round(before)}% auf ${Math.round(after)}%`,
          es: `Tras ${e.san}, la ventaja cayó del ${Math.round(before)}% al ${Math.round(after)}%`,
          fr: `Après ${e.san}, l’avantage est tombé de ${Math.round(before)}% à ${Math.round(after)}%`,
        }),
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
      label: kindLabel('turningPoint'),
      detail: T({
        ru: `Оценка изменилась на ${Math.round(bestSwing)}% вероятности победы после ${e.san}`,
        en: `Win probability shifted by ${Math.round(bestSwing)}% after ${e.san}`,
        uk: `Оцінка змінилася на ${Math.round(bestSwing)}% ймовірності перемоги після ${e.san}`,
        de: `Die Gewinnwahrscheinlichkeit verschob sich nach ${e.san} um ${Math.round(bestSwing)}%`,
        es: `La probabilidad de victoria cambió un ${Math.round(bestSwing)}% tras ${e.san}`,
        fr: `La probabilité de victoire a bougé de ${Math.round(bestSwing)}% après ${e.san}`,
      }),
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
      label: kindLabel('best'),
      detail: T({
        ru: `${e.san} — сильнейшее продолжение в позиции`,
        en: `${e.san} — the strongest continuation in the position`,
        uk: `${e.san} — найсильніше продовження в позиції`,
        de: `${e.san} — die stärkste Fortsetzung in der Stellung`,
        es: `${e.san}: la continuación más fuerte en la posición`,
        fr: `${e.san} — la continuation la plus forte dans la position`,
      }),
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
        label: kindLabel('turningPoint'),
        detail: T({
          ru: `Наибольшая потеря точности: ${(e.loss / 100).toFixed(1)} пешки${e.bestSan ? `, лучше ${e.bestSan}` : ''}`,
          en: `Largest accuracy dip: ${(e.loss / 100).toFixed(1)} pawns${e.bestSan ? `, ${e.bestSan} was better` : ''}`,
          uk: `Найбільша втрата точності: ${(e.loss / 100).toFixed(1)} пішки${e.bestSan ? `, краще ${e.bestSan}` : ''}`,
          de: `Größter Genauigkeitsverlust: ${(e.loss / 100).toFixed(1)} Bauern${e.bestSan ? `, ${e.bestSan} war besser` : ''}`,
          es: `Mayor pérdida de precisión: ${(e.loss / 100).toFixed(1)} peones${e.bestSan ? `, ${e.bestSan} era mejor` : ''}`,
          fr: `Plus grosse perte de précision : ${(e.loss / 100).toFixed(1)} pions${e.bestSan ? ` ; ${e.bestSan} était meilleur` : ''}`,
        }),
      });
    }
  }

  moments.sort((a, b) => a.ply - b.ply);
  const swing = whiteAccuracy - blackAccuracy;
  const verdict = (() => {
    if (evaluations.length === 0) return T({
      ru: 'Разбор ещё не завершён.', en: 'Analysis is still running.', uk: 'Розбір ще не завершено.',
      de: 'Die Analyse läuft noch.', es: 'El análisis aún no ha terminado.', fr: 'L’analyse est encore en cours.',
    });
    const diff = Math.abs(swing);
    if (diff < 4) return T({
      ru: 'Равный разбор: обе стороны играли на сопоставимом уровне.',
      en: 'Balanced game: both sides played at a comparable level.',
      uk: 'Рівний розбір: обидві сторони грали на зіставному рівні.',
      de: 'Ausgeglichener Verlauf: Beide Seiten spielten auf vergleichbarem Niveau.',
      es: 'Partida equilibrada: ambos bandos jugaron a un nivel comparable.',
      fr: 'Partie équilibrée : les deux camps ont joué à un niveau comparable.',
    });
    const stronger: Record<Language, string> = {
      ru: swing > 0 ? 'белые' : 'чёрные',
      en: swing > 0 ? 'White' : 'Black',
      uk: swing > 0 ? 'білі' : 'чорні',
      de: swing > 0 ? 'Weiß' : 'Schwarz',
      es: swing > 0 ? 'Las blancas' : 'Las negras',
      fr: swing > 0 ? 'Les blancs' : 'Les noirs',
    };
    if (diff >= 12) return T({
      ru: `Преимущество ${stronger.ru}: разница в точности ${Math.round(diff)} п.п.`,
      en: `${stronger.en} clearly held the edge: ${Math.round(diff)} percentage points accuracy gap.`,
      uk: `Перевага ${stronger.uk}: різниця в точності ${Math.round(diff)} в.п.`,
      de: `${stronger.de} hatte klar die Oberhand: ${Math.round(diff)} Prozentpunkte Genauigkeitsunterschied.`,
      es: `${stronger.es} tuvieron clara ventaja: ${Math.round(diff)} puntos porcentuales de diferencia en precisión.`,
      fr: `${stronger.fr} avaient un net avantage : ${Math.round(diff)} points de pourcentage d’écart de précision.`,
    });
    return T({
      ru: `Небольшой перевес ${stronger.ru}: разница в точности ${Math.round(diff)} п.п.`,
      en: `${stronger.en} had a slight edge: ${Math.round(diff)} percentage points accuracy gap.`,
      uk: `Невелика перевага ${stronger.uk}: різниця в точності ${Math.round(diff)} в.п.`,
      de: `${stronger.de} hatte einen leichten Vorteil: ${Math.round(diff)} Prozentpunkte Genauigkeitsunterschied.`,
      es: `${stronger.es} tuvieron una ligera ventaja: ${Math.round(diff)} puntos porcentuales de diferencia en precisión.`,
      fr: `${stronger.fr} avaient un léger avantage : ${Math.round(diff)} points de pourcentage d’écart de précision.`,
    });
  })();

  return { whiteAccuracy, blackAccuracy, phases, moments: moments.slice(0, 6), verdict, counts, swing };
}

export function phaseLabel(phase: GamePhase, language: Language): string {
  return PHASE_LABEL[language][phase];
}

export function momentKindLabel(kind: KeyMoment['kind'], language: Language): string {
  return KIND_LABEL[language][kind];
}
