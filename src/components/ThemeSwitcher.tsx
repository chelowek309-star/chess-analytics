import { useState } from 'react';
import { THEMES, useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  return (
    <div className="relative">
      <button
        type="button"
        className="glass-btn !px-2.5"
        onClick={() => setOpen((v) => !v)}
        title={language === 'ru' ? 'Тема оформления' : 'Color theme'}
        aria-label="Theme"
      >
        <span>{current.icon}</span>
        <span className="hidden sm:inline text-xs">{language === 'ru' ? current.labelRu : current.labelEn}</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className="panel absolute right-0 mt-2 z-50 p-1.5 min-w-[160px] fade-up"
            style={{ background: 'var(--surface-solid)' }}
          >
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => { setTheme(t.id); setOpen(false); }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-sm transition"
                style={{
                  background: t.id === theme ? 'var(--accent-soft)' : 'transparent',
                  color: t.id === theme ? 'var(--accent)' : 'var(--text)',
                }}
              >
                <span>{t.icon}</span>
                <span>{language === 'ru' ? t.labelRu : t.labelEn}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
