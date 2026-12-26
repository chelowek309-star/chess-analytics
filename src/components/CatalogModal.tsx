import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { CatalogEntry } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { IconShuffle } from './Icons';
import { GameCard } from './GameCard';
import { localizeOpening, localizePlayer, localizeTournament } from '@/i18n/localize';

interface CatalogModalProps {
  entries: CatalogEntry[];
  onClose: () => void;
  onSelect: (id: string) => void;
  initialTab?: 'all' | 'curated' | 'uploaded' | 'saved';
  savedIds?: Set<string>;
  selectedId?: string | null;
}

const PAGE_SIZE = 50;
type SortKey = 'curated' | 'year-desc' | 'year-asc' | 'ply-desc' | 'opening';
type TabKey = 'all' | 'curated' | 'uploaded' | 'saved';

export function CatalogModal({ entries, onClose, onSelect, initialTab = 'all', savedIds, selectedId }: CatalogModalProps) {
  const { language, t } = useLanguage();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [year, setYear] = useState('');
  const [result, setResult] = useState('');
  const [opening, setOpening] = useState('');
  const [player, setPlayer] = useState('');
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [sort, setSort] = useState<SortKey>('curated');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const years = useMemo(() => Array.from(new Set(entries.map((e) => e.year))).sort((a, b) => b - a), [entries]);
  const openings = useMemo(
    () => Array.from(new Set(entries.map((e) => e.opening)))
      .sort((a, b) => localizeOpening(a, language).localeCompare(localizeOpening(b, language), language)),
    [entries, language],
  );
  const players = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => { set.add(e.white); set.add(e.black); });
    return Array.from(set).sort((a, b) => localizePlayer(a, language).localeCompare(localizePlayer(b, language), language));
  }, [entries, language]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (tab === 'curated' && !e.curated) return false;
      if (tab === 'uploaded' && !e.userUploaded) return false;
      if (tab === 'saved' && !(e.userUploaded && (!savedIds || savedIds.has(e.id)))) return false;
      if (year && e.year !== Number(year)) return false;
      if (result && e.result !== result) return false;
      if (opening && e.opening !== opening) return false;
      if (player && e.white !== player && e.black !== player) return false;
      if (q) {
        const hay = `${e.white} ${e.black} ${e.tournament} ${e.opening} ${localizePlayer(e.white, language)} ${localizePlayer(e.black, language)} ${localizeTournament(e.tournament, language)} ${localizeOpening(e.opening, language)} ${e.titleRu ?? ''} ${e.titleEn ?? ''} ${e.eco ?? ''} ${e.year}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list.sort((a, b) => {
      if (sort === 'year-desc') return b.year - a.year;
      if (sort === 'year-asc') return a.year - b.year;
      if (sort === 'ply-desc') return b.plyCount - a.plyCount;
      if (sort === 'opening') return localizeOpening(a.opening, language).localeCompare(localizeOpening(b.opening, language), language) || b.year - a.year;
      if (a.curated !== b.curated) return a.curated ? -1 : 1;
      return b.year - a.year;
    });
    return list;
  }, [entries, deferredQuery, year, result, opening, player, tab, sort, savedIds, language]);

  useEffect(() => { setVisible(PAGE_SIZE); scrollRef.current?.scrollTo({ top: 0 }); }, [deferredQuery, year, result, opening, player, tab, sort]);

  // Infinite scroll
  useEffect(() => {
    const target = sentinelRef.current;
    const root = scrollRef.current;
    if (!target || !root || visible >= filtered.length) return;
    const observer = new IntersectionObserver((hits) => {
      if (hits[0]?.isIntersecting) setVisible((v) => Math.min(filtered.length, v + PAGE_SIZE));
    }, { root, rootMargin: '180px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [visible, filtered.length]);

  const handleSelect = useCallback((id: string) => { onSelect(id); onClose(); }, [onSelect, onClose]);
  const reset = () => {
    setQuery(''); setYear(''); setResult(''); setOpening(''); setPlayer('');
    setTab('all'); setSort('curated');
  };
  const hasFilters = !!(query || year || result || opening || player);

  const tabs: { id: TabKey; label: string; count?: number }[] = [
    { id: 'all', label: t('allGames'), count: entries.length },
    { id: 'curated', label: `${t('classical')} · ${entries.filter((e) => e.curated).length}+` },
    { id: 'uploaded', label: t('uploaded'), count: entries.filter((e) => e.userUploaded).length },
    { id: 'saved', label: t('savedGames'), count: entries.filter((e) => e.userUploaded && savedIds?.has(e.id)).length },
  ];

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ background: 'var(--bg)' }}>
      <div
        className="px-4 h-[52px] flex items-center gap-3 shrink-0"
        style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
      >
        <h1 className="font-bold text-[16px] tracking-tight">{t('catalog')}</h1>
        <span className="text-[12px] pill px-2 py-0.5" style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>
          {filtered.length} {t('gamesFound')}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            className="btn ghost sm"
            disabled={filtered.length === 0}
            onClick={() => {
              const pick = filtered[Math.floor(Math.random() * filtered.length)];
              onSelect(pick.id); onClose();
            }}
            title={t('randomGame')}
          >
            <IconShuffle size={14} />{t('randomGame')}
          </button>
          <button type="button" className="btn ghost sm" onClick={onClose}>{t('backToCatalog')}</button>
          <button type="button" className="btn icon" onClick={onClose} aria-label={t('close')}>×</button>
        </div>
      </div>

      <div className="px-4 py-3 shrink-0" style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
        <div className="max-w-[1200px] mx-auto">
          <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn sm ${tab === item.id ? 'active' : 'ghost'}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
                {item.count !== undefined && <span className="mono text-[10px] opacity-75">{item.count}</span>}
              </button>
            ))}
            <span className="h-5 w-px mx-1" style={{ background: 'var(--border-strong)' }} />
            {(['', '1-0', '0-1', '1/2-1/2'] as const).map((r) => (
              <button
                key={r || 'all'}
                type="button"
                className={`btn sm mono ${result === r ? 'active' : 'ghost'}`}
                onClick={() => setResult(r)}
              >
                {r || t('allResults')}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
            <div className="relative lg:col-span-2">
              <input
                className="input-field !pr-8"
                placeholder={t('searchPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[15px]"
                  style={{ color: 'var(--muted)' }}
                  aria-label={t('resetFilters')}
                >×</button>
              )}
            </div>
            <select className="input-field" value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">{t('allYears')}</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <select className="input-field" value={opening} onChange={(e) => setOpening(e.target.value)}>
              <option value="">{t('allOpenings')}</option>
              {openings.map((o) => <option key={o} value={o}>{localizeOpening(o, language)}</option>)}
            </select>
            <select className="input-field" value={player} onChange={(e) => setPlayer(e.target.value)}>
              <option value="">{t('allPlayers')}</option>
              {players.map((p) => <option key={p} value={p}>{localizePlayer(p, language)}</option>)}
            </select>
            <select className="input-field" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="curated">{t('sortCurated')}</option>
              <option value="year-desc">{t('sortYearDesc')}</option>
              <option value="year-asc">{t('sortYearAsc')}</option>
              <option value="ply-desc">{t('sortPlyDesc')}</option>
              <option value="opening">{t('sortOpening')}</option>
            </select>
          </div>
          {hasFilters && (
            <button type="button" className="btn sm ghost mt-2" onClick={reset}>{t('resetFilters')}</button>
          )}
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
        <div className="max-w-[1200px] mx-auto card overflow-hidden">
          <div
            className="grid grid-cols-[3.8rem_1fr_3.4rem] sm:grid-cols-[3.8rem_1fr_11rem_3.4rem_3.4rem] gap-3 px-3 py-2 text-[11px] font-semibold sticky top-0 z-10"
            style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}
          >
            <span>{t('result')}</span>
            <span>{t('players')}</span>
            <span className="hidden sm:block">{t('opening')}</span>
            <span className="text-right">{t('movesCount')}</span>
            <span className="text-right">#</span>
          </div>
          {filtered.length === 0 ? (
            <div className="text-center py-16" style={{ color: 'var(--muted)' }}>
              <div className="text-lg font-semibold mb-3">{t('noGames')}</div>
              <button type="button" className="btn ghost" onClick={reset}>{t('resetFilters')}</button>
            </div>
          ) : (
            <>
              {filtered.slice(0, visible).map((entry, i) => (
                <GameCard
                  key={entry.id}
                  entry={entry}
                  index={i}
                  active={entry.id === selectedId}
                  onSelect={handleSelect}
                />
              ))}
              <div ref={sentinelRef} className="text-center py-3">
                {visible < filtered.length ? (
                  <button type="button" className="btn ghost sm" onClick={() => setVisible((v) => Math.min(filtered.length, v + PAGE_SIZE))}>
                    {language === 'ru'
                      ? `Показать ещё (${filtered.length - visible})`
                      : `Load more (${filtered.length - visible})`}
                  </button>
                ) : (
                  <span className="mono text-[11px]" style={{ color: 'var(--muted)' }}>
                    {language === 'ru' ? `Показано ${filtered.length} из ${filtered.length}` : `Showing ${filtered.length} of ${filtered.length}`}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
