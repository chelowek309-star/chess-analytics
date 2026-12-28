import { useEffect, useMemo, useRef, useState } from 'react';
import type { MoveEvaluation } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { runDeepAnalysis, type DeepReport } from '@/ai/deepAnalysis';
import { assessPosition, factorScoreLabel } from '@/ai/evaluation';
import { extractFeatures } from '@/ai/features';
import { analyzeTactics } from '@/ai/tactics';
import { buildPlan } from '@/ai/planner';
import { scoreToText } from '@/utils/chessEngine';

interface AiAnalystPanelProps {
  fen: string;
  currentEval?: MoveEvaluation;
  analyzing: boolean;
  onPreviewPv: (pv: string[], fenBefore: string) => void;
  onClose: () => void;
}

type Tab = 'deep' | 'tactics' | 'position';

export function AiAnalystPanel({ fen, currentEval, analyzing, onPreviewPv, onClose }: AiAnalystPanelProps) {
  const { language, t } = useLanguage();
  const ru = language === 'ru';
  const [tab, setTab] = useState<Tab>('deep');
  const [report, setReport] = useState<DeepReport | null>(null);
  const [busy, setBusy] = useState(false);
  const runRef = useRef(0);

  // Deep analysis targets the position before the played move when available.
  const baseFen = currentEval?.fenBefore ?? fen;
  useEffect(() => {
    runRef.current++;
    setReport(null);
    setBusy(false);
  }, [baseFen]);

  const tactics = useMemo(() => analyzeTactics(fen, currentEval ? {
    fenBefore: currentEval.fenBefore,
    fenAfter: currentEval.fenAfter,
    uci: currentEval.uci,
    bestUci: currentEval.bestMove,
    loss: currentEval.loss,
  } : undefined), [fen, currentEval]);
  const factors = useMemo(() => assessPosition(fen), [fen, currentEval]);
  const plans = useMemo(() => {
    const features = extractFeatures(fen);
    return {
      w: buildPlan(features, 'w', language).goals,
      b: buildPlan(features, 'b', language).goals,
    };
  }, [fen, currentEval, language]);

  const runDeep = async () => {
    const myRun = ++runRef.current;
    setBusy(true);
    const played = currentEval && currentEval.fenBefore === baseFen ? {
      fenBefore: currentEval.fenBefore,
      fenAfter: currentEval.fenAfter,
      uci: currentEval.uci,
      san: currentEval.san,
      bestUci: currentEval.bestMove,
      loss: currentEval.loss,
    } : undefined;
    const result = await runDeepAnalysis({
      fen: baseFen,
      depth: 13,
      count: 3,
      played,
      isCancelled: () => runRef.current !== myRun,
    });
    if (runRef.current === myRun) {
      setReport(result);
      setBusy(false);
    }
  };

  const sevColor = (severity: 'winning' | 'equal' | 'losing' | 'info') =>
    severity === 'winning' ? 'var(--q-best)' : severity === 'losing' ? 'var(--q-mistake)' : 'var(--muted)';

  return (
    <div className="card overflow-hidden" data-testid="ai-analyst-panel">
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b" style={{ borderColor: 'var(--border)' }}>
        <span className="font-bold text-[13px] tracking-tight" style={{ color: 'var(--accent)' }}>{t('aiAnalyst')}</span>
        <button type="button" className="btn icon !w-6 !h-6" onClick={onClose} title={ru ? 'Закрыть' : 'Close'}>×</button>
      </div>

      <div className="flex gap-1 px-3 pt-2 border-b" style={{ borderColor: 'var(--border)' }}>
        {([
          ['deep', t('aiDeepTab')], ['tactics', t('aiTacticsTab')], ['position', t('aiPositionTab')],
        ] as [Tab, string][]).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className="px-2.5 py-1.5 text-[11px] font-semibold border-b-2"
            style={{
              borderColor: tab === id ? 'var(--accent)' : 'transparent',
              color: tab === id ? 'var(--accent)' : 'var(--muted)',
            }}
          >{label}</button>
        ))}
      </div>

      <div className="p-3 space-y-2.5 text-[12px]">
        {tab === 'deep' && (
          <>
            <div className="flex items-center gap-2 flex-wrap">
              <button type="button" className="btn primary sm" disabled={busy || analyzing} onClick={runDeep}>
                {busy ? t('aiRunning') : t('aiRunDeep')}
              </button>
              {busy && <span className="text-[11px]" style={{ color: 'var(--muted)' }}>Stockfish d13 · MultiPV 3…</span>}
            </div>
            {!report && !busy && (
              <div style={{ color: 'var(--muted)' }}>
                <div>{t('aiNoDeepYet')}</div>
                <div className="mt-1 text-[11px]">{t('aiRunHint')}</div>
              </div>
            )}
            {report && (
              <>
                <div className="text-[10px] font-bold" style={{ color: 'var(--muted)' }}>{t('aiBestLines')}</div>
                <div className="space-y-1" data-testid="ai-deep-lines">
                  {report.lines.map((line) => (
                    <button key={`${line.rank}-${line.uci}`} type="button"
                      onClick={() => onPreviewPv(line.pvUci, report.fen)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left"
                      style={{ background: line.rank === 1 ? 'var(--accent-soft)' : 'var(--surface-2)' }}
                    >
                      <span className="mono text-[10px]" style={{ color: 'var(--muted)' }}>#{line.rank}</span>
                      <b className="mono">{line.san}</b>
                      <span className="mono text-[11px]" style={{ color: 'var(--accent)' }}>{scoreToText(line.score, language)}</span>
                      <span className="mono text-[10px] truncate ml-auto" style={{ color: 'var(--muted)' }}>{line.pvSan}</span>
                    </button>
                  ))}
                </div>
                <div className="rounded-[10px] px-3 py-2 leading-relaxed" style={{ background: 'var(--surface-2)' }}>
                  <div className="text-[10px] font-bold mb-1" style={{ color: 'var(--muted)' }}>{t('aiExplanation')}</div>
                  {ru ? report.explanationRu : report.explanationEn}
                </div>
                {report.comparison && (
                  <div className="rounded-[10px] px-3 py-2 border-l-[3px] leading-relaxed"
                    style={{ background: 'var(--surface-2)', borderColor: 'var(--q-mistake)' }}>
                    <div className="text-[10px] font-bold mb-1" style={{ color: 'var(--q-mistake)' }}>{t('aiComparison')}</div>
                    {ru ? report.comparison.detailRu : report.comparison.detailEn}
                  </div>
                )}
                {report.threatSan && (
                  <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
                    <b style={{ color: 'var(--text)' }}>{t('aiThreat')}:</b>{' '}
                    <span className="mono">{report.threatSanLine}</span>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {tab === 'tactics' && (
          <>
            {tactics.mateInOne && (
              <div className="pill px-2 py-1 font-bold" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                {t('aiMateInOne')}: <span className="mono">{tactics.mateInOne}</span>
              </div>
            )}
            {tactics.findings.length === 0 && <div style={{ color: 'var(--muted)' }}>{t('aiTacticsEmpty')}</div>}
            <div className="space-y-1.5" data-testid="ai-tactics-findings">
              {tactics.findings.map((f) => (
                <div key={f.key} className="rounded-[8px] px-2.5 py-1.5" style={{ background: 'var(--surface-2)' }}>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[11px]" style={{ color: sevColor(f.severity) }}>
                      {ru ? f.labelRu : f.labelEn}
                    </span>
                    <span className="mono text-[10px] ml-auto" style={{ color: sevColor(f.severity) }}>
                      {f.cp >= 0 ? '+' : '−'}{(Math.abs(f.cp) / 100).toFixed(1)}
                    </span>
                  </div>
                  <div className="text-[11px] leading-relaxed mt-0.5" style={{ color: 'var(--muted)' }}>
                    {ru ? f.detailRu : f.detailEn}
                  </div>
                </div>
              ))}
            </div>
            {(tactics.winningCaptures.length > 0 || tactics.losingCaptures.length > 0) && (
              <div className="text-[11px] space-y-1 pt-1 border-t" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                {tactics.winningCaptures[0] && (
                  <div><b style={{ color: 'var(--q-best)' }}>{t('aiWinningCaptures')}:</b>{' '}
                    <span className="mono">{tactics.winningCaptures.slice(0, 3).map((c) => `${c.from}${c.to} (${(c.see / 100).toFixed(1)})`).join(', ')}</span>
                  </div>
                )}
                {tactics.losingCaptures[0] && (
                  <div><b style={{ color: 'var(--q-mistake)' }}>{t('aiBadCaptures')}:</b>{' '}
                    <span className="mono">{tactics.losingCaptures.slice(0, 3).map((c) => `${c.from}${c.to} (${(c.see / 100).toFixed(1)})`).join(', ')}</span>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'position' && (
          <>
            <div className="rounded-[10px] px-3 py-2" style={{ background: 'var(--surface-2)' }}>
              <div className="text-[10px] font-bold mb-1" style={{ color: 'var(--muted)' }}>{t('aiFactors')}</div>
              <div>{ru ? factors.summaryRu : factors.summaryEn}</div>
            </div>
            <div className="space-y-1.5" data-testid="ai-position-factors">
              {factors.factors.map((f) => (
                <div key={`${f.side}-${f.key}`} className="flex items-center gap-2 text-[11px]">
                  <span className="w-24 shrink-0 truncate" title={ru ? f.detailRu : f.detailEn}
                    style={{ color: f.cp >= 0 ? 'var(--q-best)' : 'var(--q-mistake)' }}>
                    {ru ? f.labelRu : f.labelEn} · {f.cp >= 0 ? (ru ? 'Б' : 'W') : (ru ? 'Ч' : 'B')}
                  </span>
                  <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-3)' }}>
                    <div className="h-full rounded-full" style={{
                      width: `${Math.min(100, Math.abs(f.cp) / 0.8)}%`,
                      background: f.cp >= 0 ? 'var(--accent)' : 'var(--q-mistake)',
                    }} />
                  </div>
                  <span className="mono w-10 text-right shrink-0" style={{ color: f.cp >= 0 ? 'var(--q-best)' : 'var(--q-mistake)' }}>
                    {factorScoreLabel(f.cp)}
                  </span>
                </div>
              ))}
            </div>
            {factors.focusSquares.length > 0 && (
              <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
                <b style={{ color: 'var(--text)' }}>{t('aiFocusSquares')}:</b>{' '}
                <span className="mono">{factors.focusSquares.join(', ')}</span>
              </div>
            )}
            <div className="text-[10px] font-bold pt-1" style={{ color: 'var(--muted)' }}>{t('aiPlanGoals')}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(['w', 'b'] as const).map((c) => (
                <div key={c} className="rounded-[8px] px-2.5 py-1.5" style={{ background: 'var(--surface-2)' }}>
                  <div className="font-bold text-[11px] mb-1">{c === 'w' ? (ru ? 'Белые' : 'White') : (ru ? 'Чёрные' : 'Black')}</div>
                  <ul className="list-disc pl-3.5 space-y-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                    {plans[c].map((g) => <li key={g}>{g}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
