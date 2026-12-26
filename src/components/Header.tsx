import { useLanguage } from '@/contexts/LanguageContext';
import { IconList, IconUpload } from './Icons';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';
import { UserMenu } from './UserMenu';

interface HeaderProps {
  onOpenCatalog: () => void;
  onOpenUpload: () => void;
  onOpenSaved: () => void;
  onOpenEditor: () => void;
}

export function Header({ onOpenCatalog, onOpenUpload, onOpenSaved, onOpenEditor }: HeaderProps) {
  const { t } = useLanguage();
  return (
    <header
      className="sticky top-0 z-20"
      style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
    >
      <div className="max-w-[1500px] mx-auto px-4 h-[52px] flex items-center gap-3">
        <button type="button" onClick={onOpenCatalog} className="flex items-center gap-2 text-left shrink-0" title={t('openCatalog')}>
          <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" style={{ borderRadius: 7, overflow: 'hidden' }}>
            <rect width="28" height="28" fill="#ebecd0" />
            <rect x="0" y="0" width="14" height="14" fill="#779556" />
            <rect x="14" y="14" width="14" height="14" fill="#779556" />
            <circle cx="7" cy="7" r="4" fill="#232523" />
            <circle cx="21" cy="21" r="4" fill="#232523" />
          </svg>
          <span className="font-bold text-[16px] tracking-tight">{t('brand')}</span>
        </button>

        <nav className="flex items-center gap-1.5 ml-2">
          <button type="button" className="btn ghost sm" onClick={onOpenCatalog}><IconList size={14} />{t('catalog')}</button>
          <button type="button" className="btn ghost sm" onClick={onOpenEditor}>{t('boardEditor')}</button>
          <button type="button" className="btn primary sm" onClick={onOpenUpload}><IconUpload size={14} />{t('uploadPgn')}</button>
        </nav>

        <div className="flex items-center gap-1.5 ml-auto">
          <LanguageSwitcher />
          <ThemeSwitcher />
          <UserMenu onOpenSaved={onOpenSaved} />
        </div>
      </div>
    </header>
  );
}
