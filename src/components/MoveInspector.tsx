import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import type { EngineEvaluation, Language, MoveEvaluation } from '@/types';
import { stockfish } from '@/utils/stockfish';
import { narrateMove } from '@/ai/narrator';
import { useLanguage } from '@/contexts/LanguageContext';
import { explainMove, insightText, motifLabel, qualityInfo } from '@/utils/moveExplanations';
import { scoreToText } from '@/utils/chessEngine';
import { ChessPiece } from './ChessPiece';

interface MoveInspectorProps {
  current?: MoveEvaluation;
  fen: string;
  currentPly: number;
  engineReady: boolean;
  analyzing: boolean;
  progress: number;
  error?: string;
  previewActive: boolean;
  onToggleBestPreview: () => void;
  onPreviewPv: (pv: string[], fenBefore: string) => void;
}

function pieceAt(fen: string, square: string): { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' } | null {
  const placement = fen.split(' ')[0];
  const file = 'abcdefgh'.indexOf(square[0]);
  const rank = Number(square[1]);
  if (file < 0 || Number.isNaN(rank)) return null;
  const row = placement.split('/')[8 - rank];
  if (!row) return null;
  let idx = 0;
  for (const ch of row) {
    if (/\d/.test(ch)) { idx += Number(ch); continue; }
    if (idx === file) return { color: ch === ch.toUpperCase() ? 'w' : 'b', type: ch.toLowerCase() as 'p' | 'n' | 'b' | 'r' | 'q' | 'k' };
    idx++;
  }
  return null;
}

function Chip({ children, color, className = '' }: { children: React.ReactNode; color?: string; className?: string }) {
  return (
    <span className={`px-2.5 py-0.5 pill text-[11px] ${className}`} style={{ background: 'var(--surface-2)', color: color ?? 'var(--muted)' }}>
      {children}
    </span>
  );
}

