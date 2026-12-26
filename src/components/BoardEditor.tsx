import { useState } from 'react';
import { Chess } from 'chess.js';
import { START_FEN } from '@/utils/chessEngine';
import { useLanguage } from '@/contexts/LanguageContext';
import { ChessPiece } from './ChessPiece';

interface BoardEditorProps {
  initialFen?: string;
  onClose: () => void;
  onAnalyze: (fen: string) => void;
}

const FILES = 'abcdefgh';
const CYCLE = ['', 'P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k'];

function placementRows(fen: string): string[][] {
  const placement = fen.split(' ')[0] || START_FEN.split(' ')[0];
  return placement.split('/').map((row) => {
    const out: string[] = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push('');
      else out.push(ch);
    }
    return out;
  });
}

function rowsToFen(rows: string[][], turn: 'w' | 'b', castling: string, ep: string): string {
  const placement = rows.map((row) => {
    let out = '', empty = 0;
    for (const ch of row) {
      if (!ch) empty++;
      else { if (empty) { out += empty; empty = 0; } out += ch; }
    }
    if (empty) out += empty;
    return out;
  }).join('/');
  return `${placement} ${turn} ${castling || '-'} ${ep || '-'} 0 1`;
}

export function BoardEditor({ initialFen = START_FEN, onClose, onAnalyze }: BoardEditorProps) {
  const { language, t } = useLanguage();
  const ru = language === 'ru';
  const [rows, setRows] = useState<string[][]>(() => placementRows(initialFen));
  const [turn, setTurn] = useState<'w' | 'b'>(() => (initialFen.split(' ')[1] === 'b' ? 'b' : 'w'));
  const [castling, setCastling] = useState(() => initialFen.split(' ')[2] ?? 'KQkq');
  const [ep, setEp] = useState(() => initialFen.split(' ')[3] ?? '-');
  const [textFen, setTextFen] = useState(initialFen);
  const [error, setError] = useState<string | null>(null);

  const fen = rowsToFen(rows, turn, castling, ep);

  const cycleSquare = (r: number, c: number) => {
    setRows((prev) => prev.map((row, ri) => ri === r
      ? row.map((ch, ci) => ci === c ? CYCLE[(CYCLE.indexOf(ch) + 1) % CYCLE.length] : ch)
      : row));
    setError(null);
  };

  const loadText = () => {
    try {
      const chess = new Chess(textFen.trim());
      const valid = chess.fen();
      setRows(placementRows(valid));
      setTurn(chess.turn());
      setCastling(valid.split(' ')[2] ?? '-');
      setEp(valid.split(' ')[3] ?? '-');
      setError(null);
    } catch {
      setError(ru ? 'Некорректный FEN' : 'Invalid FEN');
    }
  };

  const submit = () => {
    try {
      const chess = new Chess(fen);
      onAnalyze(chess.fen());
      onClose();
    } catch {
      setError(ru ? 'Некорректная позиция: проверьте расстановку и королей' : 'Invalid position: check the placement and kings');
    }
  };

  const reset = () => {
    setRows(placementRows(START_FEN));
    setTurn('w'); setCastling('KQkq'); setEp('-'); setTextFen(START_FEN); setError(null);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="card w-full max-w-2xl p-5 fade-in max-h-[92vh] overflow-y-auto"
        style={{ boxShadow: 'var(--shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3 pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <h2 className="text-lg font-bold">{t('boardEditor')}</h2>
          <button type="button" className="btn icon" onClick={onClose} aria-label={t('close')}>×</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[minmax(220px,340px)_1fr] gap-4">
          <div className="aspect-square w-full grid grid-cols-8 grid-rows-8 rounded-[6px] overflow-hidden" style={{ border: '1px solid var(--border-strong)' }}>
            {rows.map((row, r) => row.map((ch, c) => {
              const isLight = (r + c) % 2 === 0;
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => cycleSquare(r, c)}
                  className="flex items-center justify-center p-0"
                  style={{ background: isLight ? 'var(--board-light)' : 'var(--board-dark)' }}
                  title={`${FILES[c]}${8 - r}`}
                >
                  {ch && <div className="w-[90%] h-[90%]"><ChessPiece
                    type={ch.toLowerCase() as 'p' | 'n' | 'b' | 'r' | 'q' | 'k'}
                    color={ch === ch.toUpperCase() ? 'w' : 'b'}
                  /></div>}
                </button>
              );
            }))}
          </div>

          <div className="space-y-3 text-[12px]">
            <div>
              <div className="font-semibold mb-1" style={{ color: 'var(--muted)' }}>
                {ru ? 'Клик по полю меняет фигуру' : 'Click a square to cycle pieces'}
              </div>
              <div className="flex gap-1.5 flex-wrap">
                <button type="button" className={`btn sm ${turn === 'w' ? 'active' : ''}`} onClick={() => setTurn('w')}>
                  {ru ? 'Ход белых' : 'White to move'}
                </button>
                <button type="button" className={`btn sm ${turn === 'b' ? 'active' : ''}`} onClick={() => setTurn('b')}>
                  {ru ? 'Ход чёрных' : 'Black to move'}
                </button>
              </div>
            </div>
            <div>
              <div className="font-semibold mb-1" style={{ color: 'var(--muted)' }}>{ru ? 'Рокировки' : 'Castling'}</div>
              <div className="flex gap-1.5">
                {['K', 'Q', 'k', 'q'].map((flag) => (
                  <button
                    key={flag}
                    type="button"
                    className={`btn sm mono ${castling.includes(flag) ? 'active' : ''}`}
                    onClick={() => setCastling((v) => v.includes(flag) ? v.replace(flag, '') : v + flag)}
                  >{flag}</button>
                ))}
              </div>
            </div>
            <div>
              <div className="font-semibold mb-1" style={{ color: 'var(--muted)' }}>{ru ? 'Поле взятия на проходе' : 'En passant square'}</div>
              <select className="input-field w-full" value={ep} onChange={(e) => setEp(e.target.value)}>
                <option value="-">—</option>
                {['a3','b3','c3','d3','e3','f3','g3','h3','a6','b6','c6','d6','e6','f6','g6','h6'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <div className="font-semibold mb-1" style={{ color: 'var(--muted)' }}>FEN</div>
              <textarea
                className="input-field w-full mono text-[11px]"
                rows={2}
                value={textFen}
                onChange={(e) => setTextFen(e.target.value)}
              />
              <div className="flex gap-1.5 mt-1.5 flex-wrap">
                <button type="button" className="btn sm" onClick={loadText}>{ru ? 'Применить FEN' : 'Load FEN'}</button>
                <button type="button" className="btn sm" onClick={reset}>{t('resetPosition')}</button>
              </div>
            </div>
            {error && <div style={{ color: 'var(--q-blunder)' }}>{error}</div>}
            <div className="mono text-[10px] break-all" style={{ color: 'var(--muted)' }}>{fen}</div>
            <button type="button" className="btn primary w-full" onClick={submit}>{t('analyzeFen')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
