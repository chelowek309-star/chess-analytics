import { useMemo } from 'react';
import type { MoveEvaluation, MoveQuality } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { accuracyFromEvaluations, qualityCounts } from '@/utils/chess';
import { evalToWinProbability } from '@/utils/chessEngine';
import { qualityInfo } from '@/utils/moveExplanations';

interface GameStatsProps {
  evaluations: MoveEvaluation[];
  totalMoves: number;
  engineReady: boolean;
  analyzing: boolean;
  progress: number;
  error?: string;
  onReanalyze: () => void;
}

const QUALITIES: MoveQuality[] = ['brilliant', 'great', 'best', 'good', 'book', 'inaccuracy', 'mistake', 'blunder', 'forced'];

export function GameStats({ evaluations, totalMoves, engineReady, analyzing, progress, error, onReanalyze }: GameStatsProps) {
  const { language, t } = useLanguage();
  const whiteAcc = useMemo(() => accuracyFromEvaluations(evaluations, 'w'), [evaluations]);
  const blackAcc = useMemo(() => accuracyFromEvaluations(evaluations, 'b'), [evaluations]);
  const whiteCounts = useMemo(() => qualityCounts(evaluations, 'w'), [evaluations]);
  const blackCounts = useMemo(() => qualityCounts(evaluations, 'b'), [evaluations]);

  const points = useMemo(() => {
    const list = [{ ply: 0, pct: 50 }];
    evaluations.forEach((e) => {
      list.push({ ply: e.ply + 1, pct: evalToWinProbability(e.scoreAfter) * 100 });
    });
    return list;
  }, [evaluations]);

  const chartW = 320;
  const chartH = 110;
  const polyline = points.map((p) => {
    const x = totalMoves > 0 ? (p.ply / totalMoves) * chartW : 0;
    const y = chartH - (p.pct / 100) * chartH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const area = points.length > 1
    ? `0,${chartH} ${polyline} ${totalMoves > 0 ? ((points[points.length - 1].ply / totalMoves) * chartW).toFixed(1) : 0},${chartH}`
    : '';

  return (
    <div className="space-y-3">
      <div className="panel p-3.5" style={{ background: 'var(--surface)' }}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-sm font-bold">📊 {t('stats')}</span>
          <span className="text-[10px] flex items-center gap-1.5" style={{ color: engineReady ? 'var(--success)' : 'var(--warn)' }}>
            <span className={`w-2 h-2 rounded-full ${analyzing ? 'pulse-soft' : ''}`} style={{ background: engineReady ? 'var(--success)' : 'var(--warn)' }} />
            {error ? t('engineError') : analyzing ? `${t('engineAnalyzing')} ${Math.round(progress * 100)}%` : engineReady ? t('engineReady') : t('engineLoading')}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {([['w', whiteAcc, t('white')], ['b', blackAcc, t('black')]] as const).map(([color, acc, label]) => (
            <div key={color} className="rounded-xl p-2.5 text-center" style={{ background: 'var(--bg-2)' }}>
              <div className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>{label} · {t('accuracy')}</div>
              <div
                className="text-2xl font-extrabold accent-text tabular-nums"
              >
                {evaluations.length > 0 ? `${acc.toFixed(1)}%` : '—'}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 text-[10px] leading-relaxed" style={{ color: 'var(--muted)' }}>
          {t('engineHint')}
        </div>
        {engineReady && !analyzing && (
          <button type="button" className="glass-btn mt-2 w-full !py-1.5 !text-xs" onClick={onReanalyze}>
            ↻ {t('analyzeAgain')}
          </button>
        )}
      </div>

      <div className="panel p-3.5" style={{ background: 'var(--surface)' }}>
        <div className="text-sm font-bold mb-2">📈 {t('evalChart')}</div>
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-[110px] rounded-lg" style={{ background: 'var(--bg-2)' }}>
          <defs>
            <linearGradient id="evalGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-2)" stopOpacity="0.5" />
              <stop offset="100%" stopColor="var(--accent-2)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <line x1="0" y1={chartH / 2} x2={chartW} y2={chartH / 2} stroke="var(--border)" strokeDasharray="4 4" />
          {area && <polygon points={area} fill="url(#evalGrad)" />}
          {polyline && <polyline points={polyline} fill="none" stroke="var(--accent-2)" strokeWidth="2" strokeLinejoin="round" />}
        </svg>
        <div className="flex justify-between text-[10px] mt-1" style={{ color: 'var(--muted)' }}>
          <span>0</span><span>{t('evalFromWhite')}</span><span>{totalMoves}</span>
        </div>
      </div>

      <div className="panel p-3.5" style={{ background: 'var(--surface)' }}>
        <div className="text-sm font-bold mb-2">🎯 {t('qualityBreakdown')}</div>
        <div className="space-y-1.5">
          {QUALITIES.map((quality) => {
            const w = whiteCounts[quality] ?? 0;
            const b = blackCounts[quality] ?? 0;
            if (w + b === 0) return null;
            const info = qualityInfo(quality, language);
            return (
              <div key={quality} className="flex items-center gap-2 text-[11px]">
                <span className="w-5 text-center shrink-0">{info.icon}</span>
                <span className="w-20 truncate" style={{ color: 'var(--muted)' }}>{info.label}</span>
                <span className="font-mono font-bold w-5 text-right">{w}</span>
                <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-2)' }}>
                  <div className="h-full rounded-full" style={{ width: `${(w / (w + b)) * 100}%`, background: 'var(--accent)' }} />
                </div>
                <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-2)' }}>
                  <div className="h-full rounded-full" style={{ width: `${(b / (w + b)) * 100}%`, background: 'var(--accent-2)' }} />
                </div>
                <span className="font-mono font-bold w-5 text-right">{b}</span>
              </div>
            );
          })}
          {evaluations.length === 0 && <div className="text-xs" style={{ color: 'var(--muted)' }}>{t('engineLoading')}…</div>}
        </div>
      </div>
    </div>
  );
}
