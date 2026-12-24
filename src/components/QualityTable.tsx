import { useMemo } from 'react';
import type { MoveEvaluation, MoveQuality } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { accuracyFromEvaluations, qualityCounts } from '@/utils/chess';
import { qualityInfo } from '@/utils/moveExplanations';

interface QualityTableProps {
  evaluations: MoveEvaluation[];
}

const ROWS: MoveQuality[] = ['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'blunder'];
const BAR_ORDER: MoveQuality[] = ['brilliant', 'great', 'best', 'book', 'good', 'forced', 'inaccuracy', 'mistake', 'blunder'];

export function QualityTable({ evaluations }: QualityTableProps) {
  const { language, t } = useLanguage();
  const whiteAcc = useMemo(() => accuracyFromEvaluations(evaluations, 'w'), [evaluations]);
  const blackAcc = useMemo(() => accuracyFromEvaluations(evaluations, 'b'), [evaluations]);
  const whiteCounts = useMemo(() => qualityCounts(evaluations, 'w'), [evaluations]);
  const blackCounts = useMemo(() => qualityCounts(evaluations, 'b'), [evaluations]);
  const ready = evaluations.length > 0;

  const countColor = (quality: MoveQuality, count: number) => {
    if (count === 0) return 'var(--muted)';
    if (quality === 'brilliant' || quality === 'great' || quality === 'best') return `var(--q-${quality})`;
    return `var(--q-${quality})`;
  };

  return (
    <div className="card overflow-hidden">
      <div className="px-4 py-2.5 border-b font-bold text-[14px]" style={{ borderColor: 'var(--border)' }}>
        {t('qualityBreakdown')}
      </div>
      <div className="px-4 py-2">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
          <span className="mono text-[19px] font-bold text-right">{ready ? `${whiteAcc.toFixed(1)}%` : '—'}</span>
          <span className="text-[11px] font-semibold px-3" style={{ color: 'var(--muted)' }}>{t('accuracy')}</span>
          <span className="mono text-[19px] font-bold">{ready ? `${blackAcc.toFixed(1)}%` : '—'}</span>
        </div>
        <div className="py-2 mb-1 border-b space-y-1.5" style={{ borderColor: 'var(--border)' }}>
          {([['w', whiteCounts, t('whiteShort')], ['b', blackCounts, t('blackShort')]] as const).map(([color, counts, label]) => {
            const total = BAR_ORDER.reduce((s, q) => s + (counts[q] ?? 0), 0);
            return (
              <div key={color} className="flex items-center gap-2">
                <span className="text-[10px] font-semibold w-10 shrink-0" style={{ color: 'var(--muted)' }}>{label}</span>
                <div className="flex-1 h-2 rounded-full overflow-hidden flex" style={{ background: 'var(--surface-3)' }}>
                  {total > 0 && BAR_ORDER.map((q) => {
                    const n = counts[q] ?? 0;
                    if (!n) return null;
                    return <span key={q} title={`${qualityInfo(q, language).label}: ${n}`} style={{ width: `${(n / total) * 100}%`, background: `var(--q-${q})` }} />;
                  })}
                </div>
              </div>
            );
          })}
        </div>
        {ROWS.map((quality) => {
          const w = whiteCounts[quality] ?? 0;
          const b = blackCounts[quality] ?? 0;
          const info = qualityInfo(quality, language);
          return (
            <div key={quality} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1.5">
              <span className="mono text-[14px] font-bold text-right" style={{ color: countColor(quality, w) }}>{w}</span>
              <span className="flex items-center gap-2 min-w-[9.5rem] px-2 text-[12px]">
                <span className={`qbadge ${info.tone}`} title={info.label}>{info.symbol}</span>
                <span style={{ color: 'var(--text)' }}>{info.label}</span>
              </span>
              <span className="mono text-[14px] font-bold" style={{ color: countColor(quality, b) }}>{b}</span>
            </div>
          );
        })}
        {!ready && (
          <div className="text-[11px] pt-1" style={{ color: 'var(--muted)' }}>{t('engineLoading')}…</div>
        )}
      </div>
    </div>
  );
}
