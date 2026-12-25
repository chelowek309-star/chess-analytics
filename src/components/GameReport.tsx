import { useEffect, useMemo, useRef, useState } from 'react';
import type { MoveEvaluation } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { evalToWinProbability } from '@/utils/chessEngine';
import { qualityInfo } from '@/utils/moveExplanations';

interface GameReportProps {
  evaluations: MoveEvaluation[];
  totalMoves: number;
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

const CHART_H = 118;

function smoothPath(pts: { x: number; y: number }[], height: number): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  const clamp = (v: number) => Math.max(0, Math.min(height, v));
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const t = 0.2;
    const c1x = p1.x + (p2.x - p0.x) * t;
    const c1y = clamp(p1.y + (p2.y - p0.y) * t);
    const c2x = p2.x - (p3.x - p1.x) * t;
    const c2y = clamp(p2.y - (p3.y - p1.y) * t);
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function GameReport({ evaluations, totalMoves, currentPly, onSelectPly }: GameReportProps) {
  const { language, t } = useLanguage();
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(440);
  const [hoverPly, setHoverPly] = useState<number | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => setWidth(Math.max(220, Math.round(el.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const points = useMemo(() => {
    const list = [{ ply: 0, pct: 50, quality: null as MoveEvaluation['quality'] | null }];
    for (const e of evaluations) {
      list.push({ ply: e.ply + 1, pct: evalToWinProbability(e.scoreAfter) * 100, quality: e.quality });
    }
    return list;
  }, [evaluations]);

  const xOf = (ply: number) => (totalMoves > 0 ? (ply / totalMoves) * width : 0);
  const yOf = (pct: number) => CHART_H - (pct / 100) * CHART_H;
  const mid = CHART_H / 2;
  const coords = points.map((p) => ({ x: xOf(p.ply), y: yOf(p.pct) }));
  const curve = smoothPath(coords, CHART_H);
  const area = curve ? `${curve} L ${width},${mid} L 0,${mid} Z` : '';
  const markerX = xOf(currentPly);
  const currentPct = points.find((p) => p.ply === currentPly)?.pct ?? 50;
  const hasData = evaluations.length > 0;
  const ticks: number[] = [];
  for (let p = 0; p <= totalMoves; p += 10) ticks.push(p);

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
        <span className="font-bold text-[14px] tracking-tight">{t('gameReport')}</span>
        <span className="mono text-[10px] font-semibold pill px-2 py-0.5" style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>
          Stockfish 10
        </span>
      </div>

      <div ref={boxRef} className="relative px-2 pt-2">
        <svg
          width={width}
          height={CHART_H}
          className="block cursor-pointer"
          onClick={(e) => {
            if (totalMoves <= 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSelectPly(Math.round(ratio * totalMoves));
          }}
          onMouseMove={(e) => {
            if (totalMoves <= 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            setHoverPly(Math.round(ratio * totalMoves));
          }}
          onMouseLeave={() => setHoverPly(null)}
        >
          <defs>
            <clipPath id="eval-top"><rect x="0" y="0" width={width} height={mid} /></clipPath>
            <clipPath id="eval-bottom"><rect x="0" y={mid} width={width} height={mid} /></clipPath>
          </defs>
          <rect x="0" y="0" width={width} height={mid} fill="var(--graph-top)" opacity="0.06" />
          <rect x="0" y={mid} width={width} height={mid} fill="var(--graph-bottom)" opacity="0.55" />
          {ticks.map((p) => (
            <line key={p} x1={xOf(p)} y1="0" x2={xOf(p)} y2={CHART_H} stroke="var(--border)" strokeWidth="1" />
          ))}
          {hasData && (
            <>
              <path d={area} fill="var(--graph-top)" opacity="0.82" clipPath="url(#eval-top)" />
              <path d={area} fill="var(--graph-bottom)" opacity="0.95" clipPath="url(#eval-bottom)" />
              <path d={curve} fill="none" stroke="var(--text)" strokeOpacity="0.5" strokeWidth="1.25" />
            </>
          )}
          <line x1="0" y1={mid} x2={width} y2={mid} stroke="var(--border-strong)" strokeWidth="1" />
          {points.slice(1).map((p) => {
            if (!p.quality || !qualityInfo(p.quality, language).badge) return null;
            return (
              <circle
                key={p.ply}
                cx={xOf(p.ply)}
                cy={yOf(p.pct)}
                r="3.6"
                fill={`var(--q-${p.quality})`}
                stroke="var(--graph-dot)"
                strokeWidth="1"
              />
            );
          })}
          {hoverPly !== null && hoverPly !== currentPly && (
            <line
              x1={xOf(hoverPly)} y1="0" x2={xOf(hoverPly)} y2={CHART_H}
              stroke="var(--text)" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="3 3"
            />
          )}
          <line x1={markerX} y1="0" x2={markerX} y2={CHART_H} stroke="var(--accent)" strokeWidth="1.5" />
          {hasData && (
            <circle
              cx={markerX}
              cy={yOf(currentPct)}
              r="4.5"
              fill="var(--accent)"
              stroke="var(--graph-dot)"
              strokeWidth="1.8"
            />
          )}
        </svg>
        {hoverPly !== null && hasData && (() => {
          const p = points.find((x) => x.ply === hoverPly);
          if (!p) return null;
          const left = Math.max(4, Math.min(width - 96, xOf(hoverPly) - 44));
          return (
            <div
              className="pointer-events-none absolute mono text-[10px] font-semibold px-2 py-0.5 rounded"
              style={{ left, top: 8, background: 'var(--surface)', border: '1px solid var(--border-strong)', color: 'var(--text)' }}
            >
              {Math.round(p.pct)}% / {Math.round(100 - p.pct)}%
            </div>
          );
        })()}
      </div>
      <div className="mono flex justify-between px-4 pb-2.5 text-[10px]" style={{ color: 'var(--muted)' }}>
        <span>0</span><span>{t('evalFromWhite')}</span><span>{totalMoves}</span>
      </div>
    </div>
  );
}
