import type { CatalogEntry } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';

interface GameCardProps {
  entry: CatalogEntry;
  onSelect: (id: string) => void;
}

const RESULT_STYLE: Record<string, { bg: string; text: string }> = {
  '1-0': { bg: 'rgba(52,211,153,0.16)', text: 'var(--success)' },
  '0-1': { bg: 'rgba(248,113,113,0.16)', text: 'var(--danger)' },
  '1/2-1/2': { bg: 'rgba(251,191,36,0.16)', text: 'var(--warn)' },
  '*': { bg: 'rgba(148,163,184,0.16)', text: 'var(--muted)' },
};

export function GameCard({ entry, onSelect }: GameCardProps) {
  const { language, t } = useLanguage();
  const style = RESULT_STYLE[entry.result] ?? RESULT_STYLE['*'];
  const title = language === 'ru' ? entry.titleRu : entry.titleEn;
  return (
    <button
      type="button"
      onClick={() => onSelect(entry.id)}
      className="panel card-hover p-4 text-left w-full flex flex-col gap-2.5 fade-up"
      style={{ background: 'var(--surface)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
          style={{
            background: entry.curated ? 'var(--accent-soft)' : 'var(--bg-2)',
            color: entry.curated ? 'var(--accent)' : 'var(--muted)',
          }}
        >
          {entry.curated ? `♛ ${t('classical')}` : entry.userUploaded ? `⇧ ${t('uploaded')}` : t('generated')}
        </span>
        <span className="text-xs font-bold px-2 py-0.5 rounded" style={{ background: style.bg, color: style.text }}>
          {entry.result}
        </span>
      </div>
      {title && <div className="text-sm font-bold accent-text leading-snug">{title}</div>}
      <div className="text-sm font-semibold leading-snug">
        <div>♔ {entry.white}</div>
        <div style={{ color: 'var(--muted)' }} className="text-xs my-0.5">{t('vs') ?? 'vs'}</div>
        <div>♚ {entry.black}</div>
      </div>
      <div className="mt-auto pt-2 border-t text-[11px] space-y-0.5" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
        <div className="truncate">♟ {entry.opening}{entry.eco ? ` · ${entry.eco}` : ''}</div>
        <div className="flex justify-between gap-2">
          <span className="truncate">🏛 {entry.tournament}</span>
          <span className="shrink-0">{entry.year} · {entry.plyCount} {t('ofMoves')}</span>
        </div>
      </div>
    </button>
  );
}
