import { memo } from 'react';
import type { CatalogEntry } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { localizeOpening, localizePlayer, localizeTournament } from '@/i18n/localize';

interface GameCardProps {
  entry: CatalogEntry;
  index: number;
  active?: boolean;
  onSelect: (id: string) => void;
}

function GameCardImpl({ entry, index, active, onSelect }: GameCardProps) {
  const { language, t } = useLanguage();
  const title = language === 'ru' ? entry.titleRu : language === 'uk' ? (entry.titleRu || entry.titleEn) : entry.titleEn;
  const white = localizePlayer(entry.white, language);
  const black = localizePlayer(entry.black, language);
  const opening = localizeOpening(entry.opening, language);
  const tournament = localizeTournament(entry.tournament, language);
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
          {white} <span style={{ color: 'var(--muted)' }}>–</span> {black}
          {active && (
            <span className="ml-2 text-[10px] font-bold pill px-1.5 py-0.5" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
              {t('gameOpen')}
            </span>
          )}
        </span>
        <span className="block text-[11px] truncate" style={{ color: 'var(--muted)' }}>
          {title ? `${title} · ` : ''}{tournament} · {entry.year}
          {entry.curated ? ` · ${t('classical')}` : ''}
          {entry.userUploaded ? ` · ${t('uploaded')}` : ''}
        </span>
      </span>
      <span className="hidden sm:block min-w-0">
        <span className="flex items-center gap-1.5 min-w-0">
          {entry.eco && (
            <span className="mono text-[10px] font-bold px-1 py-0.5 rounded shrink-0" style={{ background: 'var(--surface-3)', color: 'var(--muted)' }}>
              {entry.eco}
            </span>
          )}
          <span className="text-[11px] font-medium truncate">{opening}</span>
        </span>
        <span className="block mono text-[10px] truncate" style={{ color: 'var(--muted)' }}>
          {tournament} · {entry.year}
        </span>
      </span>
      <span className="mono text-[11px] text-right" style={{ color: 'var(--muted)' }}>{entry.plyCount}</span>
      <span className="mono text-[10px] text-right" style={{ color: 'var(--border-strong)' }}>#{index + 1}</span>
    </button>
  );
}

export const GameCard = memo(GameCardImpl);
