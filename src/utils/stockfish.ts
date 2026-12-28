import stockfishLoader from 'stockfish.js/stockfish.wasm.js?raw';
import { STOCKFISH_WASM_BASE64 } from './stockfishWasm';
import type { EngineEvaluation, EngineScore } from '@/types';

interface InfoData {
  multipv: number;
  depth: number;
  score: EngineScore;
  pv: string[];
  nodes: number;
  exact: boolean;
}

interface BaseJob {
  fen: string;
  key: string;
  timeMs: number;
  depth: number;
  searchMoves?: string;
  timer?: number;
}

interface SingleJob extends BaseJob {
  kind: 'single';
  resolve: (evaluation: EngineEvaluation) => void;
  lastInfo: InfoData | null;
}

interface MultiJob extends BaseJob {
  kind: 'multi';
  count: number;
  resolve: (evaluations: EngineEvaluation[]) => void;
  pvInfos: Map<number, InfoData>;
}

type AnalysisJob = SingleJob | MultiJob;

const cache = new Map<string, EngineEvaluation>();
const multiCache = new Map<string, EngineEvaluation[]>();
const MAX_CACHE = 2500;

function scoreFromInfo(scoreCp: number, mate: number | undefined, turn: 'w' | 'b'): EngineScore {
  const sign = turn === 'w' ? 1 : -1;
  if (mate !== undefined) return { cp: mate * 10000 * sign, mate: mate * sign };
  return { cp: scoreCp * sign };
}

function parseInfoLine(line: string, turn: 'w' | 'b') {
  const multipvMatch = /\bmultipv (\d+)/.exec(line);
  const depthMatch = /\bdepth (\d+)/.exec(line);
  const cpMatch = /\bscore cp (-?\d+)/.exec(line);
  const mateMatch = /\bscore mate (-?\d+)/.exec(line);
  const nodesMatch = /\bnodes (\d+)/.exec(line);
  const pvIndex = line.indexOf(' pv ');
  if (depthMatch === null || (cpMatch === null && mateMatch === null)) return null;
  return {
    multipv: multipvMatch ? Number(multipvMatch[1]) : 1,
    depth: Number(depthMatch[1]),
    score: scoreFromInfo(
      cpMatch ? Number(cpMatch[1]) : 0,
      mateMatch ? Number(mateMatch[1]) : undefined,
      turn,
    ),
    pv: pvIndex >= 0 ? line.slice(pvIndex + 4).trim().split(/\s+/).filter(Boolean) : [],
    nodes: nodesMatch ? Number(nodesMatch[1]) : 0,
    exact: !/\b(?:lowerbound|upperbound)\b/.test(line),
  };
}

function buildWorkerSource(): string {
  const decode = `(function(b){var s=atob(b),a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a})("${STOCKFISH_WASM_BASE64}")`;
  const needle = '{locateFile:function(e){return e},print:';
  if (!stockfishLoader.includes(needle)) throw new Error('Stockfish loader signature changed');
  return stockfishLoader.replace(needle, `{wasmBinary:${decode},locateFile:function(e){return e},print:`);
}

function fallbackEval(fen: string): EngineEvaluation {
  return { fen, cp: 0, depth: 0, bestMove: '', pv: [], nodes: 0, source: 'stockfish' };
}

class StockfishEngine {
  private worker: Worker | null = null;
  private fallback: ((command: string) => void) | null = null;
  private ready = false;
  private readyPromise: Promise<void> | null = null;
  private queue: AnalysisJob[] = [];
  private current: AnalysisJob | null = null;
  private awaitingStop = false;
  private stopTimer: number | null = null;
  private listeners = new Set<(line: string) => void>();
  private initError: string | null = null;

  get isReady(): boolean {
    return this.ready;
  }

  get error(): string | null {
    return this.initError;
  }

  private send(command: string): void {
    if (this.worker) this.worker.postMessage(command);
    else if (this.fallback) this.fallback(command);
  }

