import { useMemo } from 'react';
import type { MoveEvaluation } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { buildGameReview, momentKindLabel, phaseLabel } from '@/ai/review';
import { analyzeCurrentGame } from '@/ai/learning';

interface ReviewSummaryProps {
  evaluations: MoveEvaluation[];
  totalMoves: number;
  whiteName: string;
  blackName: string;
  onSelectPly: (ply: number) => void;
}

export function ReviewSummary({ evaluations, totalMoves, whiteName, blackName, onSelectPly }: ReviewSummaryProps) {
  const { language, t } = useLanguage();
  const review = useMemo(
    () => buildGameReview(evaluations, language, totalMoves),
    [evaluations, language, totalMoves],
  );
  const learned = useMemo(() => analyzeCurrentGame(evaluations), [evaluations]);

  if (evaluations.length === 0) return null;

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
        <span className="font-bold text-[14px] tracking-tight">{t('reviewSummary')}</span>
        <span className="mono text-[10px] font-semibold pill px-2 py-0.5" style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>
          AI · {evaluations.length}
        </span>
      </div>

      <div className="p-4 space-y-3">
        {/* Accuracy comparison */}
        <div className="grid grid-cols-2 gap-3">
          {[
            { name: whiteName, acc: review.whiteAccuracy, color: 'var(--q-great)' },
            { name: blackName, acc: review.blackAccuracy, color: 'var(--q-mistake)' },
          ].map((side, i) => (
            <div key={i} className="rounded-[10px] p-2.5" style={{ background: 'var(--surface-2)' }}>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-semibold">{side.name}</span>
                <b className="mono text-[14px]" style={{ color: side.color }}>{side.acc.toFixed(1)}%</b>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-3)' }}>
                <div className="h-full rounded-full" style={{ width: `${side.acc}%`, background: side.color }} />
              </div>
            </div>
          ))}
        </div>

        <div className="text-[12px] leading-relaxed" style={{ color: 'var(--muted)' }}>
          {review.verdict}
        </div>

        {/* Phase breakdown */}
        {review.phases.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {review.phases.map((p) => (
              <span
                key={p.phase}
                className="pill px-2 py-1 text-[11px]"
                style={{ background: 'var(--surface-2)', color: 'var(--text)' }}
              >
                <b>{phaseLabel(p.phase, language)}</b>{' '}
                <span className="mono" style={{ color: 'var(--muted)' }}>
                  {p.whiteAccuracy.toFixed(0)}% / {p.blackAccuracy.toFixed(0)}%
                </span>
              </span>
            ))}
          </div>
        )}

        {/* Catalog-learned phase pattern */}
        {learned.moves > 0 && (learned.worstPhase.w || learned.worstPhase.b) && (
          <div className="text-[11px]" style={{ color: 'var(--muted)' }} data-testid="review-learned">
            <b style={{ color: 'var(--text)' }}>{t('reviewWeakPhase')}:</b>{' '}
            {t('white')} — {learned.worstPhase.w ? phaseLabel(learned.worstPhase.w, language) : '—'}
            {' · '}
            {t('black')} — {learned.worstPhase.b ? phaseLabel(learned.worstPhase.b, language) : '—'}
          </div>
        )}

        {/* Key moments */}
        {review.moments.length > 0 && (
          <div className="space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
              {t('keyMoments')}
            </div>
            {review.moments.map((m) => (
              <button
                key={`${m.ply}-${m.kind}`}
                type="button"
                onClick={() => onSelectPly(m.ply)}
                className="w-full text-left rounded-[8px] px-2.5 py-1.5 flex items-center gap-2 text-[11px] transition-colors hover:brightness-110"
                style={{ background: 'var(--surface-2)', color: 'var(--text)' }}
              >
                <span
                  className="pill px-1.5 py-0.5 font-semibold shrink-0"
                  style={{
                    background: m.kind === 'best' ? 'var(--accent-soft)' : 'rgba(240, 72, 62, 0.14)',
                    color: m.kind === 'best' ? 'var(--accent)' : 'var(--q-blunder)',
                  }}
                >
                  {momentKindLabel(m.kind, language)}
                </span>
                <b className="mono shrink-0" style={{ color: 'var(--text)' }}>{m.san}</b>
                <span className="truncate" style={{ color: 'var(--muted)' }}>{m.detail}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
