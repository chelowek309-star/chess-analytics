import { useMemo } from 'react';
import { ChessPiece } from './ChessPiece';

interface CapturedPiecesProps {
  fen: string;
  color: 'w' | 'b';
  materialDiff: number;
}

const START: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
const ORDER = ['q', 'r', 'b', 'n', 'p'] as const;

function pieceCounts(fen: string): Record<string, number> {
  const counts: Record<string, number> = {};
  const placement = fen.split(' ')[0];
  for (const ch of placement) {
    if (ch === '/' || /\d/.test(ch)) continue;
    counts[ch] = (counts[ch] ?? 0) + 1;
  }
  return counts;
}

export function CapturedPieces({ fen, color, materialDiff }: CapturedPiecesProps) {
  const enemy = color === 'w' ? 'b' : 'w';
  const captured = useMemo(() => {
    const counts = pieceCounts(fen);
    const list: { type: string; count: number }[] = [];
    for (const type of ORDER) {
      const key = `${enemy}${type}`;
      const n = Math.max(0, (START[type] ?? 0) - (counts[key] ?? 0));
      if (n > 0) list.push({ type, count: n });
    }
    return list;
  }, [fen, enemy]);

  if (captured.length === 0 && materialDiff <= 0) return null;

  return (
    <span className="flex items-center gap-1.5 shrink-0" title="Забранные фигуры / Captured pieces">
      <span
        className="flex items-center px-1.5 py-0.5 rounded-[6px]"
        style={{ background: enemy === 'w' ? '#30312e' : '#deded8' }}
      >
        {captured.flatMap(({ type, count }) =>
          Array.from({ length: count }, (_, i) => (
            <span key={`${type}-${i}`} className="block -ml-[5px] first:ml-0" style={{ width: 17, height: 17 }}>
              <ChessPiece type={type as 'p' | 'n' | 'b' | 'r' | 'q'} color={enemy} />
            </span>
          )),
        )}
      </span>
      {materialDiff > 0 && (
        <span className="mono text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
          +{materialDiff}
        </span>
      )}
    </span>
  );
}
