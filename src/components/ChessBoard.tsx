import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Square } from 'chess.js';
import { ChessPiece } from './ChessPiece';

interface ChessBoardProps {
  fen: string;
  orientation?: 'w' | 'b';
  lastMove?: { from: string; to: string } | null;
  bestMove?: { from: string; to: string } | null;
  className?: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

type Piece = { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' };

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

export function ChessBoard({ fen, orientation = 'w', lastMove, bestMove, className = '' }: ChessBoardProps) {
  const placement = useMemo(() => parsePlacement(fen), [fen]);
  const [anim, setAnim] = useState<{ square: string; dx: number; dy: number } | null>(null);
  const prevFen = useRef<string | null>(null);

  useEffect(() => {
    const prev = prevFen.current;
    prevFen.current = fen;
    if (!prev || prev === fen) return;
    const before = parsePlacement(prev);
    const moved = Object.keys(placement).find(
      (sq) => placement[sq].color === before[sq]?.color && placement[sq].type === before[sq]?.type
        && (before[sq] === undefined || lastMove?.from === sq || !before[sq]),
    );
    if (lastMove && placement[lastMove.to]) {
      const offset = squareOffset(lastMove.from, lastMove.to, orientation === 'b');
      setAnim({ square: lastMove.to, dx: offset.dx, dy: offset.dy });
      const timer = window.setTimeout(() => setAnim(null), 200);
      return () => window.clearTimeout(timer);
    }
    if (moved) {
      setAnim({ square: moved, dx: 0, dy: 0 });
      const timer = window.setTimeout(() => setAnim(null), 200);
      return () => window.clearTimeout(timer);
    }
  }, [fen, lastMove, orientation, placement]);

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
      const animation = anim?.square === square ? anim : null;
      const coordColor = isLight ? '#5d7842' : '#ebecd0';
      squares.push(
        <div
          key={square}
          className="square-highlight flex items-center justify-center"
          style={{
            backgroundColor: isLight ? 'var(--board-light)' : 'var(--board-dark)',
          }}
          data-square={square}
        >
          {isLast && (
            <div className="absolute inset-0 pointer-events-none" style={{ background: 'var(--last-move)' }} />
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
          {piece && (
            <div
              key={`${square}-${piece.color}${piece.type}`}
              className={animation ? 'piece-animate relative w-[92%] h-[92%]' : 'relative w-[92%] h-[92%]'}
              style={animation ? { ['--dx' as string]: `${animation.dx}%`, ['--dy' as string]: `${animation.dy}%` } : undefined}
            >
              <ChessPiece type={piece.type} color={piece.color} />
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
