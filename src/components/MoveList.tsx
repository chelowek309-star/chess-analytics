import { memo, useEffect, useRef, type RefObject } from 'react';
import type { Language, MoveEvaluation } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { qualityInfo } from '@/utils/moveExplanations';
import { scoreToText } from '@/utils/chessEngine';

interface MoveListProps {
  moves: string[];
  evaluations: MoveEvaluation[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

interface RowProps {
  rowIndex: number;
  whiteSan?: string;
  blackSan?: string;
  whiteEval?: MoveEvaluation;
  blackEval?: MoveEvaluation;
  currentPly: number;
  language: Language;
  onSelectPly: (ply: number) => void;
  activeRef: RefObject<HTMLButtonElement | null>;
}

const MoveRow = memo(function MoveRow({
  rowIndex, whiteSan, blackSan, whiteEval, blackEval, currentPly, language, onSelectPly, activeRef,
}: RowProps) {
  const cells = [
    { ply: rowIndex + 1, san: whiteSan, evaluated: whiteEval },
    { ply: rowIndex + 2, san: blackSan, evaluated: blackEval },
  ];
  return (
    <div className="grid grid-cols-[2.1rem_1fr_1fr] items-stretch text-[13px]" style={{ borderBottom: '1px solid var(--border)' }}>
      <span className="mono text-[11px] flex items-center justify-end pr-2" style={{ color: 'var(--muted)' }}>
        {rowIndex / 2 + 1}.
      </span>
      {cells.map(({ ply, san, evaluated }) => {
        if (san === undefined) return <span key={ply} />;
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
            {info?.badge && <span className={`qbadge ${info.tone}`} title={info.label}>{info.symbol}</span>}
            <span className="mono font-semibold truncate">{san}</span>
            {evaluated && (
              <span className="mono text-[10px] ml-auto shrink-0" style={{ color: 'var(--muted)' }}>
                {scoreToText(evaluated.scoreAfter, language)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});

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

  const rows = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push(
      <MoveRow
        key={i}
        rowIndex={i}
        whiteSan={moves[i]}
        blackSan={moves[i + 1]}
        whiteEval={evaluations[i]}
        blackEval={evaluations[i + 1]}
        currentPly={currentPly}
        language={language}
        onSelectPly={onSelectPly}
        activeRef={activeRef}
      />,
    );
  }

  return (
    <div className="card flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
        <span className="font-bold text-[14px] tracking-tight">{t('moves')}</span>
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
