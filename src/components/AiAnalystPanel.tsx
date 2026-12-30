import { useEffect, useMemo, useRef, useState } from 'react';
import type { MoveEvaluation } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { runDeepAnalysis, type DeepReport } from '@/ai/deepAnalysis';
import { assessPosition, factorScoreLabel } from '@/ai/evaluation';
import { extractFeatures } from '@/ai/features';
import { analyzeTactics } from '@/ai/tactics';
import { buildPlan } from '@/ai/planner';

const SIDE_LETTER: Record<string, { w: string; b: string }> = {
  ru: { w: 'Б', b: 'Ч' },
  en: { w: 'W', b: 'B' },
  uk: { w: 'Б', b: 'Ч' },
  de: { w: 'W', b: 'S' },
  es: { w: 'B', b: 'N' },
  fr: { w: 'B', b: 'N' },
};
import { scoreToText } from '@/utils/chessEngine';
import {
  analyzeCurrentGame, calibrateScoreCp, describePlayerStyle, getBookVerdict,
  getOpeningBook, getPlayerProfile, getTrainedKnowledge, type PlayerProfile,
} from '@/ai/learning';
import { phaseLabel } from '@/ai/review';

interface AiAnalystPanelProps {
  fen: string;
  currentEval?: MoveEvaluation;
  evaluations?: MoveEvaluation[];
  whitePlayer?: string;
  blackPlayer?: string;
  analyzing: boolean;
  engineReady?: boolean;
  onPreviewPv: (pv: string[], fenBefore: string) => void;
  onClose: () => void;
}

type Tab = 'deep' | 'tactics' | 'position' | 'learn';

