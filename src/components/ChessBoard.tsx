import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Square } from 'chess.js';
import { ChessPiece } from './ChessPiece';

interface ChessBoardProps {
  fen: string;
  orientation?: 'w' | 'b';
  lastMove?: { from: string; to: string } | null;
  bestMove?: { from: string; to: string } | null;
  moveDirection?: 1 | -1;
  className?: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

type Piece = { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' };

interface Glide {
  id: number;
  duration: number;
  movers: Record<string, { dx: number; dy: number }>;
  capture?: { square: string; piece: Piece };
  flash?: string;
}

function parsePlacement(fen: string): Record<string, Piece> {
  const board: Record<string, Piece> = {};
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, rowIdx) => {
    let fileIdx = 0;
    const rank = 8 - rowIdx;
    for (const ch of row) {
      if (/\d/.test(ch)) fileIdx += Number(ch);
      else {
        board[`${FILES[fileIdx]}${rank}`] = {
          color: ch === ch.toUpperCase() ? 'w' : 'b',
          type: ch.toLowerCase() as Piece['type'],
        };
        fileIdx++;
      }
    }
  });
  return board;
}

/** Displacement (in square widths/heights) to start a glide at `from` and land on `to`. */
function squareOffset(from: string, to: string, flipped: boolean): { dx: number; dy: number } {
  const fx = FILES.indexOf(from[0]);
  const fy = Number(from[1]) - 1;
  const tx = FILES.indexOf(to[0]);
  const ty = Number(to[1]) - 1;
  const sx = flipped ? 7 - tx : tx;
  const sy = flipped ? ty : 7 - ty;
  const ex = flipped ? 7 - fx : fx;
  const ey = flipped ? fy : 7 - fy;
  return { dx: (sx - ex) * 100, dy: (sy - ey) * 100 };
}

function stepDistance(from: string, to: string): number {
  return Math.max(Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0])), Math.abs(Number(from[1]) - Number(to[1])));
}

function centerOf(square: string, flipped: boolean): { x: number; y: number } | null {
  if (!square || square.length < 2) return null;
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  if (file < 0 || Number.isNaN(rank)) return null;
  return {
    x: (flipped ? 7 - file : file) * 12.5 + 6.25,
    y: (flipped ? rank - 1 : 8 - rank) * 12.5 + 6.25,
  };
}

