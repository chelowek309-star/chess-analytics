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
  /** Optional custom starting FEN for user-set-up positions */
  initialFen?: string;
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

export interface MoveInsight {
  consequenceKey: string;
  consequenceParams?: Record<string, string | number>;
  bestPurposeKey: string;
  bestPurposeParams?: Record<string, string | number>;
  threatKey?: string;
  threatParams?: Record<string, string | number>;
  tags: string[];
  winBefore: number;
  winAfter: number;
  materialLost: number;
  fork?: boolean;
  pin?: boolean;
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
  /** Principal variation from bestEval in SAN, starting with the best move */
  pvSan?: string;
  /** Short tactical/strategic motif key for the played move */
  motifKey?: string;
  /** Translation key describing why the engine's best move is better */
  bestReasonKey?: string;
  bestReasonParams?: Record<string, string | number>;
  /** Opponent's strongest reply to the played move (SAN) */
  threatSan?: string;
  /** Structured tactical/strategic insight */
  insight?: MoveInsight;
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

export type Language = 'ru' | 'en' | 'uk' | 'de' | 'es' | 'fr';

/** A text available in every UI language. */
export type LocalizedText = Record<Language, string>;
export type ThemeName = 'dark' | 'light';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: number;
}