export function AiAnalystPanel({ fen, currentEval, evaluations, whitePlayer, blackPlayer, analyzing, engineReady = true, onPreviewPv, onClose }: AiAnalystPanelProps) {
  const { language, t } = useLanguage();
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
    const features = extractFeatures(fen, currentEval ? currentEval.ply + 1 : 0);
    return {
      w: buildPlan(features, 'w', language).goals,
      b: buildPlan(features, 'b', language).goals,
    };
  }, [fen, currentEval, language]);
  const knowledge = useMemo(() => getTrainedKnowledge(), []);
  const book = useMemo(() => getOpeningBook(baseFen), [baseFen]);
  const bookVerdict = useMemo(
    () => (currentEval ? getBookVerdict(currentEval.fenBefore, currentEval.san) : undefined),
    [currentEval],
  );
  const calibration = useMemo(() => calibrateScoreCp(factors.scoreCp), [factors.scoreCp]);
  const whiteProfile = useMemo(() => (whitePlayer ? getPlayerProfile(whitePlayer) : undefined), [whitePlayer]);
  const blackProfile = useMemo(() => (blackPlayer ? getPlayerProfile(blackPlayer) : undefined), [blackPlayer]);
  const learnedPatterns = useMemo(() => analyzeCurrentGame(evaluations ?? []), [evaluations]);

  const profileCard = (sideLabel: string, rawName: string | undefined, profile: PlayerProfile | undefined) => (
    <div className="rounded-[8px] px-2.5 py-2" style={{ background: 'var(--surface-2)' }}>
      <div className="font-bold text-[11px] truncate">{sideLabel}: {profile?.name ?? rawName ?? '—'}</div>
      {profile ? (
        <>
          <div className="text-[11px] mt-1">
            {profile.games} {t('aiGamesWord')} · {t('white')} {(profile.whiteScore * 100).toFixed(0)}% · {t('black')} {(profile.blackScore * 100).toFixed(0)}%
          </div>
          <div className="text-[11px] mt-0.5">{t('aiStyle')}: {describePlayerStyle(profile, language).join(', ')}</div>
          <div className="mono text-[10px] mt-1" style={{ color: 'var(--muted)' }}>
            × {Math.round(profile.captureRate * 100)}% · + {Math.round(profile.checkRate * 100)}% · O-O {Math.round(profile.castleRate * 100)}% · = {Math.round(profile.endgameRate * 100)}%
          </div>
          {profile.topOpenings.length > 0 && (
            <div className="text-[10px] mt-1 truncate" style={{ color: 'var(--muted)' }}>{profile.topOpenings.map(([name]) => name).join(' · ')}</div>
          )}
        </>
      ) : (
        <div className="text-[11px] mt-1" style={{ color: 'var(--muted)' }}>{t('aiNoProfile')}</div>
      )}
    </div>
  );

  const runDeep = async () => {
    const myRun = ++runRef.current;
    setBusy(true);
    try {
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
    }
    } catch {
      if (runRef.current === myRun) setReport(null);
    } finally {
      if (runRef.current === myRun) setBusy(false);
    }
  };

  const sevColor = (severity: 'winning' | 'equal' | 'losing' | 'info') =>
    severity === 'winning' ? 'var(--q-best)' : severity === 'losing' ? 'var(--q-mistake)' : 'var(--muted)';

  return (
    <div className="card overflow-hidden" data-testid="ai-analyst-panel">
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b" style={{ borderColor: 'var(--border)' }}>
        <span className="font-bold text-[13px] tracking-tight" style={{ color: 'var(--accent)' }}>{t('aiAnalyst')}</span>
        <button type="button" className="btn icon !w-6 !h-6" onClick={onClose} title={t('close')}>×</button>
      </div>

      <div className="flex gap-1 px-3 pt-2 border-b" style={{ borderColor: 'var(--border)' }}>
        {([
          ['deep', t('aiDeepTab')], ['tactics', t('aiTacticsTab')], ['position', t('aiPositionTab')], ['learn', t('aiLearnTab')],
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
              <button type="button" className="btn primary sm" disabled={busy || analyzing || !engineReady} onClick={runDeep}>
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
                  {report.explanations[language]}
                </div>
                {report.comparison && (
                  <div className="rounded-[10px] px-3 py-2 border-l-[3px] leading-relaxed"
                    style={{ background: 'var(--surface-2)', borderColor: 'var(--q-mistake)' }}>
                    <div className="text-[10px] font-bold mb-1" style={{ color: 'var(--q-mistake)' }}>{t('aiComparison')}</div>
                    {report.comparison.detail[language]}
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
                      {f.label[language]}
                    </span>
                    <span className="mono text-[10px] ml-auto" style={{ color: sevColor(f.severity) }}>
                      {f.cp >= 0 ? '+' : '−'}{(Math.abs(f.cp) / 100).toFixed(1)}
                    </span>
                  </div>
                  <div className="text-[11px] leading-relaxed mt-0.5" style={{ color: 'var(--muted)' }}>
                    {f.detail[language]}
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
              <div>{factors.summaries[language]}</div>
            </div>
            <div className="space-y-1.5" data-testid="ai-position-factors">
              {factors.factors.map((f) => (
                <div key={`${f.side}-${f.key}`} className="flex items-center gap-2 text-[11px]">
                  <span className="w-24 shrink-0 truncate" title={f.detail[language]}
                    style={{ color: f.cp >= 0 ? 'var(--q-best)' : 'var(--q-mistake)' }}>
                    {f.label[language]} · {f.cp >= 0 ? SIDE_LETTER[language].w : SIDE_LETTER[language].b}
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
                  <div className="font-bold text-[11px] mb-1">{c === 'w' ? t('white') : t('black')}</div>
                  <ul className="list-disc pl-3.5 space-y-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                    {plans[c].map((g) => <li key={g}>{g}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'learn' && (
          <div className="space-y-3" data-testid="ai-learned-panel">
            <div style={{ color: 'var(--muted)' }}>
              {t('aiLearnHint')}{' '}
              <span className="mono">{knowledge.sourceGames} {t('aiGamesWord')} · {knowledge.movesAnalyzed.toLocaleString()} plys</span>
            </div>

            <section>
              <div className="flex items-baseline gap-2">
                <span className="font-bold text-[11px]">{t('aiBookTitle')}</span>
                {book.total > 0 && <span className="mono text-[10px]" style={{ color: 'var(--muted)' }}>n={book.total}</span>}
              </div>
              {book.entries.length === 0 ? (
                <div className="mt-1" style={{ color: 'var(--muted)' }}>{t('aiBookEmpty')}</div>
              ) : (
                <div className="space-y-1 mt-1.5">
                  {book.entries.map((entry) => {
                    const played = currentEval?.fenBefore === baseFen && currentEval.san === entry.san;
                    return (
                      <div key={entry.san} className="flex items-center gap-2 rounded-[6px] px-2 py-1"
                        style={{ background: played ? 'var(--accent-soft)' : 'var(--surface-2)' }}>
                        <b className="mono w-14">{entry.san}</b>
                        <span className="mono text-[11px]" style={{ color: 'var(--accent)' }}>{(entry.share * 100).toFixed(1)}%</span>
                        <span className="mono text-[10px]" style={{ color: 'var(--muted)' }}>{entry.count}</span>
                        <span className="mono text-[10px] ml-auto" title={t('aiCatalogScore')}>{(entry.scoreRate * 100).toFixed(0)}%</span>
                        {played && <span className="pill px-1.5 py-0.5 text-[9px]" style={{ background: 'var(--accent)', color: '#fff' }}>{t('aiBookPlayed')}</span>}
                      </div>
                    );
                  })}
                </div>
              )}
              {bookVerdict?.status === 'rare' && currentEval && (
                <div className="mt-1 text-[11px]" style={{ color: 'var(--q-mistake)' }}>
                  <span className="mono font-bold">{currentEval.san}</span> — {t('rareMoveNote')}
                </div>
              )}
            </section>

            {calibration && (
              <section className="rounded-[10px] px-3 py-2" style={{ background: 'var(--surface-2)' }}>
                <div className="font-bold text-[11px] mb-1">{t('aiCalibTitle')}</div>
                <div className="text-[11px]">
                  {t('aiExpectedScore')}: <b>{(calibration.expectedScore * 100).toFixed(1)}%</b>
                  {' · '}{t('aiCalibSample')}: <span className="mono">{calibration.games.toLocaleString()}</span>
                  {' · '}{factorScoreLabel(factors.scoreCp)} → <span className="mono">{factorScoreLabel(calibration.adjustedCp)}</span>
                </div>
              </section>
            )}

            <section>
              <div className="font-bold text-[11px] mb-1.5">{t('aiPlayersTitle')}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {profileCard(t('white'), whitePlayer, whiteProfile)}
                {profileCard(t('black'), blackPlayer, blackProfile)}
              </div>
            </section>

            <section>
              <div className="font-bold text-[11px] mb-1.5">{t('aiPatternsTitle')}</div>
              {learnedPatterns.moves === 0 ? (
                <div style={{ color: 'var(--muted)' }}>{t('aiNoPatterns')}</div>
              ) : (
                <div className="space-y-1 text-[11px]">
                  {(['opening', 'middlegame', 'endgame'] as const).map((phase) => (
                    <div key={phase} className="flex items-center gap-2">
                      <span className="w-28 shrink-0" style={{
                        color: learnedPatterns.worstPhase.w === phase || learnedPatterns.worstPhase.b === phase ? 'var(--accent)' : undefined,
                      }}>{phaseLabel(phase, language)}</span>
                      <span className="mono">{t('whiteShort')} −{(learnedPatterns.phaseLossCp[phase].white / 100).toFixed(1)}</span>
                      <span className="mono" style={{ color: 'var(--muted)' }}>{t('blackShort')} −{(learnedPatterns.phaseLossCp[phase].black / 100).toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
