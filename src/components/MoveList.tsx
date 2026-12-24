import type React from 'react';
import { useEffect, useRef } from 'react';
import type { MoveEvaluation } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { explainMove, qualityInfo } from '@/utils/moveExplanations';
import { scoreToText } from '@/utils/chessEngine';

interface MoveListProps {
  moves: string[];
  evaluations: MoveEvaluation[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export function MoveList({ moves, evaluations, currentPly, onSelectPly }: MoveListProps) {
  const { language, t } = useLanguage();
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [currentPly]);

  const current = evaluations.find((e) => e.ply === currentPly - 1);
  const rows: React.ReactNode[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    const whitePly = i + 1;
    const blackPly = i + 2;
    rows.push(
      <div key={i} className="grid grid-cols-[2.2rem_1fr_1fr] items-center gap-1 px-1.5 py-0.5 rounded-lg text-sm">
        <span className="text-xs font-semibold text-right pr-1" style={{ color: 'var(--muted)' }}>{i / 2 + 1}.</span>
        {[whitePly, blackPly].map((ply) => {
          const idx = ply - 1;
          const evalItem = evaluations[idx];
          const q = evalItem ? qualityInfo(evalItem.quality, language) : null;
          const isActive = currentPly === ply;
          const isAnalyzed = !!evalItem && evalItem.source === 'stockfish';
          return (
            <button
              key={ply}
              ref={isActive ? activeRef : undefined}
              type="button"
              onClick={() => onSelectPly(ply)}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-left font-semibold transition truncate"
              style={{
                background: isActive ? 'var(--accent-soft)' : 'transparent',
                color: isActive ? 'var(--accent)' : 'var(--text)',
                outline: isActive ? '1px solid var(--accent)' : 'none',
              }}
            >
              {q && <span className="text-xs shrink-0" title={q.label}>{q.icon}</span>}
              <span className="truncate">{moves[idx]}</span>
              {!isAnalyzed && <span className="ml-auto text-[9px] pulse-soft" style={{ color: 'var(--muted)' }}>●</span>}
            </button>
          );
        })}
      </div>,
    );
  }

  return (
    <div className="panel flex flex-col overflow-hidden" style={{ background: 'var(--surface)' }}>
      <div className="px-3 py-2 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
        <span className="text-sm font-bold">♟ {t('moves')}</span>
        <span className="text-[11px]" style={{ color: 'var(--muted)' }}>{evaluations.length}/{moves.length}</span>
      </div>
      <div className="flex-1 overflow-y-auto px-1 py-1.5 max-h-[360px] min-h-[220px]">
        {rows}
      </div>
      <div className="border-t p-3 min-h-[120px]" style={{ borderColor: 'var(--border)', background: 'var(--bg-2)' }}>
        {current ? (
          <div className="space-y-1.5 text-xs fade-up" key={current.ply}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm">
                {qualityInfo(current.quality, language).icon} {qualityInfo(current.quality, language).label}
                <span className="ml-2 font-mono" style={{ color: 'var(--accent)' }}>{current.san}</span>
              </span>
              <span className="font-mono font-bold" style={{ color: 'var(--muted)' }}>
                {scoreToText(current.scoreAfter, language)}
              </span>
            </div>
            <p style={{ color: 'var(--muted)' }}>{explainMove(current, language)}</p>
            {current.bestMove && current.bestMove !== current.uci && (
              <div style={{ color: 'var(--muted)' }}>
                {t('bestMove')}: <span className="font-mono font-bold" style={{ color: 'var(--accent-2)' }}>{current.bestSan ?? current.bestMove}</span>
              </div>
            )}
            {current.comment && (
              <div
                className="mt-1.5 p-2 rounded-lg border-l-2 italic leading-relaxed"
                style={{ borderColor: 'var(--accent)', background: 'var(--surface)', color: 'var(--text)' }}
              >
                {current.comment}
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs" style={{ color: 'var(--muted)' }}>
            {currentPly === 0 ? (language === 'ru' ? 'Начальная позиция — выберите ход для разбора' : 'Starting position — select a move to inspect') : t('engineLoading')}
          </div>
        )}
      </div>
    </div>
  );
}
