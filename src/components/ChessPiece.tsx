
interface ChessPieceProps {
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  color: 'w' | 'b';
  size?: number | string;
}

export function ChessPiece({ type, color, size = '100%' }: ChessPieceProps) {
  const isWhite = color === 'w';
  const fill = isWhite ? '#fcfcff' : '#222539';
  const stroke = isWhite ? '#24283e' : '#e9ecff';
  const detail = isWhite ? '#24283e' : '#e9ecff';

  return (
    <svg
      viewBox="0 0 45 45"
      width={size}
      height={size}
      style={{ display: 'block', filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.35))' }}
      aria-label={`${isWhite ? 'white' : 'black'} ${type}`}
    >
      <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {type === 'p' && (
          <>
            <circle cx="22.5" cy="13.5" r="5.3" />
            <path d="M17.2 20.2c0 3.4-2 5.2-3.4 8.3h17.4c-1.4-3.1-3.4-4.9-3.4-8.3z" />
            <path d="M12.2 31.2h20.6l2.2 5.2H10z" />
          </>
        )}
        {type === 'r' && (
          <>
            <path d="M10.5 9h5v4.5h4.2V9h5.6v4.5h4.2V9h5v10l-3.2 3v13.5H13.7V22l-3.2-3z" />
            <path d="M12.5 36.5h20v3.2h-20z" />
            <path d="M16 18.5h13" fill="none" stroke={detail} strokeWidth="1.1" />
          </>
        )}
        {type === 'n' && (
          <>
            <path d="M21.5 8.5c4.4.2 8.2 3 8.5 7.4.2 2.6-1.1 4.6-2.9 6.1l5.4 13.8H12.6c-.6-4.7 1.8-7.7 3.8-11.2-1.9-.6-3.5-2.2-3.3-4.4.2-1.8 1.6-2.5 2.9-2.1 1.1.3 2.1 1 3 1.5-.2-2.6-.3-5.7 2.5-11.1z" />
            <circle cx="25.5" cy="14.5" r="1.1" fill={detail} stroke="none" />
            <path d="M12.6 36.8h19.9v3H12.6z" />
          </>
        )}
        {type === 'b' && (
          <>
            <circle cx="22.5" cy="10" r="2.6" />
            <path d="M22.5 13.8c-5.6 3.3-8.4 8.7-7.4 14.4h14.8c1-5.7-1.8-11.1-7.4-14.4z" />
            <path d="M19 21.5l6.8 5.2" fill="none" stroke={detail} strokeWidth="1.5" />
            <path d="M13.5 30.8h18l2 5.4h-22z" />
            <path d="M12 37.5h21v2.6H12z" />
          </>
        )}
        {type === 'q' && (
          <>
            <circle cx="8.5" cy="12.5" r="2.3" />
            <circle cx="17" cy="8.5" r="2.3" />
            <circle cx="28" cy="8.5" r="2.3" />
            <circle cx="36.5" cy="12.5" r="2.3" />
            <path d="M10.2 16.5l4.5 13.5h15.6l4.5-13.5-7.1 5.7-5.2-10-5.2 10z" />
            <path d="M13 32.5h19l2 4.5H11z" />
            <path d="M11.5 38h22v2.6h-22z" />
          </>
        )}
        {type === 'k' && (
          <>
            <path d="M20.2 6.5h4.6v4.2h4.2v4h-4.2v3.8h-4.6v-3.8H16v-4h4.2z" />
            <path d="M13.5 20.5c0-3.4 4-5 9-5s9 1.6 9 5l-3.2 10h-11.6z" />
            <path d="M13 32.5h19l2 4.5H11z" />
            <path d="M11.5 38h22v2.6h-22z" />
            <path d="M16.8 23.5h11.4" fill="none" stroke={detail} strokeWidth="1.2" />
          </>
        )}
      </g>
    </svg>
  );
}
