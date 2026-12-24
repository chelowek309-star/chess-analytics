import { PIECE_SVG } from '@/assets/pieces';

interface ChessPieceProps {
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  color: 'w' | 'b';
  size?: number | string;
}

export function ChessPiece({ type, color, size = '100%' }: ChessPieceProps) {
  return (
    <img
      src={PIECE_SVG[`${color}${type.toUpperCase()}`]}
      alt={`${color === 'w' ? 'white' : 'black'} ${type}`}
      draggable={false}
      style={{ width: size, height: size, display: 'block', userSelect: 'none' }}
    />
  );
}
