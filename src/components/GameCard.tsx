import type { CatalogEntry } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';

interface GameCardProps {
  entry: CatalogEntry;
  index: number;
  active?: boolean;
  onSelect: (id: string) => void;
}

export function GameCard({ entry, index, active, onSelect }: GameCardProps) {
  const { language, t } = useLanguage();
  const title = language === 'ru' ? entry.titleRu : entry.titleEn;
  return (
    <button
      type="button"
      onClick={() => onSelect(entry.id)}
      className="w-full grid grid-cols-[3.8rem_1fr_3.4rem] sm:grid-cols-[3.8rem_1fr_11rem_3.4rem_3.4rem] gap-3 items-center px-3 py-2 text-left transition-colors"
      style={{
        borderBottom: '1px solid var(--border)',
        background: active ? 'var(--accent-soft)' : 'transparent',
        boxShadow: active ? 'inset 3px 0 0 var(--accent)' : 'none',
      }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = 'var(--surface-2)'; }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'transparent'; }}
    >
      <span
        className="mono text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 text-center"
        style={{
          background: entry.result === '1/2-1/2' ? 'var(--surface-3)' : 'var(--accent-soft)',
          color: entry.result === '1/2-1/2' ? 'var(--muted)' : 'var(--accent)',
        }}
      >
        {entry.result}
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold truncate">
          {entry.white} <span style={{ color: 'var(--muted)' }}>–</span> {entry.black}
          {active && (
            <span className="ml-2 text-[10px] font-bold pill px-1.5 py-0.5" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
              {language === 'ru' ? 'открыта' : 'open'}
            </span>
          )}
        </span>
        <span className="block text-[11px] truncate" style={{ color: 'var(--muted)' }}>
          {title ? `${title} · ` : ''}{entry.tournament} · {entry.year}
          {entry.curated ? ` · ${t('classical')}` : ''}
          {entry.userUploaded ? ` · ${t('uploaded')}` : ''}
        </span>
      </span>
      <span className="hidden sm:block min-w-0">
        <span className="block text-[11px] font-medium truncate">{entry.opening}</span>
        <span className="block mono text-[10px]" style={{ color: 'var(--muted)' }}>
          {entry.eco ?? ''} · {entry.year}
        </span>
      </span>
      <span className="mono text-[11px] text-right" style={{ color: 'var(--muted)' }}>{entry.plyCount}</span>
      <span className="mono text-[10px] text-right" style={{ color: 'var(--border-strong)' }}>#{index + 1}</span>
    </button>
  );
}
