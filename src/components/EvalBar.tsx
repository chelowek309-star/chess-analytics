import type { EngineScore } from '@/types';
import { evalToWinProbability, scoreToText } from '@/utils/chessEngine';
import { useLanguage } from '@/contexts/LanguageContext';

interface EvalBarProps {
  score: EngineScore;
  orientation?: 'w' | 'b';
  compact?: boolean;
}

export function EvalBar({ score, orientation = 'w', compact = false }: EvalBarProps) {
  const { language } = useLanguage();
  const whitePct = Math.max(4, Math.min(96, evalToWinProbability(score) * 100));
  const height = orientation === 'w' ? whitePct : 100 - whitePct;
  const text = scoreToText(score, language);
  const whiteLeads = score.mate !== undefined ? score.mate > 0 : score.cp >= 0;

  return (
    <div className="flex flex-col items-center gap-1.5 select-none" title="Evaluation">
      <span className="text-[11px] font-bold tabular-nums" style={{ color: whiteLeads ? 'var(--text)' : 'var(--muted)' }}>
        {whiteLeads ? text : ''}
      </span>
      <div
        className="relative rounded-lg overflow-hidden border"
        style={{
          width: compact ? 16 : 22,
          height: compact ? 220 : 320,
          background: 'var(--surface-solid)',
          borderColor: 'var(--border)',
        }}
      >
        <div
          className="eval-bar-fill absolute left-0 right-0"
          style={{
            bottom: orientation === 'w' ? 0 : `${100 - height}%`,
            height: `${height}%`,
            background: 'linear-gradient(180deg, #f8fafc, #cbd5e1)',
          }}
        />
        <div
          className="absolute left-0 right-0 flex items-center justify-center text-[9px] font-bold"
          style={{
            top: '50%',
            transform: 'translateY(-50%)',
            color: '#64748b',
            opacity: 0.55,
          }}
        >
          0
        </div>
      </div>
      <span className="text-[11px] font-bold tabular-nums" style={{ color: !whiteLeads ? 'var(--text)' : 'var(--muted)' }}>
        {!whiteLeads ? text : ''}
      </span>
    </div>
  );
}
