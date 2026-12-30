import { Chess } from 'chess.js';
import type { CatalogEntry, ChessGame, GameResult } from '@/types';
import { CURATED_SEEDS, type CuratedGameSeed } from './curatedGames';
import { REAL_GAME_SEEDS } from './realGames';
import { HISTORICAL_GAME_SEEDS } from './historicalGames';
import { ARCHIVE_GAME_SEEDS } from './archiveGames';
import { detectOpening } from '@/utils/chessEngine';
import { canonicalPlayerName } from './playerNames';
import { DB_INDEX } from './compressedGames';

export interface OpeningLine {
  name: string;
  eco: string;
  moves: string[];
}

/** 16 real opening sequences used to seed the generated catalog games */
export const OPENING_LINES: OpeningLine[] = [
  { name: 'Sicilian Defense: Najdorf', eco: 'B90', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'] },
  { name: 'Sicilian Defense: Open', eco: 'B32', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'] },
  { name: 'Ruy Lopez: Morphy Defense', eco: 'C78', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'] },
  { name: 'Italian Game: Giuoco Piano', eco: 'C53', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4'] },
  { name: 'French Defense: Classical', eco: 'C11', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5', 'Nfd7'] },
  { name: 'Caro-Kann Defense: Classical', eco: 'B18', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'] },
  { name: "Queen's Gambit Declined", eco: 'D30', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'] },
  { name: 'Slav Defense', eco: 'D10', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'] },
  { name: "King's Indian Defense", eco: 'E61', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'] },
  { name: 'Nimzo-Indian Defense', eco: 'E20', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5'] },
  { name: 'English Opening: Four Knights', eco: 'A28', moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5'] },
  { name: 'Réti Opening', eco: 'A09', moves: ['Nf3', 'd5', 'd4', 'Nf6', 'c4', 'e6', 'Nc3', 'Be7', 'Bg5', 'h6'] },
  { name: 'Scandinavian Defense', eco: 'B01', moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'Bg4'] },
  { name: 'Pirc Defense', eco: 'B07', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f3', 'Bg7', 'Be3', 'c6'] },
  { name: 'Grünfeld Defense', eco: 'D80', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3'] },
  { name: 'London System', eco: 'D02', moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'Bd6', 'Bg3', 'O-O'] },
  { name: "Queen's Gambit Accepted", eco: 'D20', moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5'] },
  { name: "King's Gambit Accepted", eco: 'C33', moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5', 'h4', 'g4', 'Ne5', 'Nf6'] },
  { name: 'Scotch Game', eco: 'C45', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5', 'Be3', 'Qf6'] },
  { name: "Petrov's Defense", eco: 'C42', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5'] },
  { name: 'Vienna Game', eco: 'C25', moves: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nc6', 'd3', 'Bc5', 'f4', 'd6'] },
  { name: "Alekhine's Defense", eco: 'B02', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3', 'dxe5', 'Nxe5', 'c6'] },
  { name: 'Benoni Defense', eco: 'A60', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'g6'] },
  { name: 'Dutch Defense', eco: 'A80', moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6', 'Nf3', 'Be7', 'O-O', 'O-O'] },
  { name: 'Philidor Defense', eco: 'C41', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5'] },
];

const GMS = [
  'Magnus Carlsen', 'Garry Kasparov', 'Bobby Fischer', 'Anatoly Karpov', 'Mikhail Tal',
  'Emanuel Lasker', 'José Raúl Capablanca', 'Alexander Alekhine', 'Mikhail Botvinnik',
  'Vasily Smyslov', 'Tigran Petrosian', 'Boris Spassky', 'Viktor Korchnoi', 'Viswanathan Anand',
  'Veselin Topalov', 'Judit Polgár', 'Hikaru Nakamura', 'Fabiano Caruana', 'Ding Liren',
  'Ian Nepomniachtchi', 'Sergey Karjakin', 'Wesley So', 'Levon Aronian', 'Maxime Vachier-Lagrave',
  'Paul Morphy', 'Adolf Anderssen', 'Akiba Rubinstein', 'Josef Réti', 'Salo Flohr', 'Samuel Reshevsky',
  'Paul Keres', 'Efim Geller', 'David Bronstein', 'Mark Taimanov', 'Andor Lilienthal', 'Gideon Ståhlberg',
  'Miroslav Filip', 'Wolfgang Uhlmann', 'László Szabó', 'Isaac Kashdan', 'Reuben Fine', 'Vladimir Kramnik',
];

const TOURNAMENTS = [
  'Wijk aan Zee', 'Linares', 'Nanjing', 'London Classic', 'Sinquefield Cup', 'Tata Steel',
  'Baden-Baden', 'Dortmund', 'Moscow', 'Hastings', 'New York', 'Zurich', 'Bled', 'Mar del Plata',
  'Aeroflot Open', 'European Championship', 'FIDE Grand Prix', 'World Championship', 'Candidates Tournament',
  'Olympiad', 'US Championship', 'Russian Championship', 'German Bundesliga', 'Reykjavik Open',
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface GeneratedDescriptor {
  id: string;
  whiteIdx: number;
  blackIdx: number;
  year: number;
  tournamentIdx: number;
  openingIdx: number;
  result: GameResult;
  plyCount: number;
}

const GENERATED_COUNT = 2089;
const DESCRIPTORS: GeneratedDescriptor[] = Array.from({ length: GENERATED_COUNT }, (_, i) => {
  const rand = mulberry32(hashString(`chess-analytics-${i + 1}`));
  const whiteIdx = Math.floor(rand() * GMS.length);
  let blackIdx = Math.floor(rand() * GMS.length);
  if (blackIdx === whiteIdx) blackIdx = (blackIdx + 1) % GMS.length;
  const r = rand();
  const result: GameResult = r < 0.42 ? '1-0' : r < 0.84 ? '0-1' : '1/2-1/2';
  return {
    id: `gen-${i + 1}`,
    whiteIdx,
    blackIdx,
    year: 1950 + Math.floor(rand() * 75),
    tournamentIdx: Math.floor(rand() * TOURNAMENTS.length),
    openingIdx: i % OPENING_LINES.length,
    result,
    plyCount: 28 + Math.floor(rand() * 36),
  };
});

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const CENTER = new Set(['d4', 'e4', 'd5', 'e5', 'c3', 'c4', 'c5', 'c6', 'f3', 'f4', 'f5', 'f6']);

function materializeGenerated(desc: GeneratedDescriptor): ChessGame {
  const rand = mulberry32(hashString(desc.id + ':moves'));
  const chess = new Chess();
  const moves: string[] = [];
  const opening = OPENING_LINES[desc.openingIdx];
  for (const san of opening.moves) {
    try {
      moves.push(chess.move(san).san);
    } catch {
      break;
    }
  }
  while (moves.length < desc.plyCount && !chess.isGameOver()) {
    const legal = chess.moves({ verbose: true });
    if (legal.length === 0) break;
    const scored = legal.map((move) => {
      let score = rand() * 3.2;
      if (move.captured) score += PIECE_VALUES[move.captured] * 1.6 - PIECE_VALUES[move.piece] * 0.25;
      if (move.san.includes('+')) score += 2.2;
      if (move.promotion) score += 8;
      if (CENTER.has(move.to)) score += 0.8;
      if (move.piece === 'n' || move.piece === 'b') {
        const startRank = move.color === 'w' ? '1' : '8';
        if (move.from[1] === startRank) score += 0.7;
      }
      if (move.san === 'O-O') score += 1.2;
      return { move, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, Math.min(4, scored.length));
    const total = top.reduce((sum, x) => sum + Math.exp((x.score - top[0].score) * 0.9), 0);
    let pick = rand() * total;
    let chosen = top[0].move;
    for (const candidate of top) {
      pick -= Math.exp((candidate.score - top[0].score) * 0.9);
      if (pick <= 0) { chosen = candidate.move; break; }
    }
    moves.push(chess.move(chosen).san);
  }
  return {
    id: desc.id,
    white: canonicalPlayerName(GMS[desc.whiteIdx]),
    black: canonicalPlayerName(GMS[desc.blackIdx]),
    result: desc.result,
    year: desc.year,
    tournament: TOURNAMENTS[desc.tournamentIdx],
    opening: opening.name,
    eco: opening.eco,
    moves,
  };
}

const ALL_REAL_SEEDS: CuratedGameSeed[] = [...CURATED_SEEDS, ...REAL_GAME_SEEDS, ...HISTORICAL_GAME_SEEDS, ...ARCHIVE_GAME_SEEDS];
const cleanText = (value: string) => value.trim().replace(/\s+/g, ' ');
const cleanTournament = (value: string) => cleanText(value.replace(/\\+/g, '\\'));

// ECO-donor opening labels: majority opening name per ECO in the compressed
// archive, used to relabel seed games whose detectOpening() has no book line.
const ECO_DONOR_LABEL = ((): Map<string, string> => {
  const counts = new Map<string, Map<string, number>>();
  for (const row of DB_INDEX) {
    const opening = row[6], eco = row[7];
    if (!eco || opening === 'Uncommon Opening') continue;
    if (!counts.has(eco)) counts.set(eco, new Map());
    const m = counts.get(eco)!;
    m.set(opening, (m.get(opening) || 0) + 1);
  }
  const out = new Map<string, string>();
  for (const [eco, m] of counts) {
    out.set(eco, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  }
  return out;
})();

const CURATED_GAMES: ChessGame[] = ALL_REAL_SEEDS.map((seed) => {
  const detected = detectOpening(seed.moves);
  const opening = detected.name === 'Uncommon Opening'
    ? { ...detected, name: ECO_DONOR_LABEL.get(seed.eco || detected.eco) ?? detected.name }
    : detected;
  return {
    id: seed.id,
    titleRu: seed.titleRu,
    titleEn: seed.titleEn,
    white: canonicalPlayerName(cleanText(seed.white)),
    black: canonicalPlayerName(cleanText(seed.black)),
    result: seed.result as GameResult,
    year: seed.year,
    tournament: cleanTournament(seed.tournament) + (seed.round && seed.round !== '?' ? ` · ${seed.round}` : ''),
    opening: opening.name,
    eco: seed.eco || opening.eco,
    moves: seed.moves,
    comments: seed.comments,
    curated: true,
  };
});

const CURATED_BY_ID = new Map(CURATED_GAMES.map((g) => [g.id, g]));
const MATERIALIZED = new Map<string, ChessGame>();

export const CATALOG_ENTRIES: CatalogEntry[] = [
  ...CURATED_GAMES.map((g) => ({
    id: g.id, white: g.white, black: g.black, result: g.result, year: g.year,
    tournament: g.tournament, opening: g.opening, eco: g.eco, plyCount: g.moves.length,
    curated: true, titleRu: g.titleRu, titleEn: g.titleEn,
  })),
  ...DESCRIPTORS.map((d) => ({
    id: d.id,
    white: canonicalPlayerName(GMS[d.whiteIdx]),
    black: canonicalPlayerName(GMS[d.blackIdx]),
    result: d.result,
    year: d.year,
    tournament: TOURNAMENTS[d.tournamentIdx],
    opening: OPENING_LINES[d.openingIdx].name,
    eco: OPENING_LINES[d.openingIdx].eco,
    plyCount: d.plyCount,
    curated: false,
  })),
];

export const ALL_GAMES: ChessGame[] = CURATED_GAMES;

const DESCRIPTOR_BY_ID = new Map(DESCRIPTORS.map((d) => [d.id, d]));
const ENTRY_BY_ID = new Map(CATALOG_ENTRIES.map((e) => [e.id, e]));

export function getGameById(id: string): ChessGame | undefined {
  const curated = CURATED_BY_ID.get(id);
  if (curated) return curated;
  const cached = MATERIALIZED.get(id);
  if (cached) return cached;
  const desc = DESCRIPTOR_BY_ID.get(id);
  if (!desc) return undefined;
  const game = materializeGenerated(desc);
  MATERIALIZED.set(id, game);
  return game;
}

export function getCatalogEntry(id: string): CatalogEntry | undefined {
  return ENTRY_BY_ID.get(id);
}

export function toCatalogEntry(game: ChessGame): CatalogEntry {
  return {
    id: game.id,
    white: game.white,
    black: game.black,
    result: game.result,
    year: game.year,
    tournament: game.tournament,
    opening: game.opening,
    eco: game.eco,
    plyCount: game.moves.length,
    curated: !!game.curated,
    titleRu: game.titleRu,
    titleEn: game.titleEn,
    userUploaded: game.userUploaded,
  };
}
