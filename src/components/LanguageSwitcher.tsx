import { useLanguage } from '@/contexts/LanguageContext';

export function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();
  return (
    <button
      type="button"
      className="btn sm mono"
      onClick={() => setLanguage(language === 'ru' ? 'en' : 'ru')}
      title="Language / Язык"
    >
      {language.toUpperCase()}
    </button>
  );
}