export function ChessBoard({
  fen,
  orientation = 'w',
  lastMove,
  bestMove,
  moveDirection = 1,
  className = '',
}: ChessBoardProps) {
  const placement = useMemo(() => parsePlacement(fen), [fen]);
  const [glide, setGlide] = useState<Glide | null>(null);
  const prevFen = useRef<string | null>(null);
  const glideId = useRef(0);
  // Read the latest props at the moment FEN changes, without re-triggering the effect
  // on board flip or last-move highlight updates.
  const lastMoveRef = useRef(lastMove);
  const orientationRef = useRef(orientation);
  const directionRef = useRef(moveDirection);
  lastMoveRef.current = lastMove;
  orientationRef.current = orientation;
  directionRef.current = moveDirection;

  useEffect(() => {
    const prev = prevFen.current;
    prevFen.current = fen;
    if (!prev || prev === fen) { setGlide(null); return; }

    const before = parsePlacement(prev);
    const after = placement;
    const lm = lastMoveRef.current;
    const flipped = orientationRef.current === 'b';
    const dir = directionRef.current;
    const movers: Record<string, { dx: number; dy: number }> = {};
    let capture: Glide['capture'];
    let distance = 1;
    let flash: string | undefined;

    if (lm && lm.from.length === 2 && lm.to.length === 2) {
      const fromSq = dir === 1 ? lm.from : lm.to;
      const toSq = dir === 1 ? lm.to : lm.from;
      const moverPiece = after[toSq];
      if (moverPiece) {
        movers[toSq] = squareOffset(fromSq, toSq, flipped);
        distance = stepDistance(fromSq, toSq);
        flash = toSq;
      }
      // Castling: the rook slides simultaneously.
      if (moverPiece?.type === 'k' && Math.abs(FILES.indexOf(lm.from[0]) - FILES.indexOf(lm.to[0])) === 2) {
        const rank = lm.from[1];
        const kingside = FILES.indexOf(lm.to[0]) > FILES.indexOf(lm.from[0]);
        const rookFrom = `${kingside ? 'h' : 'a'}${rank}`;
        const rookTo = `${kingside ? 'f' : 'd'}${rank}`;
        if (dir === 1 && before[rookFrom]?.type === 'r' && after[rookTo]?.type === 'r') {
          movers[rookTo] = squareOffset(rookFrom, rookTo, flipped);
          distance = Math.max(distance, stepDistance(rookFrom, rookTo));
        } else if (dir === -1 && before[rookTo]?.type === 'r' && after[rookFrom]?.type === 'r') {
          movers[rookFrom] = squareOffset(rookTo, rookFrom, flipped);
          distance = Math.max(distance, stepDistance(rookTo, rookFrom));
        }
      }
      // Captured piece (including en passant) fades out on its square.
      if (dir === 1) {
        let capSq: string | undefined;
        if (before[lm.to] && before[lm.to].color !== after[lm.to]?.color) capSq = lm.to;
        else if (lm.from[0] !== lm.to[0] && lm.from[1] !== lm.to[1]) {
          // En passant: diagonal pawn move removes the enemy pawn beside the origin square.
          const epSq = `${lm.to[0]}${lm.from[1]}`;
          if (before[epSq]?.type === 'p' && before[epSq].color !== after[lm.to]?.color && !after[epSq]) {
            capSq = epSq;
          }
        }
        if (capSq && before[capSq]) capture = { square: capSq, piece: before[capSq] };
      }
    }

    // Fallback when no lastMove is supplied: infer the moved piece from the diff.
    if (Object.keys(movers).length === 0) {
      const removed: string[] = [];
      const added: string[] = [];
      for (const sq of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const b = before[sq];
        const a = after[sq];
        if (b && (!a || a.color !== b.color || a.type !== b.type)) removed.push(sq);
        if (a && (!b || a.color !== b.color || a.type !== b.type)) added.push(sq);
      }
      outer: for (const to of added) {
        for (const from of removed) {
          if (before[from] && after[to] && before[from].color === after[to].color && stepDistance(from, to) > 0) {
            movers[to] = squareOffset(from, to, flipped);
            distance = stepDistance(from, to);
            flash = to;
            break outer;
          }
        }
      }
    }

    if (Object.keys(movers).length === 0) { setGlide(null); return; }
    const id = ++glideId.current;
    const duration = Math.min(310, 175 + Math.max(0, distance - 1) * 24);
    setGlide({ id, duration, movers, capture, flash });
    const timer = window.setTimeout(() => {
      setGlide((g) => (g?.id === id ? null : g));
    }, duration + 40);
    return () => window.clearTimeout(timer);
  }, [fen, placement]);

  const checkSquare = useMemo(() => {
    try {
      const chess = new Chess(fen);
      if (!chess.inCheck()) return null;
      const kingColor = chess.turn();
      for (const row of chess.board()) {
        for (const piece of row) {
          if (piece?.type === 'k' && piece.color === kingColor) return piece.square;
        }
      }
    } catch { /* invalid FEN */ }
    return null;
  }, [fen]);

  const flipped = orientation === 'b';
  const bestFrom = bestMove ? centerOf(bestMove.from, flipped) : null;
  const bestTo = bestMove ? centerOf(bestMove.to, flipped) : null;
  const arrow = bestFrom && bestTo && bestMove && bestMove.from !== bestMove.to
    ? (() => {
        const dx = bestTo.x - bestFrom.x;
        const dy = bestTo.y - bestFrom.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const x2 = bestTo.x - ux * 3;
        const y2 = bestTo.y - uy * 3;
        const head = 3.1;
        const half = 2.2;
        const bx = x2 - ux * head;
        const by = y2 - uy * head;
        const px = -uy;
        const py = ux;
        return `M ${bx + px * half} ${by + py * half} L ${x2} ${y2} L ${bx - px * half} ${by - py * half} Z`;
      })()
    : null;

  const squares = [];
  for (let visualRow = 0; visualRow < 8; visualRow++) {
    const rank = flipped ? visualRow + 1 : 8 - visualRow;
    for (let visualCol = 0; visualCol < 8; visualCol++) {
      const file = flipped ? FILES[7 - visualCol] : FILES[visualCol];
      const square = `${file}${rank}` as Square;
      const isLight = (FILES.indexOf(file) + rank) % 2 === 1;
      const piece = placement[square];
      const isLast = lastMove && (square === lastMove.from || square === lastMove.to);
      const isBestTarget = bestMove && square === bestMove.to;
      const isBestSource = bestMove && square === bestMove.from;
      const isCheck = square === checkSquare;
      const coordColor = isLight ? '#5d7842' : '#ebecd0';
      const mover = glide?.movers[square];
      const captured = glide?.capture?.square === square ? glide.capture.piece : null;
      squares.push(
        <div
          key={square}
          className="square-highlight flex items-center justify-center"
          style={{ backgroundColor: isLight ? 'var(--board-light)' : 'var(--board-dark)' }}
          data-square={square}
        >
          {isLast && (
            <div className="absolute inset-0 pointer-events-none" style={{ background: 'var(--last-move)' }} />
          )}
          {glide?.flash === square && (
            <div
              key={`flash-${glide.id}`}
              className="absolute inset-0 pointer-events-none square-land"
              style={{ boxShadow: 'inset 0 0 0 3px rgba(246, 246, 105, 0.65)' }}
            />
          )}
          {isBestSource && !isLast && (
            <div className="absolute inset-0 pointer-events-none" style={{ background: 'var(--best-from)' }} />
          )}
          {isBestTarget && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: 'var(--best-to)',
                boxShadow: 'inset 0 0 0 2px rgba(80, 140, 35, 0.55)',
              }}
            />
          )}
          {isCheck && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: 'radial-gradient(circle, rgba(230,40,30,0.85) 0%, rgba(230,40,30,0.45) 45%, rgba(230,40,30,0) 75%)' }}
            />
          )}
          {visualCol === 0 && (
            <span className="board-coord left-[3px] top-[2px]" style={{ color: coordColor }}>{rank}</span>
          )}
          {visualRow === 7 && (
            <span className="board-coord right-[3px] bottom-[2px]" style={{ color: coordColor }}>{file}</span>
          )}
          {captured && (
            <div
              key={`cap-${glide?.id}`}
              className="piece-cell flex items-center justify-center pointer-events-none"
              style={{ animation: `piece-capture ${Math.min(210, glide?.duration ?? 180)}ms ease-in forwards` }}
            >
              <div className="w-[92%] h-[92%] piece-shadow">
                <ChessPiece type={captured.type} color={captured.color} />
              </div>
            </div>
          )}
          {piece && (
            <div
              key={`${square}-${piece.color}${piece.type}-${glide?.id ?? 0}`}
              className="piece-cell flex items-center justify-center"
              style={mover ? {
                animation: `piece-glide ${glide?.duration ?? 200}ms cubic-bezier(0.22, 0.85, 0.28, 1)`,
                ['--dx' as string]: `${mover.dx}%`,
                ['--dy' as string]: `${mover.dy}%`,
              } : undefined}
            >
              <div className="w-[92%] h-[92%] piece-shadow">
                <ChessPiece type={piece.type} color={piece.color} />
              </div>
            </div>
          )}
        </div>,
      );
    }
  }

  return (
    <div className={`relative aspect-square w-full select-none ${className}`}>
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {squares}
      </div>
      {arrow && bestFrom && bestTo && (
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none">
          <path
            d={arrow}
            fill="rgba(111, 168, 56, 0.88)"
            stroke="rgba(50, 95, 20, 0.55)"
            strokeWidth="0.35"
          />
          <line
            x1={bestFrom.x}
            y1={bestFrom.y}
            x2={bestTo.x - (bestTo.x - bestFrom.x) * 0.08}
            y2={bestTo.y - (bestTo.y - bestFrom.y) * 0.08}
            stroke="rgba(111, 168, 56, 0.78)"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}