export function MoveInspector({
  current,
  fen,
  currentPly,
  engineReady,
  analyzing,
  progress,
  error,
  previewActive,
  onToggleBestPreview,
  onPreviewPv,
}: MoveInspectorProps) {
  const [multiPvs, setMultiPvs] = useState<EngineEvaluation[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    setMultiPvs(null);
    if (!stockfish.isReady || analyzing || error || !fen) return;
    const timer = window.setTimeout(() => {
      stockfish.analyzeMultiPv(fen, 3, 11).then((pvs) => {
        if (!cancelled) setMultiPvs(pvs.length ? pvs : null);
      }).catch(() => { if (!cancelled) setMultiPvs(null); });
    }, 120);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [fen, analyzing, error]);
  const { language, t } = useLanguage();
  const info = current ? qualityInfo(current.quality, language) : null;
  const motifRaw = current ? motifLabel(current.motifKey, language) : '';
  const motif = motifRaw && motifRaw !== info?.label ? motifRaw : '';
  const text = current?.insight ? insightText(current.insight, language) : null;
  const narration = useMemo(() => {
    if (!current) return null;
    const base = current.insight ? insightText(current.insight, language).consequence : explainMove(current, language);
    const ai = narrateMove(current, language, base);
    return { ...ai, extra: ai.whatHappened && ai.whatHappened !== base ? ai.whatHappened : '' };
  }, [current, language]);
  const hasBetterMove = !!current?.bestMove && current.bestMove !== current.uci;
  const bestPiece = current && hasBetterMove ? pieceAt(current.fenBefore, current.bestMove!.slice(0, 2)) : null;
  const statusText = error
    ? t('engineError')
    : analyzing
      ? `${t('engineAnalyzing')} ${Math.round(progress * 100)}%`
      : engineReady
        ? t('engineReady')
        : t('engineLoading');

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b" style={{ borderColor: 'var(--border)' }}>
        <span className="font-bold text-[13px] tracking-tight">{t('analysis')}</span>
        <span className="text-[11px] flex items-center gap-1.5" style={{ color: error ? 'var(--q-mistake)' : 'var(--muted)' }}>
          <span
            className="inline-block w-1.5 h-1.5 rounded-full"
            style={{ background: error ? 'var(--q-mistake)' : engineReady && !analyzing ? 'var(--q-best)' : 'var(--q-inaccuracy)' }}
          />
          {statusText}
        </span>
      </div>

      <div className="p-4">
        {current && info ? (
          <div className="fade-in space-y-3" key={current.ply}>
            {/* Move heading */}
            <div className="flex items-center gap-2 flex-wrap">
              {info.badge && <span className={`qbadge lg ${info.tone}`} title={info.label}>{info.symbol}</span>}
              <span className="text-[20px] font-bold leading-none">{current.san}</span>
              <span className="mono text-[14px] font-bold" style={{ color: 'var(--muted)' }}>
                {scoreToText(current.scoreAfter, language)}
              </span>
              {motif && (
                <span
                  className="pill text-[11px] font-semibold px-2.5 py-0.5"
                  style={{
                    background: info.badge ? `color-mix(in srgb, var(--q-${current.quality}) 16%, transparent)` : 'var(--surface-2)',
                    color: info.badge ? `var(--q-${current.quality})` : 'var(--muted)',
                  }}
                >
                  {motif}
                </span>
              )}
              {text?.tags.map((tag) => <Chip key={tag} color="var(--text)">{tag}</Chip>)}
              {narration?.tags.map((tag) => <Chip key={`ai-${tag}`} color="var(--accent)">{tag}</Chip>)}
              <span className="ml-auto text-[12px] font-semibold" style={{ color: info.badge ? `var(--q-${current.quality})` : 'var(--muted)' }}>
                {info.label}
              </span>
            </div>

            {/* Metrics */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip color={current.loss > 55 ? `var(--q-${current.quality})` : undefined}>
                {t('loss')}: <b className="mono">{(current.loss / 100).toFixed(1)}</b>
              </Chip>
              {current.insight && (
                <Chip>
                  {t('winProbability')}:{' '}
                  <b className="mono" style={{ color: 'var(--text)' }}>
                    {current.insight.winBefore}% → {current.insight.winAfter}%
                  </b>
                </Chip>
              )}
              {current.insight && current.insight.materialLost >= 1 && (
                <Chip color="var(--q-mistake)">
                  {t('materialLoss')}: <b className="mono">−{current.insight.materialLost}</b>
                </Chip>
              )}
              {current.depth > 0 && <Chip className="mono">{t('engineStatus')} d{current.depth}</Chip>}
              <Chip className="mono">{current.source === 'stockfish' ? 'WASM' : 'H'}</Chip>
            </div>

            {/* What happened */}
            <div
              className="rounded-[10px] px-3 py-2.5 text-[12px] leading-relaxed border-l-[3px]"
              style={{
                background: 'var(--surface-2)',
                borderColor: info.badge ? `var(--q-${current.quality})` : 'var(--border-strong)',
                color: 'var(--text)',
              }}
            >
              <div className="text-[10px] font-bold mb-1" style={{ color: 'var(--muted)' }}>{t('whatHappened')}</div>
              {text?.consequence ?? explainMove(current, language)}
              {narration?.extra && (
                <div className="mt-1.5" style={{ color: 'var(--text)' }}>
                  <span className="font-bold" style={{ color: 'var(--accent)' }}>AI: </span>{narration.extra}
                </div>
              )}
              {narration?.plan && (
                <div className="mt-1.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                  <b>{t('aiPlan')}:</b> {narration.plan}
                </div>
              )}
              {current.comment && (
                <div className="mt-2 pt-2 border-t italic" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                  {current.comment}
                </div>
              )}
            </div>

            {/* Best move guidance */}
            {hasBetterMove && (
              <div
                className="rounded-[10px] px-3 py-2.5 flex flex-wrap items-center gap-2.5"
                style={{ background: 'var(--accent-soft)', border: '1px solid rgba(129, 182, 76, 0.28)' }}
              >
                {bestPiece && (
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: '#ebecd0' }}>
                    <ChessPiece type={bestPiece.type} color={bestPiece.color} size="26px" />
                  </span>
                )}
                <div className="min-w-0 flex-1 text-[12px]">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px]" style={{ color: 'var(--muted)' }}>{t('bestMove')}:</span>
                    <b className="mono text-[14px]" style={{ color: 'var(--accent)' }}>{current.bestSan ?? current.bestMove}</b>
                    <span className="mono text-[10px]" style={{ color: 'var(--muted)' }}>
                      {current.bestMove!.slice(0, 2)} → {current.bestMove!.slice(2, 4)}
                    </span>
                  </div>
                  <div className="mt-0.5" style={{ color: 'var(--text)' }}>
                    {text?.bestPurpose ?? bestMoveReasonFallback(current, language)}
                  </div>
                </div>
                <button type="button" className={`btn sm ${previewActive ? 'active' : 'primary'}`} onClick={onToggleBestPreview}>
                  {previewActive ? t('backToGame') : t('showBest')}
                </button>
              </div>
            )}

            {/* Opponent threat */}
            {text?.threat && (
              <div className="text-[11px] flex items-start gap-2" style={{ color: 'var(--muted)' }}>
                <span className="pill px-2 py-0.5 font-semibold shrink-0" style={{ background: 'var(--surface-2)', color: 'var(--q-mistake)' }}>
                  {t('opponentThreat')}
                </span>
                <span className="leading-relaxed">{text.threat}</span>
              </div>
            )}

            {/* Engine line */}
            {current.pvSan && (
              <div className="flex items-start gap-2 text-[11px]" style={{ color: 'var(--muted)' }}>
                <span className="mono shrink-0 font-semibold" style={{ color: 'var(--accent)' }}>PV</span>
                <span className="mono leading-relaxed break-words">{current.pvSan}</span>
              </div>
            )}

            {/* MultiPV: alternative best lines for the current position */}
            {multiPvs && multiPvs.length > 0 && (
              <div className="pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[10px] font-bold" style={{ color: 'var(--muted)' }}>{t('multiPv')}</span>
                  <span className="text-[10px]" style={{ color: 'var(--muted)' }}>{t('multiPvHint')}</span>
                </div>
                <div className="space-y-1" data-testid="multipv-list">
                  {multiPvs.map((pvEval, idx) => {
                    const first = pvEval.pv[0] ?? '';
                    let san = first;
                    try {
                      san = new Chess(fen).move({
                        from: first.slice(0, 2) as never,
                        to: first.slice(2, 4) as never,
                        promotion: first.slice(4) || undefined,
                      }).san;
                    } catch { /* keep UCI fallback */ }
                    return (
                      <button
                        key={`${idx}-${first}`}
                        type="button"
                        onClick={() => onPreviewPv(pvEval.pv, fen)}
                        className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[11px] text-left"
                        style={{ background: 'var(--surface-2)' }}
                      >
                        <span className="mono text-[10px] shrink-0" style={{ color: 'var(--muted)' }}>#{idx + 1}</span>
                        <b className="mono shrink-0">{san}</b>
                        <span className="mono text-[10px] shrink-0" style={{ color: 'var(--accent)' }}>
                          {scoreToText(pvEval, language)}
                        </span>
                        <span className="mono text-[10px] truncate ml-auto" style={{ color: 'var(--muted)' }}>
                          {pvEval.pv.slice(0, 5).join(' ')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-[12px]" style={{ color: 'var(--muted)' }}>
            {currentPly === 0
              ? t('startPositionHint')
              : `${t('engineLoading')}…`}
          </div>
        )}
      </div>
    </div>
  );
}

function bestMoveReasonFallback(evaluation: MoveEvaluation, language: Language): string {
  const p = evaluation.bestReasonParams ?? {};
  const square = String(p.square ?? '');
  const key = String(p.piece ?? '');
  if (language === 'ru') {
    const RU_ACC: Record<string, string> = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
    return `Лучший ход: ${RU_ACC[key] ?? 'фигуру'} на ${square}`;
  }
  if (language === 'en') {
    return `Best move: ${key || 'piece'} to ${square}`;
  }
  const ACC: Record<string, Record<string, string>> = {
    uk: { p: 'пішку', n: 'коня', b: 'слона', r: 'туру', q: 'ферзя', k: 'короля' },
    de: { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' },
    es: { p: 'al peón', n: 'al caballo', b: 'al alfil', r: 'a la torre', q: 'a la dama', k: 'al rey' },
    fr: { p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi' },
  };
  const FALLBACK: Record<string, { piece: string; render: (piece: string) => string }> = {
    uk: { piece: 'фігуру', render: (piece) => `Найкращий хід: ${piece} на ${square}` },
    de: { piece: 'die Figur', render: (piece) => `Bester Zug: ${piece} nach ${square}` },
    es: { piece: 'la pieza', render: (piece) => `Mejor jugada: ${piece} a ${square}` },
    fr: { piece: 'la pièce', render: (piece) => `Meilleur coup : ${piece} en ${square}` },
  };
  const fb = FALLBACK[language];
  return fb.render(ACC[language][key] ?? fb.piece);
}
