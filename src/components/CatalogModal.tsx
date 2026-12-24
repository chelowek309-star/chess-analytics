import { useMemo, useState } from 'react';
import type { CatalogEntry } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { GameCard } from './GameCard';

interface CatalogModalProps {
  entries: CatalogEntry[];
  onClose: () => void;
  onSelect: (id: string) => void;
  initialSavedOnly?: boolean;
  savedIds?: Set<string>;
}

const PAGE_SIZE = 36;

export function CatalogModal({ entries, onClose, onSelect, initialSavedOnly = false, savedIds }: CatalogModalProps) {
  const { language, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('');
  const [result, setResult] = useState('');
  const [opening, setOpening] = useState('');
  const [player, setPlayer] = useState('');
  const [curatedOnly, setCuratedOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(initialSavedOnly);
  const [sort, setSort] = useState<'curated' | 'year-desc' | 'year-asc'>('curated');
  const [visible, setVisible] = useState(PAGE_SIZE);

  const years = useMemo(() => Array.from(new Set(entries.map((e) => e.year))).sort((a, b) => b - a), [entries]);
  const openings = useMemo(() => Array.from(new Set(entries.map((e) => e.opening))).sort(), [entries]);
  const players = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => { set.add(e.white); set.add(e.black); });
    return Array.from(set).sort();
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const resultList = entries.filter((e) => {
      if (savedOnly && !(e.userUploaded && (!savedIds || savedIds.has(e.id)))) return false;
      if (curatedOnly && !e.curated) return false;
      if (year && e.year !== Number(year)) return false;
      if (result && e.result !== result) return false;
      if (opening && e.opening !== opening) return false;
      if (player && e.white !== player && e.black !== player) return false;
      if (q) {
        const hay = `${e.white} ${e.black} ${e.tournament} ${e.opening} ${e.titleRu ?? ''} ${e.titleEn ?? ''} ${e.eco ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    resultList.sort((a, b) => {
      if (sort === 'year-desc') return b.year - a.year;
      if (sort === 'year-asc') return a.year - b.year;
      if (a.curated !== b.curated) return a.curated ? -1 : 1;
      return b.year - a.year;
    });
    return resultList;
  }, [entries, query, year, result, opening, player, curatedOnly, savedOnly, sort]);

  const reset = () => {
    setQuery(''); setYear(''); setResult(''); setOpening(''); setPlayer('');
    setCuratedOnly(false); setSavedOnly(false); setVisible(PAGE_SIZE);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ background: 'var(--bg)' }}>
      <div className="border-b px-4 py-3 flex flex-wrap items-center gap-3" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <div className="flex items-center gap-2 mr-auto">
          <span className="text-3xl">♛</span>
          <div>
            <h1 className="text-lg font-extrabold accent-text leading-tight">{t('catalog')}</h1>
            <div className="text-xs" style={{ color: 'var(--muted)' }}>
              {filtered.length} {t('gamesFound')}
            </div>
          </div>
        </div>
        <button type="button" className="glass-btn primary" onClick={onClose}>← {t('backToCatalog')}</button>
        <button type="button" className="glass-btn !px-3" onClick={onClose} aria-label={t('close')}>✕</button>
      </div>

      <div className="border-b px-4 py-3" style={{ borderColor: 'var(--border)', background: 'var(--bg-2)' }}>
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <input
            className="input-field lg:col-span-2"
            placeholder={t('searchPlaceholder')}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setVisible(PAGE_SIZE); }}
          />
          <select className="input-field" value={year} onChange={(e) => { setYear(e.target.value); setVisible(PAGE_SIZE); }}>
            <option value="">{t('allYears')}</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <select className="input-field" value={result} onChange={(e) => { setResult(e.target.value); setVisible(PAGE_SIZE); }}>
            <option value="">{t('allResults')}</option>
            <option value="1-0">1-0</option>
            <option value="0-1">0-1</option>
            <option value="1/2-1/2">1/2-1/2</option>
          </select>
          <select className="input-field" value={opening} onChange={(e) => { setOpening(e.target.value); setVisible(PAGE_SIZE); }}>
            <option value="">{t('allOpenings')}</option>
            {openings.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <select className="input-field" value={player} onChange={(e) => { setPlayer(e.target.value); setVisible(PAGE_SIZE); }}>
            <option value="">{t('allPlayers')}</option>
            {players.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className="max-w-[1440px] mx-auto mt-2 flex flex-wrap items-center gap-2">
          <select className="input-field !w-auto !py-1" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="curated">{t('sortCurated')}</option>
            <option value="year-desc">{t('sortYearDesc')}</option>
            <option value="year-asc">{t('sortYearAsc')}</option>
          </select>
          <button type="button" className={`glass-btn !py-1 ${curatedOnly ? 'active' : ''}`} onClick={() => { setCuratedOnly((v) => !v); setVisible(PAGE_SIZE); }}>
            ♛ {t('curatedOnly')}
          </button>
          {initialSavedOnly && (
            <button type="button" className={`glass-btn !py-1 ${savedOnly ? 'active' : ''}`} onClick={() => { setSavedOnly((v) => !v); setVisible(PAGE_SIZE); }}>
              📚 {t('savedGames')}
            </button>
          )}
          <button type="button" className="glass-btn !py-1" onClick={reset}>↺ {t('resetFilters')}</button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="max-w-[1440px] mx-auto">
          {filtered.length === 0 ? (
            <div className="text-center py-20" style={{ color: 'var(--muted)' }}>
              <div className="text-5xl mb-3">♟</div>
              <div className="font-semibold">{t('noGames')}</div>
              <button type="button" className="glass-btn mt-4" onClick={reset}>{t('resetFilters')}</button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {filtered.slice(0, visible).map((entry) => (
                  <GameCard key={entry.id} entry={entry} onSelect={(id) => { onSelect(id); onClose(); }} />
                ))}
              </div>
              {visible < filtered.length && (
                <div className="text-center mt-6">
                  <button type="button" className="glass-btn primary !px-6" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                    {language === 'ru' ? `Показать ещё (${filtered.length - visible})` : `Load more (${filtered.length - visible})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
