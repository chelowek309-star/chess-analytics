import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { ChessGame, EngineScore, MoveEvaluation } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { ChessBoard } from './ChessBoard';
import { CapturedPieces } from './CapturedPieces';
import { IconFirst, IconFlip, IconLast, IconNext, IconPause, IconPlay, IconPrev, IconRefresh } from './Icons';
import { EvalBar } from './EvalBar';
import { MoveList } from './MoveList';
import { GameReport } from './GameReport';
import { ReviewSummary } from './ReviewSummary';
import { AiAnalystPanel } from './AiAnalystPanel';
import { MoveInspector } from './MoveInspector';
import { QualityTable } from './QualityTable';
import { analyzeGame, accuracyFromEvaluations } from '@/utils/chess';
import { heuristicEvaluate, materialBalance, scoreToWhitePerspective } from '@/utils/chessEngine';
import { gameToPgn } from '@/utils/pgnParser';
import { localizeOpening, localizePlayer, localizeTournament } from '@/i18n/localize';
import { stockfish } from '@/utils/stockfish';

interface GameAnalysisProps {
  game: ChessGame | null;
  onOpenCatalog: () => void;
  onOpenUpload: () => void;
}

function PlayerBar({
  name,
  color,
  fen,
  materialDiff,
  accuracy,
  ready,
  active,
}: {
  name: string;
  color: 'w' | 'b';
  fen: string;
  materialDiff: number;
  accuracy?: number;
  ready: boolean;
  active: boolean;
}) {
  return (
    <div
      className="relative flex items-center gap-2 px-2.5 py-1.5"
      style={{
        background: active ? 'var(--surface-2)' : 'var(--surface)',
        borderRadius: '10px 10px 0 0',
        boxShadow: active ? 'inset 2px 0 0 var(--accent)' : 'none',
      }}
    >
      <span
        className="w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold shrink-0"
        style={{
          background: color === 'w' ? '#ebecd0' : '#2c2c30',
          color: color === 'w' ? '#232523' : '#f0f0ee',
          border: active ? '1.5px solid var(--accent)' : '1px solid var(--border-strong)',
        }}
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
      <span className="font-semibold text-[13px] truncate">{name}</span>
      {active && <span className="turn-dot shrink-0" aria-hidden="true" />}
      <span className="ml-auto flex items-center gap-2 min-w-0">
        <CapturedPieces fen={fen} color={color} materialDiff={materialDiff} />
        {ready && accuracy !== undefined && (
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="w-12 h-1.5 rounded-full overflow-hidden hidden sm:block" style={{ background: 'var(--surface-3)' }}>
              <span
                className="block h-full rounded-full"
                style={{ width: `${accuracy}%`, background: 'var(--accent)', transition: 'width 0.25s ease' }}
              />
            </span>
            <span className="mono text-[11px] font-bold" style={{ color: 'var(--text)' }}>
              {accuracy.toFixed(1)}%
            </span>
          </span>
        )}
      </span>
    </div>
  );
}

