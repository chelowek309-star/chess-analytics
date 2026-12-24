import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { ChessGame, EngineScore, MoveEvaluation } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { MoveList } from './MoveList';
import { GameStats } from './GameStats';
import { analyzeGame } from '@/utils/chess';
import { heuristicEvaluate, scoreToWhitePerspective } from '@/utils/chessEngine';
import { gameToPgn } from '@/utils/pgnParser';
import { stockfish } from '@/utils/stockfish';

interface GameAnalysisProps {
  game: ChessGame | null;
  onOpenCatalog: () => void;
  onOpenUpload: () => void;
}

export function GameAnalysis({ game, onOpenCatalog, onOpenUpload }: GameAnalysisProps) {
  const { language, t } = useLanguage();
  const { user, saveGame, isSaved } = useAuth();
  const [currentPly, setCurrentPly] = useState(0);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [autoplay, setAutoplay] = useState(false);
  const [evaluations, setEvaluations] = useState<MoveEvaluation[]>([]);
  const [progress, setProgress] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | undefined>();
  const [copied, setCopied] = useState(false);
  const [runTrigger, setRunTrigger] = useState(0);
  const runRef = useRef(0);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = true;
    stockfish.cancel();
    setCurrentPly(0);
    setAutoplay(false);
    setEvaluations([]);
    setProgress(0);
    setEngineError(undefined);
    if (!game) { setAnalyzing(false); return; }
    const myRun = ++runRef.current;
    cancelledRef.current = false;
    const active = () => !cancelledRef.current && runRef.current === myRun;
    setAnalyzing(true);
    const runHeuristic = () => analyzeGame(game, {
      timeMs: 50,
      isCancelled: () => !active(),
      onUpdate: (list, p) => {
        if (!active()) return;
        setEvaluations(list);
        setProgress(p);
      },
    }).then(() => { if (active()) setAnalyzing(false); });
    stockfish.init().then(() => {
      if (!active()) return;
      setEngineReady(true);
      return analyzeGame(game, {
        timeMs: 110,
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
  }, [game, runTrigger]);

  const { fen, history, lastMove } = useMemo(() => {
    if (!game) return { fen: '', history: [] as { from: string; to: string; san: string }[], lastMove: null };
    const chess = new Chess();
    const hist: { from: string; to: string; san: string }[] = [];
    for (const san of game.moves) {
      try {
        const move = chess.move(san);
        hist.push({ from: move.from, to: move.to, san: move.san });
      } catch { break; }
    }
    const ply = Math.min(currentPly, hist.length);
    const replay = new Chess();
    for (let i = 0; i < ply; i++) replay.move(hist[i].san);
    return {
      fen: replay.fen(),
      history: hist,
      lastMove: ply > 0 ? { from: hist[ply - 1].from, to: hist[ply - 1].to } : null,
    };
  }, [game, currentPly]);

  const totalMoves = history.length;
  const goToPly = useCallback((ply: number) => {
    setCurrentPly(Math.max(0, Math.min(totalMoves, ply)));
  }, [totalMoves]);

  useEffect(() => {
    if (!autoplay || !game) return;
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
      if (event.key === 'ArrowRight') { event.preventDefault(); setAutoplay(false); goToPly(currentPly + 1); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); setAutoplay(false); goToPly(currentPly - 1); }
      else if (event.key === 'Home') { event.preventDefault(); setAutoplay(false); goToPly(0); }
      else if (event.key === 'End') { event.preventDefault(); setAutoplay(false); goToPly(totalMoves); }
      else if (event.key === ' ') { event.preventDefault(); setAutoplay((v) => !v); }
      else if (event.key.toLowerCase() === 'f') setOrientation((o) => (o === 'w' ? 'b' : 'w'));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPly, goToPly, totalMoves]);

  const score: EngineScore = useMemo(() => {
    if (currentPly === 0) return { cp: 0 };
    const evaluated = evaluations[currentPly - 1];
    if (evaluated) return evaluated.scoreAfter;
    const uciScore = heuristicEvaluate(fen);
    return scoreToWhitePerspective(uciScore.cp, fen.split(' ')[1] === 'b' ? 'b' : 'w');
  }, [currentPly, evaluations, fen]);

  if (!game) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="panel p-10 text-center max-w-md">
          <div className="text-6xl mb-4">♟</div>
          <h2 className="text-xl font-bold accent-text mb-2">{t('choseGame')}</h2>
          <p className="text-sm mb-5" style={{ color: 'var(--muted)' }}>{t('tagline')}</p>
          <div className="flex justify-center gap-2">
            <button type="button" className="glass-btn primary" onClick={onOpenCatalog}>♛ {t('catalog')}</button>
            <button type="button" className="glass-btn" onClick={onOpenUpload}>⇧ {t('uploadPgn')}</button>
          </div>
        </div>
      </div>
    );
  }

  const title = language === 'ru' ? game.titleRu : game.titleEn;
  const copyPgn = async () => {
    try {
      await navigator.clipboard.writeText(gameToPgn(game));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked in file:// */ }
  };
  const saved = isSaved(game.id);

  return (
    <main className="relative z-10 max-w-[1440px] w-full mx-auto px-4 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          {title && <h1 className="text-xl font-extrabold accent-text">{title}</h1>}
          <div className="text-sm font-bold">
            ♔ {game.white} <span style={{ color: 'var(--muted)' }}>—</span> ♚ {game.black}
            <span className="ml-2 text-xs font-mono px-2 py-0.5 rounded" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              {game.result}
            </span>
          </div>
          <div className="text-xs mt-1 flex flex-wrap gap-x-3 gap-y-0.5" style={{ color: 'var(--muted)' }}>
            <span>🏛 {game.tournament}</span>
            <span>📅 {game.year}</span>
            <span>♟ {game.opening}{game.eco ? ` · ${game.eco}` : ''}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="glass-btn" onClick={onOpenCatalog}>♛ {t('catalog')}</button>
          {user && !saved && (
            <button type="button" className="glass-btn" onClick={() => saveGame(game)}>💾 {t('saveToAccount')}</button>
          )}
          {saved && <span className="glass-btn active !cursor-default">✓ {t('savedGames')}</span>}
          <button type="button" className="glass-btn" onClick={copyPgn}>📋 {copied ? t('copied') : t('exportPgn')}</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_1fr] gap-4 items-start">
        <div className="panel p-3 sm:p-4" style={{ background: 'var(--surface)' }}>
          <div className="flex items-stretch gap-2.5">
            <EvalBar score={score} orientation={orientation} />
            <div className="flex-1 min-w-0">
              <ChessBoard fen={fen} orientation={orientation} lastMove={lastMove} />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 justify-between">
            <div className="flex flex-wrap gap-1">
              <button type="button" className="glass-btn !px-2.5" onClick={() => goToPly(0)} title={t('start')}>⏮</button>
              <button type="button" className="glass-btn !px-2.5" onClick={() => goToPly(currentPly - 1)} title={t('previous')}>◀</button>
              <button type="button" className="glass-btn !px-2.5" onClick={() => goToPly(currentPly + 1)} title={t('next')}>▶</button>
              <button type="button" className="glass-btn !px-2.5" onClick={() => goToPly(totalMoves)} title={t('end')}>⏭</button>
            </div>
            <div className="text-xs font-semibold tabular-nums" style={{ color: 'var(--muted)' }}>
              {currentPly}/{totalMoves} {t('ofMoves')}
            </div>
            <div className="flex gap-1.5">
              <button type="button" className={`glass-btn ${autoplay ? 'active' : ''}`} onClick={() => {
                if (currentPly >= totalMoves) setCurrentPly(0);
                setAutoplay((v) => !v);
              }}>{autoplay ? `⏹ ${t('stop')}` : `▶ ${t('autoplay')}`}</button>
              <button type="button" className="glass-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} title={t('flipBoard')}>⇅</button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          <MoveList
            moves={history.map((h) => h.san)}
            evaluations={evaluations}
            currentPly={currentPly}
            onSelectPly={(ply) => { setAutoplay(false); goToPly(ply); }}
          />
          <GameStats
            evaluations={evaluations}
            totalMoves={totalMoves}
            engineReady={engineReady}
            analyzing={analyzing}
            progress={progress}
            error={engineError}
            onReanalyze={() => { stockfish.clearCache(); setRunTrigger((r) => r + 1); }}
          />
        </div>
      </div>
    </main>
  );
}
