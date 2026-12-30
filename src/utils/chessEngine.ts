import { Chess, type Square, type Move } from 'chess.js';
import type { EngineScore, Language } from '@/types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export interface PositionSnapshot {
  fen: string;
  turn: 'w' | 'b';
  legalMoves: number;
  inCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  material: { white: number; black: number };
}

export function createChess(fen?: string): Chess {
  return fen ? new Chess(fen) : new Chess();
}

export function buildPositions(moves: string[], startFen = START_FEN): { chess: Chess; fens: string[]; sans: string[]; ucis: string[] } {
  const chess = new Chess(startFen);
  const fens: string[] = [chess.fen()];
  const sans: string[] = [];
  const ucis: string[] = [];
  for (const san of moves) {
    try {
      const move = chess.move(san);
      fens.push(chess.fen());
      sans.push(move.san);
      ucis.push(moveToUci(move));
    } catch {
      break;
    }
  }
  return { chess, fens, sans, ucis };
}

export function moveToUci(move: Move): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

export function uciToSan(chess: Chess, uci: string): string | undefined {
  if (!uci || uci.length < 4) return undefined;
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promotion = uci.slice(4) || undefined;
  try {
    return chess.move({ from, to, promotion }).san;
  } catch {
    return undefined;
  }
}

export function snapshot(chess: Chess): PositionSnapshot {
  return {
    fen: chess.fen(),
    turn: chess.turn(),
    legalMoves: chess.moves().length,
    inCheck: chess.inCheck(),
    isCheckmate: chess.isCheckmate(),
    isDraw: chess.isDraw(),
    material: materialBalance(chess),
  };
}

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export function materialBalance(chess: Chess): { white: number; black: number } {
  let white = 0;
  let black = 0;
  for (const row of chess.board()) {
    for (const piece of row) {
      if (!piece) continue;
      if (piece.color === 'w') white += PIECE_VALUES[piece.type];
      else black += PIECE_VALUES[piece.type];
    }
  }
  return { white, black };
}

export function scoreToWhitePerspective(scoreCp: number, turn: 'w' | 'b'): EngineScore {
  const sign = turn === 'w' ? 1 : -1;
  return { cp: scoreCp * sign };
}

export function scoreToText(score: EngineScore, _language: Language): string {
  if (score.mate !== undefined) {
    const sign = score.mate > 0 ? '+' : '-';
    return `${sign}M${Math.abs(score.mate)}`;
  }
  const pawns = score.cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

export function scoreToCp(score: EngineScore, perspective: 'w' | 'b'): number {
  if (score.mate !== undefined) {
    const mateWhite = score.mate > 0 ? 10000 - Math.abs(score.mate) * 10 : -10000 + Math.abs(score.mate) * 10;
    return perspective === 'w' ? mateWhite : -mateWhite;
  }
  return perspective === 'w' ? score.cp : -score.cp;
}

export function evalToWinProbability(score: EngineScore): number {
  if (score.mate !== undefined) return score.mate > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-score.cp / 400));
}

/** Fast material + activity heuristic used only as an instant placeholder before Stockfish finishes */
export function heuristicEvaluate(fen: string): EngineScore {
  const chess = new Chess(fen);
  const mat = materialBalance(chess);
  let score = (mat.white - mat.black) * 100;
  const center = ['d4', 'e4', 'd5', 'e5'];
  for (const sq of center) {
    const p = chess.get(sq as Square);
    if (p) score += (p.color === 'w' ? 12 : -12);
  }
  if (chess.inCheck()) score += chess.turn() === 'w' ? -25 : 25;
  if (chess.isCheckmate()) return { cp: chess.turn() === 'w' ? -100000 : 100000, mate: chess.turn() === 'w' ? 0 : 0 };
  // UCI score is always from side-to-move perspective
  return chess.turn() === 'w' ? { cp: score } : { cp: -score };
}

