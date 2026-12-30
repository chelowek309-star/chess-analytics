import type React from 'react';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Language } from '@/types';
import { translations, type TKey } from '@/i18n/translations';
import { detectLanguage, isLanguage } from '@/i18n/detect';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('chess-analytics-lang');
    if (isLanguage(saved)) return saved;
    const nav = typeof navigator !== 'undefined' ? navigator.languages : undefined;
    return detectLanguage(nav);
  });
  useEffect(() => {
    localStorage.setItem('chess-analytics-lang', language);
    document.documentElement.lang = language;
  }, [language]);
  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage: setLanguageState,
    t: (key) => translations[language][key] ?? translations.en[key] ?? key,
  }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
