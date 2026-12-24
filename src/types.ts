export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';

export type MoveQuality =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'forced';

export interface ChessGame {
  id: string;
  white: string;
  black: string;
  result: GameResult;
  year: number;
  tournament: string;
  opening: string;
  eco?: string;
  moves: string[];
  /** 0-based ply index -> expert comment from curated PGN */
  comments?: Record<number, string>;
  titleRu?: string;
  titleEn?: string;
  curated?: boolean;
  userUploaded?: boolean;
  pgn?: string;
}

export interface CatalogEntry {
  id: string;
  white: string;
  black: string;
  result: GameResult;
  year: number;
  tournament: string;
  opening: string;
  eco?: string;
  plyCount: number;
  curated: boolean;
  titleRu?: string;
  titleEn?: string;
  userUploaded?: boolean;
}

export interface EngineScore {
  /** Centipawns from White's perspective */
  cp: number;
  /** Mate in N plies for White (positive) or Black (negative), undefined if none */
  mate?: number;
}

export interface EngineEvaluation extends EngineScore {
  fen: string;
  depth: number;
  bestMove: string;
  pv: string[];
  nodes: number;
  source: 'stockfish' | 'heuristic';
}

export interface MoveEvaluation {
  ply: number;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  /** Score of the position BEFORE the move, White perspective */
  scoreBefore: EngineScore;
  /** Score of the position AFTER the move, White perspective */
  scoreAfter: EngineScore;
  /** Centipawn loss from the mover's perspective (negative = improvement) */
  loss: number;
  quality: MoveQuality;
  bestMove?: string;
  bestSan?: string;
  depth: number;
  source: 'stockfish' | 'heuristic';
  /** Translation key for the generated explanation */
  reasonKey: string;
  reasonParams?: Record<string, string | number>;
  comment?: string;
}

export interface AnalysisState {
  evaluations: MoveEvaluation[];
  progress: number;
  total: number;
  analyzing: boolean;
  engineReady: boolean;
  error?: string;
}

export type Language = 'ru' | 'en';
export type ThemeName = 'neon-dark' | 'neon-light' | 'club-dark' | 'club-light';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: number;
}