  private handleLine(line: string): void {
    for (const listener of this.listeners) listener(line);
    if (line.startsWith('info ') && this.current) {
      const job = this.current;
      const parsed = parseInfoLine(line, job.fen.split(' ')[1] === 'b' ? 'b' : 'w');
      if (parsed && parsed.depth >= 4) {
        if (job.kind === 'multi') {
          if (parsed.multipv >= 1 && parsed.multipv <= job.count && parsed.pv.length > 0) {
            const prev = job.pvInfos.get(parsed.multipv);
            if (!prev || (parsed.exact && !prev.exact) || (parsed.exact === prev.exact && parsed.depth >= prev.depth)) {
              job.pvInfos.set(parsed.multipv, parsed);
            }
          }
        } else {
          const prev = job.lastInfo;
          if (!prev || (parsed.exact && !prev.exact) || (parsed.exact === prev.exact && parsed.depth >= prev.depth)) {
            job.lastInfo = parsed;
          }
        }
      }
    } else if (line.startsWith('bestmove ')) {
      const bestMove = line.split(/\s+/)[1] ?? '';
      if (this.awaitingStop) {
        this.awaitingStop = false;
        if (this.stopTimer !== null) { window.clearTimeout(this.stopTimer); this.stopTimer = null; }
        this.finishCurrent(bestMove);
      } else if (this.current) {
        this.finishCurrent(bestMove);
      }
    }
  }

  private finishCurrent(bestMove: string): void {
    const job = this.current;
    if (!job) return;
    if (job.timer !== undefined) window.clearTimeout(job.timer);
    this.current = null;
    if (job.kind === 'multi') {
      const pvs: EngineEvaluation[] = [...job.pvInfos.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([, info]) => ({
          fen: job.fen, depth: info.depth, bestMove: info.pv[0] ?? '',
          pv: info.pv, nodes: info.nodes, source: 'stockfish', ...info.score,
        }));
      if (pvs.length > 0) {
        if (multiCache.size >= 400) {
          const firstKey = multiCache.keys().next().value;
          if (firstKey) multiCache.delete(firstKey);
        }
        multiCache.set(job.key, pvs);
      }
      job.resolve(pvs);
      this.send('setoption name MultiPV value 1');
      this.pump();
      return;
    }
    const info = job.lastInfo;
    const evaluation: EngineEvaluation = info
      ? {
        fen: job.fen, depth: info.depth, bestMove,
        pv: info.pv.length ? info.pv : [bestMove],
        nodes: info.nodes, source: 'stockfish', ...info.score,
      }
      : { ...fallbackEval(job.fen), bestMove };
    // Never cache interrupted/empty evaluations: they would poison later analyses.
    if (info) {
      if (cache.size >= MAX_CACHE) {
        const firstKey = cache.keys().next().value;
        if (firstKey) cache.delete(firstKey);
      }
      cache.set(job.key, evaluation);
    }
    job.resolve(evaluation);
    this.pump();
  }

  private pump(): void {
    if (this.current || this.awaitingStop || this.queue.length === 0 || !this.isReady) return;
    const job = this.queue.shift()!;
    this.current = job;
    job.timer = window.setTimeout(() => {
      // Engine did not answer in time — resolve safely and restart
      this.send('stop');
      this.awaitingStop = true;
      this.stopTimer = window.setTimeout(() => {
        this.awaitingStop = false;
        this.stopTimer = null;
        this.finishCurrent('');
      }, 300);
    }, job.kind === 'multi' ? 16000 : Math.max(job.timeMs + 2500, 3500));
    this.send(job.kind === 'multi' ? `setoption name MultiPV value ${job.count}` : 'setoption name MultiPV value 1');
    this.send(`position fen ${job.fen}`);
    // timeMs === 0 means fixed-depth search (deterministic, no wall-clock jitter);
    // a watchdog timer still guards against an unresponsive engine.
    this.send(
      `go ${job.timeMs > 0 ? `movetime ${job.timeMs} ` : ''}depth ${job.depth}${job.searchMoves ? ` searchmoves ${job.searchMoves}` : ''}`,
    );
  }

