import { gunzipSync } from 'fflate';
import type { Language, MoveEvaluation, MoveQuality } from '@/types';
import { phaseOf, type GamePhase } from './features';
import { TRAINED_B64, TRAINED_GAMES, TRAINED_MOVES } from './trainedKnowledge';

export type BookTuple = [san: string, count: number, scoreMilli: number];

export interface BookEntry {
  san: string;
  count: number;
  /** Share of games reaching this position in the real-game catalog. */
  share: number;
  /** Score rate (1 = win, 0.5 = draw) for the side to move after this move, in catalog games. */
  scoreRate: number;
}

export interface OpeningBookLookup {
  key: string;
  total: number;
  entries: BookEntry[];
}

export type BookVerdictStatus = 'mainline' | 'book' | 'rare' | 'unknown';

export interface BookVerdict {
  status: BookVerdictStatus;
  rank?: number;
  share?: number;
  scoreRate?: number;
  total: number;
}

export interface PlayerProfile {
  name: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  whiteGames: number;
  whiteScore: number;
  blackGames: number;
  blackScore: number;
  avgPly: number;
  captureRate: number;
  checkRate: number;
  castleRate: number;
  avgCastlePly: number | null;
  avgDevelopedBy12: number;
  developmentShare: number;
  hangingRate: number;
  endgameRate: number;
  topOpenings: [name: string, count: number][];
}

export interface CalibrationBucket {
  bucketCp: number;
  meanCp: number;
  games: number;
  expectedScore: number;
}

export interface TrainedKnowledge {
  version: number;
  sourceGames: number;
  validGames: number;
  invalidGames: number;
  movesAnalyzed: number;
  openingBook: Record<string, [total: number, moves: BookTuple[]]>;
  players: Record<string, PlayerProfile>;
  calibration: CalibrationBucket[];
  patterns: {
    moves: number;
    captures: number;
    checks: number;
    castles: number;
    castlingRate: number;
    avgCastlePly: number | null;
    hangingAfterMove: number;
    hangingRate: number;
    hangingByPhase: Record<GamePhase, { total: number; hanging: number; rate: number }>;
  };
}

const EMPTY: TrainedKnowledge = {
  version: 1,
  sourceGames: TRAINED_GAMES,
  validGames: 0,
  invalidGames: 0,
  movesAnalyzed: TRAINED_MOVES,
  openingBook: {},
  players: {},
  calibration: [],
  patterns: {
    moves: 0, captures: 0, checks: 0, castles: 0, castlingRate: 0, avgCastlePly: null,
    hangingAfterMove: 0, hangingRate: 0,
    hangingByPhase: {
      opening: { total: 0, hanging: 0, rate: 0 },
      middlegame: { total: 0, hanging: 0, rate: 0 },
      endgame: { total: 0, hanging: 0, rate: 0 },
    },
  },
};

let cached: TrainedKnowledge | null = null;

