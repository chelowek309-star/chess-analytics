import stockfishLoader from 'stockfish.js/stockfish.wasm.js?raw';
import { STOCKFISH_WASM_BASE64 } from './stockfishWasm';
import type { EngineEvaluation, EngineScore } from '@/types';

interface AnalysisJob {
  fen: string;
  key: string;
  timeMs: number;
  depth: number;
  searchMoves?: string;
  resolve: (evaluation: EngineEvaluation) => void;
  lastInfo: { depth: number; score: EngineScore; pv: string[]; nodes: number; exact: boolean } | null;
  timer?: number;
}

const cache = new Map<string, EngineEvaluation>();
const MAX_CACHE = 2500;

function scoreFromInfo(scoreCp: number, mate: number | undefined, turn: 'w' | 'b'): EngineScore {
  const sign = turn === 'w' ? 1 : -1;
  if (mate !== undefined) return { cp: mate * 10000 * sign, mate: mate * sign };
  return { cp: scoreCp * sign };
}

function parseInfoLine(line: string, turn: 'w' | 'b') {
  const depthMatch = /\bdepth (\d+)/.exec(line);
  const cpMatch = /\bscore cp (-?\d+)/.exec(line);
  const mateMatch = /\bscore mate (-?\d+)/.exec(line);
  const nodesMatch = /\bnodes (\d+)/.exec(line);
  const pvIndex = line.indexOf(' pv ');
  if (depthMatch === null || (cpMatch === null && mateMatch === null)) return null;
  return {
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
      const parsed = parseInfoLine(line, this.current.fen.split(' ')[1] === 'b' ? 'b' : 'w');
      if (parsed && parsed.depth >= 4) {
        const prev = this.current.lastInfo;
        if (!prev || (parsed.exact && !prev.exact) || (parsed.exact === prev.exact && parsed.depth >= prev.depth)) {
          this.current.lastInfo = parsed;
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
    }, Math.max(job.timeMs + 2500, 3500));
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
      this.queue.push({ fen, key, timeMs, depth, searchMoves, resolve, lastInfo: null });
      this.pump();
    }));
  }

  /** Discard queued work and interrupt the current search (used when switching games) */
  cancel(): void {
    for (const job of this.queue) job.resolve(fallbackEval(job.fen));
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
  }
}

export const stockfish = new StockfishEngine();
