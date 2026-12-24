import { useLanguage } from '@/contexts/LanguageContext';

export function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();
  return (
    <div className="flex rounded-lg border p-0.5" style={{ borderColor: 'var(--border)', background: 'var(--bg-2)' }}>
      {(['ru', 'en'] as const).map((lang) => (
        <button
          key={lang}
          type="button"
          onClick={() => setLanguage(lang)}
          className="px-2 py-1 text-xs font-bold rounded-md transition"
          style={{
            background: language === lang ? 'var(--accent-soft)' : 'transparent',
            color: language === lang ? 'var(--accent)' : 'var(--muted)',
          }}
          aria-label={lang.toUpperCase()}
        >
          {lang.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
