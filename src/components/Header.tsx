import { useLanguage } from '@/contexts/LanguageContext';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';
import { UserMenu } from './UserMenu';

interface HeaderProps {
  onOpenCatalog: () => void;
  onOpenUpload: () => void;
  onOpenSaved: () => void;
}

export function Header({ onOpenCatalog, onOpenUpload, onOpenSaved }: HeaderProps) {
  const { t } = useLanguage();
  return (
    <header
      className="relative z-20 border-b"
      style={{
        borderColor: 'var(--border)',
        background: 'linear-gradient(180deg, var(--surface), transparent)',
      }}
    >
      <div className="max-w-[1440px] mx-auto px-4 py-3 flex flex-wrap items-center gap-3 justify-between">
        <button
          type="button"
          onClick={onOpenCatalog}
          className="flex items-center gap-3 text-left group"
          title={t('openCatalog')}
        >
          <span
            className="text-4xl leading-none transition-transform group-hover:scale-110"
            style={{ filter: 'drop-shadow(0 0 14px var(--accent))' }}
          >
            ♚
          </span>
          <span>
            <span className="block text-lg font-extrabold tracking-tight accent-text">{t('brand')}</span>
            <span className="block text-[11px]" style={{ color: 'var(--muted)' }}>{t('tagline')}</span>
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="glass-btn" onClick={onOpenCatalog}>♟ {t('catalog')}</button>
          <button type="button" className="glass-btn primary" onClick={onOpenUpload}>⇧ {t('uploadPgn')}</button>
          <LanguageSwitcher />
          <ThemeSwitcher />
          <UserMenu onOpenSaved={onOpenSaved} />
        </div>
      </div>
    </header>
  );
}
