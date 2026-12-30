import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { ALL_LANGUAGES } from '@/i18n/detect';
import type { Language } from '@/types';

const LANGUAGE_NAMES: Record<Language, string> = {
  ru: 'Русский',
  en: 'English',
  uk: 'Українська',
  de: 'Deutsch',
  es: 'Español',
  fr: 'Français',
};

/** Six-language selector (Languages Pass 3): code button + dropdown menu. */
export function LanguageSwitcher() {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        className="btn sm mono"
        data-testid="language-switcher"
        onClick={() => setOpen((v) => !v)}
        title={t('language')}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {language.toUpperCase()}
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0"
            style={{ zIndex: 40 }}
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            data-testid="language-menu"
            className="absolute right-0 top-full mt-1 rounded-[10px] border py-1 min-w-[160px]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
              zIndex: 41,
              boxShadow: '0 10px 30px rgba(0,0,0,.35)',
            }}
          >
            {ALL_LANGUAGES.map((code) => (
              <button
                key={code}
                type="button"
                aria-current={code === language || undefined}
                className="block w-full text-left px-3 py-1.5 text-[12px]"
                style={{
                  color: code === language ? 'var(--accent)' : 'var(--text)',
                  fontWeight: code === language ? 700 : 400,
                }}
                onClick={() => {
                  setLanguage(code);
                  setOpen(false);
                }}
              >
                {LANGUAGE_NAMES[code]}{' '}
                <span className="mono" style={{ color: 'var(--muted)' }}>{code.toUpperCase()}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
