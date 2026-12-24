import { useEffect, useRef, type ReactNode } from 'react';
import type { MoveEvaluation } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { qualityInfo } from '@/utils/moveExplanations';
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
  const listRef = useRef<HTMLDivElement>(null);
  // Scroll only the move list's own container — never the document (keeps the board fixed during autoplay).
  useEffect(() => {
    const box = listRef.current;
    const btn = activeRef.current;
    if (!box || !btn) return;
    const boxRect = box.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    if (btnRect.top < boxRect.top) box.scrollTop -= boxRect.top - btnRect.top + 6;
    else if (btnRect.bottom > boxRect.bottom) box.scrollTop += btnRect.bottom - boxRect.bottom + 6;
  }, [currentPly]);

  const rows: ReactNode[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    const whitePly = i + 1;
    const blackPly = i + 2;
    rows.push(
      <div
        key={i}
        className="grid grid-cols-[2.1rem_1fr_1fr] items-stretch text-[13px]"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <span className="mono text-[11px] flex items-center justify-end pr-2" style={{ color: 'var(--muted)' }}>
          {i / 2 + 1}.
        </span>
        {[whitePly, blackPly].map((ply) => {
          const idx = ply - 1;
          const evaluated = evaluations[idx];
          const info = evaluated ? qualityInfo(evaluated.quality, language) : null;
          const isActive = currentPly === ply;
          return (
            <button
              key={ply}
              ref={isActive ? activeRef : undefined}
              type="button"
              onClick={() => onSelectPly(ply)}
              className="flex items-center gap-1.5 px-2 py-1.5 text-left min-w-0 transition-colors"
              style={{
                background: isActive ? 'var(--accent-soft)' : 'transparent',
                boxShadow: isActive ? 'inset 3px 0 0 var(--accent)' : 'none',
              }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'var(--surface-2)'; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
            >
              {info?.badge ? (
                <span className={`qbadge ${info.tone}`} title={info.label}>{info.symbol}</span>
              ) : null}
              <span className="mono font-semibold truncate">{moves[idx]}</span>
              {evaluated && (
                <span className="mono text-[10px] ml-auto shrink-0" style={{ color: 'var(--muted)' }}>
                  {scoreToText(evaluated.scoreAfter, language)}
                </span>
              )}
            </button>
          );
        })}
      </div>,
    );
  }

  return (
    <div className="card flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
        <span className="font-bold text-[14px]">{t('moves')}</span>
        <span className="mono text-[11px]" style={{ color: 'var(--muted)' }}>
          {evaluations.length}/{moves.length}
        </span>
      </div>
      <div ref={listRef} className="overflow-y-auto max-h-[290px] min-h-[140px]">
        {rows}
      </div>
    </div>
  );
}