export function isOpeningMove(ply: number, moves: string[]): boolean {
  if (ply >= 14) return false;
  const prefix = moves.slice(0, Math.min(ply + 1, 12));
  return KNOWN_OPENING_PREFIXES.some((line) => prefix.every((m, i) => line[i] === m));
}

export const KNOWN_OPENING_PREFIXES: string[][] = [
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4'],
  ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5', 'Nfd7'],
  ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'],
  ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'],
  ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'],
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'],
  ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5'],
  ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5'],
  ['Nf3', 'd5', 'd4', 'Nf6', 'c4', 'e6', 'Nc3', 'Be7', 'Bg5', 'h6'],
  ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'Bg4'],
  ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f3', 'Bg7', 'Be3', 'c6'],
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3'],
  ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'Bd6', 'Bg3', 'O-O'],
  ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nc6', 'd3', 'Bc5', 'f4', 'd6'],
];

export function detectOpening(moves: string[]): { name: string; eco: string } {
  const s = moves.join(' ');
  const rules: [string, string, string][] = [
    ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Sicilian Defense: Najdorf Variation', 'B90'],
    ['e4 c5 Nf3 Nc6 d4 cxd4 Nxd4', 'Sicilian Defense: Open', 'B32'],
    ['e4 c5', 'Sicilian Defense', 'B20'],
    ['e4 e5 Nf3 Nc6 Bb5', 'Ruy Lopez', 'C60'],
    ['e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'Evans Gambit', 'C51'],
    ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game', 'C50'],
    ['e4 e5 f4', "King's Gambit", 'C30'],
    ['e4 e5 Nc3 Nf6 Bc4', 'Vienna Game', 'C25'],
    ['e4 e6', 'French Defense', 'C00'],
    ['e4 c6', 'Caro-Kann Defense', 'B10'],
    ['e4 d5 exd5', 'Scandinavian Defense', 'B01'],
    ['e4 d6', 'Pirc Defense', 'B07'],
    ['e4 Nf6', "Alekhine's Defense", 'B02'],
    ['d4 d5 c4 e6', "Queen's Gambit Declined", 'D30'],
    ['d4 d5 c4 c6', 'Slav Defense', 'D10'],
    ['d4 d5 c4 dxc4', "Queen's Gambit Accepted", 'D20'],
    ['d4 d5 Bf4', 'London System', 'D02'],
    ['d4 Nf6 c4 g6 Nc3 d5', 'Grünfeld Defense', 'D80'],
    ['d4 Nf6 c4 g6', 'King\'s Indian Defense', 'E60'],
    ['d4 Nf6 c4 e6 Nc3 Bb4', 'Nimzo-Indian Defense', 'E20'],
    ['d4 Nf6 c4 e6', "Queen's Indian / Indian Defense", 'E00'],
    ['c4 e5 Nc3', 'English Opening', 'A20'],
    ['Nf3 d5 d4', 'Réti Opening', 'A06'],
    ['f4', "Bird's Opening", 'A02'],
    ['e4 e5 Nf3 d6', 'Philidor Defense', 'C41'],
    ['e4 e5 Nf3 Nf6', "Petrov's Defense", 'C42'],
    ['e4 e5 Nf3 Nc6 d4', 'Scotch Game', 'C44'],
    ['Nc3 d5 e4 dxe4 d4', 'Nimzowitsch Defense', 'B00'],
    ['Nf3 Nc6 d4 d5 e3', "Queen's Pawn Game", 'D02'],
    ['Nf3 Nf6 c4 b6', "Queen's Indian / Indian Defense", 'E15'],
    ['Nf3 d5 g3', 'Réti Opening', 'A07'],
    ['e3 d6 f4', "Bird's Opening", 'A02'],
    ['Nf3 f5 d3', "Bird's Opening", 'A04'],
    ['c4 e6 e3 Nf6', 'English Opening', 'A13'],
    ['Nf3 c5 c4', 'English Opening', 'A30'],
    ['c4 c5 Nf3 g6 d4 Bg7 e4', "King's Indian Defense", 'E60'],
    ['c4 c5', 'English Opening', 'A30'],
    ['c4 Nf6 d4 e6 Nc3 Bb4 Qc2', 'Nimzo-Indian Defense', 'E39'],
    ['b3 Nf6 Bb2', "Queen's Indian / Indian Defense", 'A01'],
    ['Nf3 Nf6 c4 c5', 'English Opening', 'A31'],
    ['c4 c6 Nf3 d5 b3', 'English Opening', 'A12'],
    ['c4 Nf6 Nf3 c6 d4 d5', 'Slav Defense', 'D12'],
    ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4', 'Italian Game: Giuoco Piano', 'C53'],
    ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6', 'Ruy Lopez: Morphy Defense', 'C78'],
    ['e4 e5 Nf3 Nc6 Bb5 d6', 'Ruy Lopez: Steinitz Defense', 'C62'],
    ['e4 e5 Nf3 Nc6 Bb5 a6', 'Ruy Lopez: Morphy Defense', 'C78'],
    ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6', "King's Indian Defense", 'E61'],
    ['d4 Nf6 c4 e6 Nf3 d5 Nc3', "Queen's Indian / Indian Defense", 'E00'],
    ['d4 d5 c4 e6 Nc3 Nf6 Bg5', "Queen's Gambit Declined", 'D35'],
    ['e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6', 'Sicilian Defense: Taimanov', 'B47'],
    ['Nf3 d5 c4 e6 g3', 'Réti Opening', 'A09'],
    ['e4 e5 f4 exf4', "King's Gambit Accepted", 'C33'],
    ['e4 c5 Nf3 e6', 'Sicilian Defense: Taimanov', 'B47'],
    ['e4 c5 Nc3', 'Sicilian Defense: Closed', 'B23'],
    ['e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5', 'Sicilian Defense: Open', 'B32'],
    ['e4 e6 d4 d5 Nc3', 'French Defense: Classical', 'C11'],
    ['e4 c6 d4 d5 Nc3', 'Caro-Kann Defense: Classical', 'B18'],
    ['e4 d6 d4', 'Pirc Defense', 'B07'],
    ['d4 d5 c4 e6 Nc3 Nf6', "Queen's Gambit Declined", 'D30'],
    ['d4 d5 c4 c6 Nf3 Nf6', 'Slav Defense', 'D10'],
    ['d4 d5 Nf3 Nf6 c4', "Queen's Gambit Declined", 'D30'],
    ['d4 Nf6 Nf3 g6', "King's Indian Defense", 'E60'],
    ['d4 Nf6 c4 d6', "King's Indian Defense", 'E60'],
    ['d4 Nf6 Nf3 d5', "Queen's Pawn Game", 'D02'],
    ['d4 e6 c4', "Queen's Pawn Game", 'A40'],
    ['Nf3 d5 c4', 'Réti Opening', 'A09'],
    ['Nf3 Nf6 c4 g6', "King's Indian Defense", 'E60'],
    ['Nf3 Nf6 c4 e6', "Queen's Indian / Indian Defense", 'E00'],
    ['c4 Nf6 Nc3 g6', "King's Indian Defense", 'E60'],
    ['c4 e6 Nc3 d5', 'English Opening', 'A20'],
    ['e4 e5 Bc4', 'Italian Game', 'C50'],
    ['d4 d5', "Queen's Pawn Game", 'D00'],
    ['e4', 'King\'s Pawn Opening', 'B00'],
    ['d4', "Queen's Pawn Opening", 'A40'],
  ];
  for (const [prefix, name, eco] of rules) {
    if (s.startsWith(prefix)) return { name, eco };
  }
  return { name: 'Uncommon Opening', eco: 'A00' };
}