  async init(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        this.initError = 'Stockfish initialization timed out';
        reject(new Error(this.initError));
      }, 15000);
      const finish = () => { window.clearTimeout(timeout); resolve(); };
      const fail = (err: Error) => { window.clearTimeout(timeout); this.initError = err.message; reject(err); };
      let source: string;
      try { source = buildWorkerSource(); } catch (e) { fail(e instanceof Error ? e : new Error(String(e))); return; }

      const readyListener = (line: string) => {
        if (line === 'readyok') {
          this.listeners.delete(readyListener);
          this.ready = true;
          this.send('ucinewgame');
          finish();
        }
      };
      this.listeners.add(readyListener);

      try {
        const blob = new Blob([source], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        const worker = new Worker(url);
        worker.onmessage = (event: MessageEvent) => {
          if (typeof event.data === 'string') this.handleLine(event.data);
        };
        worker.onerror = () => {
          URL.revokeObjectURL(url);
          this.worker = null;
          this.startFallback(source).catch(fail);
        };
        this.worker = worker;
        this.send('uci');
        this.send('isready');
      } catch {
        this.startFallback(source).catch(fail);
      }
    });
    return this.readyPromise;
  }

  private startFallback(source: string): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const scope: Record<string, unknown> = {
          atob, Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array,
          Float32Array, Float64Array, ArrayBuffer, DataView, WebAssembly, TextDecoder,
          Math, Date, JSON, setTimeout, clearTimeout, performance,
          location: { href: 'blob:inline' }, importScripts: () => {}, close: () => {},
          postMessage: (line: string) => this.handleLine(String(line)),
        };
        scope.self = scope;
        const runner = new Function(
          'self', 'globalThis', 'onmessage', 'postMessage', 'importScripts', 'close', 'location',
          `var onmessage; ${source}; globalThis.__uci = function(cmd){ onmessage({data: cmd}); };`,
        );
        runner(scope, scope, undefined, scope.postMessage, scope.importScripts, scope.close, scope.location);
        const uci = (scope as { __uci?: (cmd: string) => void }).__uci;
        if (!uci) throw new Error('Stockfish fallback failed');
        this.fallback = uci;
        const readyListener = (line: string) => {
          if (line === 'readyok') {
            this.listeners.delete(readyListener);
            this.ready = true;
            uci('ucinewgame');
            resolve();
          }
        };
        this.listeners.add(readyListener);
        uci('uci');
        uci('isready');
        window.setTimeout(() => reject(new Error('Stockfish fallback timed out')), 12000);
      } catch (e) {
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  }

  analyze(fen: string, timeMs = 160, depth = 12, searchMoves?: string): Promise<EngineEvaluation> {
    const key = searchMoves ? `${fen}|${searchMoves}` : fen;
    const cached = cache.get(key);
    if (cached) return Promise.resolve(cached);
    return this.init().then(() => new Promise<EngineEvaluation>((resolve) => {
      this.queue.push({ kind: 'single', fen, key, timeMs, depth, searchMoves, resolve, lastInfo: null });
      this.pump();
    }));
  }

  /** Request several best lines for the current position (deterministic fixed depth). */
  analyzeMultiPv(fen: string, count = 3, depth = 11): Promise<EngineEvaluation[]> {
    const key = `${fen}|mpv${count}|d${depth}`;
    const cached = multiCache.get(key);
    if (cached) return Promise.resolve(cached);
    return this.init().then(() => new Promise<EngineEvaluation[]>((resolve) => {
      // Only the most recent MultiPV request matters; keep single-PV game jobs intact.
      this.queue = this.queue.filter((job) => job.kind !== 'multi' || job.key === key);
      this.queue.push({ kind: 'multi', fen, key, timeMs: 0, depth, count, resolve, pvInfos: new Map() });
      this.pump();
    }));
  }

  /** Discard queued work and interrupt the current search (used when switching games) */
  cancel(): void {
    for (const job of this.queue) {
      if (job.kind === 'multi') job.resolve([]);
      else job.resolve(fallbackEval(job.fen));
    }
    this.queue = [];
    if (this.current) {
      if (this.current.timer !== undefined) window.clearTimeout(this.current.timer);
      if (!this.awaitingStop) {
        this.send('stop');
        this.awaitingStop = true;
        this.stopTimer = window.setTimeout(() => {
          this.awaitingStop = false;
          this.stopTimer = null;
          this.finishCurrent('');
        }, 300);
      }
    }
  }

  getCached(fen: string): EngineEvaluation | undefined {
    return cache.get(fen);
  }

  clearCache(): void {
    cache.clear();
    multiCache.clear();
  }
}

export const stockfish = new StockfishEngine();
