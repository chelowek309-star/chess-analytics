import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Square } from 'chess.js';
import { ChessPiece } from './ChessPiece';

interface ChessBoardProps {
  fen: string;
  orientation?: 'w' | 'b';
  lastMove?: { from: string; to: string } | null;
  className?: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function parsePlacement(fen: string): Record<string, { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' }> {
  const board: Record<string, { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' }> = {};
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, rowIdx) => {
    let fileIdx = 0;
    const rank = 8 - rowIdx;
    for (const ch of row) {
      if (/\d/.test(ch)) fileIdx += Number(ch);
      else {
        board[`${FILES[fileIdx]}${rank}`] = {
          color: ch === ch.toUpperCase() ? 'w' : 'b',
          type: ch.toLowerCase() as 'p' | 'n' | 'b' | 'r' | 'q' | 'k',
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

export function ChessBoard({ fen, orientation = 'w', lastMove, className = '' }: ChessBoardProps) {
  const placement = useMemo(() => parsePlacement(fen), [fen]);
  const [anim, setAnim] = useState<{ square: string; dx: number; dy: number } | null>(null);
  const prevFen = useRef<string | null>(null);

  useEffect(() => {
    const prev = prevFen.current;
    prevFen.current = fen;
    if (!prev || prev === fen) return;
    const before = parsePlacement(prev);
    // Find the square that gained a piece compared to previous position
    const moved = Object.keys(placement).find(
      (sq) => placement[sq].color === before[sq]?.color && placement[sq].type === before[sq]?.type
        && (before[sq] === undefined || lastMove?.from === sq || !before[sq]),
    );
    if (lastMove && placement[lastMove.to]) {
      const offset = squareOffset(lastMove.from, lastMove.to, orientation === 'b');
      setAnim({ square: lastMove.to, dx: offset.dx, dy: offset.dy });
      const timer = window.setTimeout(() => setAnim(null), 240);
      return () => window.clearTimeout(timer);
    }
    if (moved) {
      setAnim({ square: moved, dx: 0, dy: 0 });
      const timer = window.setTimeout(() => setAnim(null), 240);
      return () => window.clearTimeout(timer);
    }
  }, [fen, lastMove, orientation, placement]);

  const checkSquare = useMemo(() => {
    try {
      const chess = new Chess(fen);
      if (!chess.inCheck()) return null;
      const kingColor = chess.turn();
      const board = chess.board();
      for (const row of board) {
        for (const piece of row) {
          if (piece?.type === 'k' && piece.color === kingColor) return piece.square;
        }
      }
    } catch { /* ignore invalid FEN */ }
    return null;
  }, [fen]);

  const squares = [];
  for (let visualRow = 0; visualRow < 8; visualRow++) {
    const rank = orientation === 'w' ? 8 - visualRow : visualRow + 1;
    for (let visualCol = 0; visualCol < 8; visualCol++) {
      const file = orientation === 'w' ? FILES[visualCol] : FILES[7 - visualCol];
      const square = `${file}${rank}` as Square;
      const isLight = (FILES.indexOf(file) + rank) % 2 === 1;
      const piece = placement[square];
      const isLast = lastMove && (square === lastMove.from || square === lastMove.to);
      const isCheck = square === checkSquare;
      const animation = anim?.square === square ? anim : null;
      squares.push(
        <div
          key={square}
          className="square-highlight relative flex items-center justify-center"
          style={{
            backgroundColor: isLight ? 'var(--board-light)' : 'var(--board-dark)',
            backgroundImage: isLast
              ? `linear-gradient(${isLight ? 'rgba(250,204,21,0.14)' : 'rgba(250,204,21,0.22)'}, var(--last-move))`
              : undefined,
            boxShadow: isCheck ? 'inset 0 0 0 4px var(--check)' : undefined,
          }}
          data-square={square}
        >
          {visualCol === 0 && (
            <span
              className="absolute left-1 top-0.5 text-[10px] font-bold pointer-events-none"
              style={{ color: isLight ? 'var(--board-dark)' : 'var(--board-light)', opacity: 0.85 }}
            >{rank}</span>
          )}
          {visualRow === 7 && (
            <span
              className="absolute right-1 bottom-0.5 text-[10px] font-bold pointer-events-none"
              style={{ color: isLight ? 'var(--board-dark)' : 'var(--board-light)', opacity: 0.85 }}
            >{file}</span>
          )}
          {piece && (
            <div
              key={`${square}-${piece.color}${piece.type}`}
              className={animation ? 'piece-animate w-[90%] h-[90%]' : 'w-[90%] h-[90%]'}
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
    <div
      className={`grid grid-cols-8 grid-rows-8 aspect-square w-full overflow-hidden rounded-xl border shadow-xl ${className}`}
      style={{ borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
    >
      {squares}
    </div>
  );
}