function decodeKnowledge(): TrainedKnowledge {
  try {
    const bin = atob(TRAINED_B64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(gunzipSync(bytes))) as TrainedKnowledge;
    return parsed && parsed.openingBook && parsed.players ? parsed : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** Lazily decoded, deterministic knowledge base trained from the real-game catalog. */
export function getTrainedKnowledge(): TrainedKnowledge {
  if (!cached) cached = decodeKnowledge();
  return cached;
}

export function normalizePlayerKey(name: string): string {
  return String(name || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function positionKey(fen: string): string {
  return fen.split(/\s+/).slice(0, 3).join(' ');
}

export function getOpeningBook(fen: string): OpeningBookLookup {
  const key = positionKey(fen);
  const raw = getTrainedKnowledge().openingBook[key];
  if (!raw) return { key, total: 0, entries: [] };
  const [total, moves] = raw;
  return {
    key,
    total,
    entries: moves.map(([san, count, scoreMilli]) => ({
      san,
      count,
      share: total > 0 ? count / total : 0,
      scoreRate: scoreMilli / 1000,
    })).sort((a, b) => b.count - a.count || b.scoreRate - a.scoreRate),
  };
}

export function getBookVerdict(fenBefore: string, san: string): BookVerdict {
  const book = getOpeningBook(fenBefore);
  const index = book.entries.findIndex((e) => e.san === san);
  if (index >= 0) {
    const entry = book.entries[index];
    return {
      status: index === 0 ? 'mainline' : 'book',
      rank: index + 1,
      share: entry.share,
      scoreRate: entry.scoreRate,
      total: book.total,
    };
  }
  return { status: book.total >= 10 ? 'rare' : 'unknown', total: book.total };
}

function mergeProfiles(candidates: PlayerProfile[], preferredName?: string): PlayerProfile {
  const totalGames = candidates.reduce((sum, p) => sum + p.games, 0) || 1;
  const weighted = (pick: (p: PlayerProfile) => number, weight: (p: PlayerProfile) => number) => {
    const denom = candidates.reduce((sum, p) => sum + weight(p), 0);
    return denom > 0 ? candidates.reduce((sum, p) => sum + pick(p) * weight(p), 0) / denom : 0;
  };
  const byMoves = (p: PlayerProfile) => Math.max(1, p.games * p.avgPly);
  const byCastles = (p: PlayerProfile) => Math.max(0, p.castleRate * p.games);
  const openings = new Map<string, number>();
  for (const p of candidates) for (const [name, count] of p.topOpenings) openings.set(name, (openings.get(name) || 0) + count);
  const sortedOpenings = [...openings.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3) as [string, number][];
  const nameProfile = candidates.find((p) => preferredName && normalizePlayerKey(p.name) === normalizePlayerKey(preferredName))
    ?? [...candidates].sort((a, b) => b.games - a.games)[0];
  const castlePlyDenom = candidates.reduce((sum, p) => sum + byCastles(p), 0);
  return {
    name: nameProfile?.name ?? candidates[0]?.name ?? '',
    games: totalGames,
    wins: candidates.reduce((sum, p) => sum + p.wins, 0),
    draws: candidates.reduce((sum, p) => sum + p.draws, 0),
    losses: candidates.reduce((sum, p) => sum + p.losses, 0),
    whiteGames: candidates.reduce((sum, p) => sum + p.whiteGames, 0),
    whiteScore: weighted((p) => p.whiteScore, (p) => p.whiteGames),
    blackGames: candidates.reduce((sum, p) => sum + p.blackGames, 0),
    blackScore: weighted((p) => p.blackScore, (p) => p.blackGames),
    avgPly: weighted((p) => p.avgPly, (p) => p.games),
    captureRate: weighted((p) => p.captureRate, byMoves),
    checkRate: weighted((p) => p.checkRate, byMoves),
    castleRate: weighted((p) => p.castleRate, (p) => p.games),
    avgCastlePly: castlePlyDenom > 0
      ? Math.round(candidates.reduce((sum, p) => sum + (p.avgCastlePly ?? 0) * byCastles(p), 0) / castlePlyDenom * 10) / 10
      : null,
    avgDevelopedBy12: weighted((p) => p.avgDevelopedBy12, (p) => p.games),
    developmentShare: weighted((p) => p.developmentShare, byMoves),
    hangingRate: weighted((p) => p.hangingRate, byMoves),
    endgameRate: weighted((p) => p.endgameRate, (p) => p.games),
    topOpenings: sortedOpenings,
  };
}

/**
 * Finds a catalog profile for a player. Surname-only and initialised records
 * ("Kasparov", "G. Kasparov", "Garry Kasparov") are merged when compatible.
 */
export function getPlayerProfile(name: string): PlayerProfile | undefined {
  const players = getTrainedKnowledge().players;
  const query = normalizePlayerKey(name);
  if (!query) return undefined;
  const tokens = query.split(' ').filter(Boolean);
  const surname = tokens[tokens.length - 1];
  const direct = players[query];
  if (tokens.length === 1 && direct) return direct;

  const GIVEN_ALIASES: Record<string, string[][]> = {
    fischer: [['robert', 'bobby']],
    kasparov: [['garry', 'gary']],
  };
  const givenCompatible = (candidateFirst: string, queryFirst: string) =>
    candidateFirst === queryFirst
    || candidateFirst[0] === queryFirst[0]
    || (GIVEN_ALIASES[surname] || []).some(([a, b]) => (a === candidateFirst && b === queryFirst) || (a === queryFirst && b === candidateFirst));
  const candidates = Object.entries(players)
    .filter(([key]) => {
      const parts = key.split(' ').filter(Boolean);
      if (parts[parts.length - 1] !== surname) return false;
      if (parts.length === 1) return true;
      if (tokens.length === 1) return true;
      return givenCompatible(parts[0], tokens[0]);
    })
    .map(([, profile]) => profile);
  if (candidates.length === 0) return direct;
  if (candidates.length === 1) return candidates[0];
  return mergeProfiles(candidates, name);
}

export function describePlayerStyle(profile: PlayerProfile, language: Language): string[] {
  const STYLE_TAG: Record<string, Record<Language, string>> = {
    aggressive: { ru: 'агрессивный', en: 'aggressive', uk: 'агресивний', de: 'aggressiv', es: 'agresivo', fr: 'agressif' },
    solid: { ru: 'солидный', en: 'solid', uk: 'солідний', de: 'solide', es: 'sólido', fr: 'solide' },
    endgame: { ru: 'эндшпильный', en: 'endgame-oriented', uk: 'ендшпільний', de: 'endspielorientiert', es: 'orientado al final', fr: 'orienté finale' },
    fastDev: { ru: 'быстрое развитие', en: 'fast development', uk: 'швидкий розвиток', de: 'schnelle Entwicklung', es: 'desarrollo rápido', fr: 'développement rapide' },
    risky: { ru: 'рискованный', en: 'risky', uk: 'ризикований', de: 'riskant', es: 'arriesgado', fr: 'risqué' },
    narrow: { ru: 'узкий дебютный репертуар', en: 'narrow opening repertoire', uk: 'вузький дебютний репертуар', de: 'enges Eröffnungsrepertoire', es: 'repertorio de aperturas estrecho', fr: 'répertoire d’ouverture étroit' },
    universal: { ru: 'универсальный', en: 'universal', uk: 'універсальний', de: 'universell', es: 'universal', fr: 'universel' },
  };
  const tags: string[] = [];
  if (profile.captureRate >= 0.24 || profile.checkRate >= 0.08) tags.push(STYLE_TAG.aggressive[language]);
  if (profile.castleRate >= 0.75 && profile.hangingRate <= 0.11) tags.push(STYLE_TAG.solid[language]);
  if (profile.endgameRate >= 0.3) tags.push(STYLE_TAG.endgame[language]);
  if (profile.avgDevelopedBy12 >= 2.6) tags.push(STYLE_TAG.fastDev[language]);
  if (profile.hangingRate >= 0.15) tags.push(STYLE_TAG.risky[language]);
  const topOpeningShare = profile.topOpenings[0] ? profile.topOpenings[0][1] / Math.max(1, profile.games) : 0;
  if (topOpeningShare >= 0.3) tags.push(STYLE_TAG.narrow[language]);
  return tags.length ? tags : [STYLE_TAG.universal[language]];
}

export interface CalibratedScore {
  rawCp: number;
  expectedScore: number;
  adjustedCp: number;
  adjustmentCp: number;
  games: number;
  nearestBucketCp: number;
}

/**
 * Empirical calibration: maps the explainable factor score to the observed
 * White score in catalog checkpoints. This is intentionally separate from the
 * raw heuristic score so users can see the learned correction.
 */
export function calibrateScoreCp(cp: number): CalibratedScore | null {
  const buckets = getTrainedKnowledge().calibration;
  if (!buckets.length) return null;
  const sorted = [...buckets].sort((a, b) => a.bucketCp - b.bucketCp);
  let expected: number;
  if (cp <= sorted[0].bucketCp) expected = sorted[0].expectedScore;
  else if (cp >= sorted[sorted.length - 1].bucketCp) expected = sorted[sorted.length - 1].expectedScore;
  else {
    expected = sorted[sorted.length - 1].expectedScore;
    for (let i = 1; i < sorted.length; i++) {
      if (cp <= sorted[i].bucketCp) {
        const lo = sorted[i - 1], hi = sorted[i];
        const t = hi.bucketCp === lo.bucketCp ? 0 : (cp - lo.bucketCp) / (hi.bucketCp - lo.bucketCp);
        expected = lo.expectedScore + (hi.expectedScore - lo.expectedScore) * t;
        break;
      }
    }
  }
  const p = Math.max(0.02, Math.min(0.98, expected));
  const rawAdjusted = 300 * Math.log(p / (1 - p));
  const adjustmentCp = Math.max(-120, Math.min(120, Math.round(rawAdjusted - cp)));
  const nearest = sorted.reduce((best, b) => Math.abs(b.bucketCp - cp) < Math.abs(best.bucketCp - cp) ? b : best, sorted[0]);
  return {
    rawCp: cp,
    expectedScore: Math.round(expected * 1000) / 1000,
    adjustedCp: cp + adjustmentCp,
    adjustmentCp,
    games: sorted.reduce((sum, b) => sum + b.games, 0),
    nearestBucketCp: nearest.bucketCp,
  };
}

export interface LearnedPhaseLoss {
  white: number;
  black: number;
}

export interface LearnedGamePatterns {
  phaseLossCp: Record<GamePhase, LearnedPhaseLoss>;
  worstPhase: Record<'w' | 'b', GamePhase | null>;
  qualityCounts: Record<'w' | 'b', Partial<Record<MoveQuality, number>>>;
  topMotifs: { key: string; count: number }[];
  moves: number;
}

/** Mines simple, deterministic patterns from the already-computed engine evaluations. */
export function analyzeCurrentGame(evaluations: MoveEvaluation[]): LearnedGamePatterns {
  const phaseLossCp: Record<GamePhase, LearnedPhaseLoss> = {
    opening: { white: 0, black: 0 },
    middlegame: { white: 0, black: 0 },
    endgame: { white: 0, black: 0 },
  };
  const qualityCounts: Record<'w' | 'b', Partial<Record<MoveQuality, number>>> = { w: {}, b: {} };
  const motifs = new Map<string, number>();
  for (const e of evaluations) {
    const color: 'w' | 'b' = e.ply % 2 === 0 ? 'w' : 'b';
    const phase = phaseOf(e.ply, evaluations.length);
    if (color === 'w') phaseLossCp[phase].white += Math.max(0, e.loss);
    else phaseLossCp[phase].black += Math.max(0, e.loss);
    qualityCounts[color][e.quality] = (qualityCounts[color][e.quality] || 0) + 1;
    if (e.motifKey) motifs.set(e.motifKey, (motifs.get(e.motifKey) || 0) + 1);
  }
  const worstPhase = (color: 'w' | 'b'): GamePhase | null => {
    let best: GamePhase | null = null;
    let bestValue = 0;
    for (const phase of ['opening', 'middlegame', 'endgame'] as GamePhase[]) {
      const value = color === 'w' ? phaseLossCp[phase].white : phaseLossCp[phase].black;
      if (value > bestValue) { bestValue = value; best = phase; }
    }
    return best;
  };
  return {
    phaseLossCp,
    worstPhase: { w: worstPhase('w'), b: worstPhase('b') },
    qualityCounts,
    topMotifs: [...motifs.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count).slice(0, 5),
    moves: evaluations.length,
  };
}