export function GameAnalysis({ game, onOpenCatalog, onOpenUpload }: GameAnalysisProps) {
  const { language, t } = useLanguage();
  const { user, saveGame, isSaved } = useAuth();
  const [activeGame, setActiveGame] = useState(game);
  useEffect(() => { setActiveGame(game); }, [game]);
  const [currentPly, setCurrentPly] = useState(0);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [autoplay, setAutoplay] = useState(false);
  const [evaluations, setEvaluations] = useState<MoveEvaluation[]>([]);
  const [progress, setProgress] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | undefined>();
  const [copied, setCopied] = useState(false);
  const [showBestArrow, setShowBestArrow] = useState(true);
  const [arrows, setArrows] = useState<{ from: string; to: string }[]>([]);
  const [highlights, setHighlights] = useState<string[]>([]);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [customPreview, setCustomPreview] = useState<{ fenBefore: string; pv: string[] } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [runTrigger, setRunTrigger] = useState(0);
  const runRef = useRef(0);
  const cancelledRef = useRef(false);
  const prevPlyRef = useRef(currentPly);
  const moveDirection: 1 | -1 = currentPly >= prevPlyRef.current ? 1 : -1;

  useEffect(() => {
    cancelledRef.current = true;
    stockfish.cancel();
    setCurrentPly(game && game.moves.length > 0 ? 1 : 0);
    setPreviewIndex(null);
    setCustomPreview(null);
    setArrows([]);
    setHighlights([]);
    setAutoplay(false);
    setEvaluations([]);
    setProgress(0);
    setEngineError(undefined);
    if (!activeGame) { setAnalyzing(false); return; }
    const myRun = ++runRef.current;
    cancelledRef.current = false;
    const active = () => !cancelledRef.current && runRef.current === myRun;
    let engineActive = false;
    setAnalyzing(true);
    const runHeuristic = () => analyzeGame(activeGame, {
      isCancelled: () => !active() || engineActive,
      onUpdate: (list, p) => {
        if (!active() || engineActive) return;
        setEvaluations(list);
        setProgress(p);
      },
    }).then(() => { if (active() && !engineActive) setAnalyzing(false); });
    // Instant preliminary evaluation while Stockfish WASM initializes.
    void runHeuristic();
    stockfish.init().then(() => {
      if (!active()) return;
      engineActive = true;
      setEngineReady(true);
      setAnalyzing(true);
      return analyzeGame(activeGame, {
        isCancelled: () => !active(),
        onUpdate: (list, p) => {
          if (!active()) return;
          setEvaluations(list);
          setProgress(p);
        },
      }).then(() => {
        if (active()) setAnalyzing(false);
      });
    }).catch((err: Error) => {
      if (!active()) return;
      setEngineError(err.message);
      setAnalyzing(true);
      runHeuristic();
    });
    return () => { cancelledRef.current = true; stockfish.cancel(); };
  }, [activeGame, runTrigger]);

  // Precompute all positions once per game; navigating plies is then O(1).
  const positions = useMemo(() => {
    const chess = new Chess(activeGame?.initialFen);
    const fens = [chess.fen()];
    const hist: { from: string; to: string; san: string }[] = [];
    if (activeGame) {
      for (const san of activeGame.moves) {
        try {
          const move = chess.move(san);
          hist.push({ from: move.from, to: move.to, san: move.san });
          fens.push(chess.fen());
        } catch { break; }
      }
    }
    return { fens, history: hist };
  }, [activeGame]);
  const history = positions.history;
  const ply = Math.min(currentPly, history.length);
  const fen = positions.fens[ply];
  const lastMove = ply > 0 ? { from: history[ply - 1].from, to: history[ply - 1].to } : null;

  const handleUserMove = useCallback((from: string, to: string) => {
    if (!activeGame) return;
    const chess = new Chess(positions.fens[ply]);
    try {
      const move = chess.move({ from, to, promotion: 'q' });
      const nextMoves = [...activeGame.moves.slice(0, ply), move.san];
      setActiveGame({ ...activeGame, moves: nextMoves });
      setCurrentPly(nextMoves.length);
      setAutoplay(false);
      setPreviewIndex(null);
      setCustomPreview(null);
    } catch { /* illegal user move */ }
  }, [activeGame, positions.fens, ply]);

  useEffect(() => { prevPlyRef.current = currentPly; }, [currentPly]);

  const totalMoves = history.length;
  const goToPly = useCallback((ply: number) => {
    setPreviewIndex(null);
    setCustomPreview(null);
    setCurrentPly(Math.max(0, Math.min(totalMoves, ply)));
  }, [totalMoves]);
  const selectPly = useCallback((ply: number) => {
    setAutoplay(false);
    goToPly(ply);
  }, [goToPly]);

  const currentEval = currentPly > 0 ? evaluations[currentPly - 1] : undefined;
  const previewLine = useMemo(() => {
    type Step = { fen: string; san: string; from: string; to: string };
    if (customPreview) {
      const chess = new Chess(customPreview.fenBefore);
      const steps: Step[] = [];
      for (const uci of customPreview.pv.slice(0, 6)) {
        if (uci.length < 4) break;
        try {
          const m = chess.move({
            from: uci.slice(0, 2) as never,
            to: uci.slice(2, 4) as never,
            promotion: uci.slice(4) || undefined,
          });
          steps.push({ fen: chess.fen(), san: m.san, from: m.from, to: m.to });
        } catch { break; }
      }
      return steps;
    }
    if (!currentEval?.bestMove) return [] as Step[];
    const chess = new Chess(currentEval.fenBefore);
    const tokens: string[] = [];
    if (currentEval.bestSan) tokens.push(currentEval.bestSan);
    else {
      try {
        const m = chess.move({
          from: currentEval.bestMove.slice(0, 2) as never,
          to: currentEval.bestMove.slice(2, 4) as never,
          promotion: currentEval.bestMove.slice(4) || undefined,
        });
        return [{ fen: chess.fen(), san: m.san, from: m.from, to: m.to }];
      } catch { return []; }
    }
    const pvTokens = (currentEval.pvSan ?? '').split(' ').filter(Boolean);
    if (pvTokens[0] === tokens[0]) pvTokens.shift();
    tokens.push(...pvTokens.slice(0, 5));
    const steps: { fen: string; san: string; from: string; to: string }[] = [];
    for (const san of tokens) {
      try {
        const m = chess.move(san);
        steps.push({ fen: chess.fen(), san: m.san, from: m.from, to: m.to });
      } catch { break; }
    }
    return steps;
  }, [currentEval, customPreview]);

  useEffect(() => {
    if (!autoplay || !activeGame) return;
    const timer = window.setInterval(() => {
      setCurrentPly((p) => {
        if (p >= totalMoves) { setAutoplay(false); return p; }
        return p + 1;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [autoplay, game, totalMoves]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      // While a modal is open, let the modal own keyboard shortcuts.
      if (document.body.dataset.modalOpen === '1') return;
      if (previewIndex !== null) {
        if (event.key === 'ArrowRight') { event.preventDefault(); setPreviewIndex((i) => i === null ? null : Math.min(previewLine.length - 1, i + 1)); return; }
        if (event.key === 'ArrowLeft') { event.preventDefault(); setPreviewIndex((i) => i === null ? null : Math.max(0, i - 1)); return; }
        if (event.key === 'Escape') { event.preventDefault(); setPreviewIndex(null); return; }
      }
      if (event.key === 'ArrowRight') { event.preventDefault(); setAutoplay(false); goToPly(currentPly + 1); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); setAutoplay(false); goToPly(currentPly - 1); }
      else if (event.key === 'Home') { event.preventDefault(); setAutoplay(false); goToPly(0); }
      else if (event.key === 'End') { event.preventDefault(); setAutoplay(false); goToPly(totalMoves); }
      else if (event.key === ' ') { event.preventDefault(); setAutoplay((v) => !v); }
      else if (event.key.toLowerCase() === 'f') setOrientation((o) => (o === 'w' ? 'b' : 'w'));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPly, goToPly, totalMoves, previewIndex, previewLine.length]);

  const score: EngineScore = useMemo(() => {
    if (currentPly === 0) return { cp: 0 };
    const evaluated = evaluations[currentPly - 1];
    if (evaluated) return evaluated.scoreAfter;
    const uciScore = heuristicEvaluate(fen);
    return scoreToWhitePerspective(uciScore.cp, fen.split(' ')[1] === 'b' ? 'b' : 'w');
  }, [currentPly, evaluations, fen]);

  const previewStep = previewIndex !== null ? previewLine[Math.min(previewIndex, previewLine.length - 1)] : null;
  const bestMoveArrow = useMemo(() => {
    if (!showBestArrow) return null;
    if (previewStep) {
      const next = previewIndex !== null && previewIndex + 1 < previewLine.length ? previewLine[previewIndex + 1] : null;
      return next ? { from: next.from, to: next.to } : null;
    }
    if (!currentEval?.bestMove || currentEval.bestMove === currentEval.uci) return null;
    return {
      from: currentEval.bestMove.slice(0, 2),
      to: currentEval.bestMove.slice(2, 4),
    };
  }, [showBestArrow, currentEval, previewStep, previewIndex, previewLine]);

  const materialDiff = useMemo(() => {
    if (!fen) return 0;
    const bal = materialBalance(new Chess(fen));
    return bal.white - bal.black;
  }, [fen]);

  const whiteAcc = useMemo(() => accuracyFromEvaluations(evaluations, 'w'), [evaluations]);
  const blackAcc = useMemo(() => accuracyFromEvaluations(evaluations, 'b'), [evaluations]);
  const ready = evaluations.length > 0;

  if (!activeGame) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="card p-8 text-center max-w-md">
          <h2 className="text-xl font-bold mb-2">{t('choseGame')}</h2>
          <p className="text-[13px] mb-6" style={{ color: 'var(--muted)' }}>{t('tagline')}</p>
          <div className="flex justify-center gap-2">
            <button type="button" className="btn primary" onClick={onOpenCatalog}>{t('catalog')}</button>
            <button type="button" className="btn ghost" onClick={onOpenUpload}>{t('uploadPgn')}</button>
          </div>
        </div>
      </div>
    );
  }

  const title = language === 'ru' ? activeGame.titleRu : language === 'uk' ? (activeGame.titleRu || activeGame.titleEn) : activeGame.titleEn;
  const whiteName = localizePlayer(activeGame.white, language);
  const blackName = localizePlayer(activeGame.black, language);
  const openingName = localizeOpening(activeGame.opening, language);
  const tournamentName = localizeTournament(activeGame.tournament, language);
  const copyText = async (text: string, onDone: () => void) => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch { /* clipboard API blocked in file:// — try legacy copy */ }
    if (!ok) {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      area.remove();
    }
    if (ok) {
      onDone();
      window.setTimeout(() => setCopied(false), 1800);
    }
  };
  const copyPgn = () => copyText(gameToPgn(activeGame), () => setCopied(true));
  const copyFen = () => copyText(displayFen, () => setCopied(true));
  const saved = isSaved(activeGame.id);
  const topColor: 'w' | 'b' = orientation === 'w' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation === 'w' ? 'w' : 'b';
  const displayFen = previewStep?.fen ?? fen;
  const displayLastMove = previewStep ? { from: previewStep.from, to: previewStep.to } : lastMove;
  const displayScore = previewStep && currentEval ? currentEval.scoreBefore : score;
  const displayMaterialDiff = previewStep
    ? (() => { const bal = materialBalance(new Chess(displayFen)); return bal.white - bal.black; })()
    : materialDiff;
  const turn: 'w' | 'b' = displayFen.split(' ')[1] === 'b' ? 'b' : 'w';

  return (
    <main className="max-w-[1500px] w-full mx-auto px-4 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="mono text-[12px] font-bold px-2.5 py-0.5 pill"
            style={{
              background: activeGame.result === '1/2-1/2' ? 'var(--surface-3)' : 'var(--accent-soft)',
              color: activeGame.result === '1/2-1/2' ? 'var(--muted)' : 'var(--accent)',
            }}
          >
            {activeGame.result}
          </span>
          <span className="font-bold text-[15px] truncate">{whiteName} <span style={{ color: 'var(--muted)' }}>–</span> {blackName}</span>
        </div>
        <span className="text-[12px] truncate" style={{ color: 'var(--muted)' }}>
          {openingName}{activeGame.eco ? ` · ${activeGame.eco}` : ''} · {activeGame.year} · {tournamentName}
        </span>
        {title && (
          <span className="text-[12px] truncate" style={{ color: 'var(--muted)' }}>· {title}</span>
        )}
        {activeGame !== game && (
          <>
            <span className="pill text-[10px] font-bold px-2 py-0.5" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              {t('variation')}
            </span>
            <button type="button" className="btn ghost sm" onClick={() => setActiveGame(game)}>{t('resetVariation')}</button>
          </>
        )}
        <div className="flex items-center gap-1.5 ml-auto">
          {user && !saved && (
            <button type="button" className="btn ghost sm" onClick={() => saveGame(activeGame)}>{t('saveToAccount')}</button>
          )}
          {saved && <span className="btn sm active !cursor-default">{t('savedGames')}</span>}
          <button
            type="button"
            className={`btn ghost sm${aiOpen ? ' active' : ''}`}
            onClick={() => setAiOpen((v) => !v)}
            data-testid="ai-analyst-toggle"
          >{t('aiAnalyst')}</button>
          <button
            type="button"
            className={`btn ghost sm${showBestArrow ? ' active' : ''}`}
            onClick={() => setShowBestArrow((v) => !v)}
            title={t('showBestArrow')}
          >{t('showBestArrow')}</button>
          <button type="button" className="btn ghost sm" onClick={copyFen}>{t('exportFen')}</button>
          <button type="button" className="btn ghost sm" onClick={copyPgn}>{copied ? t('copied') : t('exportPgn')}</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_minmax(340px,1fr)] gap-4 items-start">
        <div className="lg:sticky lg:top-4">
          {previewStep && (
            <div
              className="mb-2 rounded-[10px] px-3 py-2 flex items-center gap-2 text-[12px] fade-in"
              style={{ background: 'var(--accent-soft)', border: '1px solid rgba(129, 182, 76, 0.3)' }}
            >
              <span className="font-bold shrink-0" style={{ color: 'var(--accent)' }}>{t('bestLine')}</span>
              <span className="mono truncate text-[11px]">{previewLine.map((s) => s.san).join(' ')}</span>
              <span className="mono text-[10px] shrink-0" style={{ color: 'var(--muted)' }}>
                {(previewIndex ?? 0) + 1}/{previewLine.length}
              </span>
              <span className="ml-auto flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  className="btn icon !w-7 !h-7"
                  disabled={(previewIndex ?? 0) <= 0}
                  onClick={() => setPreviewIndex((i) => Math.max(0, (i ?? 0) - 1))}
                  title={t('previous')}
                ><IconPrev size={13} /></button>
                <button
                  type="button"
                  className="btn icon !w-7 !h-7"
                  disabled={(previewIndex ?? 0) >= previewLine.length - 1}
                  onClick={() => setPreviewIndex((i) => Math.min(previewLine.length - 1, (i ?? 0) + 1))}
                  title={t('next')}
                ><IconNext size={13} /></button>
                <button type="button" className="btn sm" onClick={() => { setPreviewIndex(null); setCustomPreview(null); }}>{t('backToGame')}</button>
              </span>
            </div>
          )}
          <PlayerBar
            name={topColor === 'w' ? whiteName : blackName}
            color={topColor}
            fen={displayFen}
            materialDiff={topColor === 'w' ? Math.max(0, displayMaterialDiff) : Math.max(0, -displayMaterialDiff)}
            accuracy={topColor === 'w' ? whiteAcc : blackAcc}
            ready={ready}
            active={turn === topColor}
          />
          <div className="board-shell">
            <EvalBar score={displayScore} orientation={orientation} />
            <ChessBoard
              fen={displayFen}
              orientation={orientation}
              lastMove={displayLastMove}
              bestMove={bestMoveArrow}
              moveDirection={moveDirection}
              arrows={arrows}
              highlights={highlights}
              onArrowsChange={setArrows}
              onHighlightsChange={setHighlights}
              onUserMove={handleUserMove}
              allowUserMoves
              className="flex-1 min-w-0"
            />
          </div>
          <div style={{ borderRadius: '0 0 10px 10px', overflow: 'hidden' }}>
            <PlayerBar
              name={bottomColor === 'w' ? whiteName : blackName}
              color={bottomColor}
              fen={displayFen}
              materialDiff={bottomColor === 'w' ? Math.max(0, displayMaterialDiff) : Math.max(0, -displayMaterialDiff)}
              accuracy={bottomColor === 'w' ? whiteAcc : blackAcc}
              ready={ready}
              active={turn === bottomColor}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            <button type="button" className="btn icon" onClick={() => goToPly(0)} title={t('start')}><IconFirst /></button>
            <button type="button" className="btn icon" onClick={() => goToPly(currentPly - 1)} title={t('previous')}><IconPrev /></button>
            <button type="button" className="btn icon" onClick={() => goToPly(currentPly + 1)} title={t('next')}><IconNext /></button>
            <button type="button" className="btn icon" onClick={() => goToPly(totalMoves)} title={t('end')}><IconLast /></button>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setPreviewIndex(null);
                if (currentPly >= totalMoves) setCurrentPly(0);
                setAutoplay((v) => !v);
              }}
            >
              {autoplay ? <IconPause /> : <IconPlay />}
              {autoplay ? t('stop') : t('autoplay')}
            </button>
            <button
              type="button"
              className="btn icon"
              onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              title={t('flipBoard')}
            ><IconFlip /></button>
            <button
              type="button"
              className="btn icon"
              onClick={() => { stockfish.clearCache(); setRunTrigger((r) => r + 1); }}
              title={t('analyzeAgain')}
              disabled={analyzing}
            ><IconRefresh /></button>
            <span className="mono text-[11px] ml-auto" style={{ color: 'var(--muted)' }}>
              {currentPly}/{totalMoves}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3 min-w-0">
          <GameReport
            evaluations={evaluations}
            totalMoves={totalMoves}
            currentPly={currentPly}
            onSelectPly={selectPly}
          />
          <ReviewSummary
            evaluations={evaluations}
            totalMoves={totalMoves}
            whiteName={whiteName}
            blackName={blackName}
            onSelectPly={selectPly}
          />
          <MoveInspector
            current={currentEval}
            fen={fen}
            currentPly={currentPly}
            engineReady={engineReady}
            analyzing={analyzing}
            progress={progress}
            error={engineError}
            previewActive={previewIndex !== null}
            onToggleBestPreview={() => {
              setAutoplay(false);
              setCustomPreview(null);
              setPreviewIndex((i) => (i === null ? 0 : null));
            }}
            onPreviewPv={(pv, fenBefore) => {
              setAutoplay(false);
              setCustomPreview({ pv, fenBefore });
              setPreviewIndex(0);
            }}
          />
          {aiOpen && (
            <AiAnalystPanel
              fen={fen}
              currentEval={currentEval}
              evaluations={evaluations}
              whitePlayer={activeGame.white}
              blackPlayer={activeGame.black}
              analyzing={analyzing}
              engineReady={engineReady}
              onPreviewPv={(pv, fenBefore) => {
                setAutoplay(false);
                setCustomPreview({ pv, fenBefore });
                setPreviewIndex(0);
              }}
              onClose={() => setAiOpen(false)}
            />
          )}
          <MoveList
            moves={history.map((h) => h.san)}
            evaluations={evaluations}
            currentPly={currentPly}
            onSelectPly={selectPly}
          />
          <QualityTable evaluations={evaluations} />
        </div>
      </div>
    </main>
  );
}
