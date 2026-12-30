import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { IconMoon, IconSun } from './Icons';
import type { Language } from '@/types';

const THEME_NAME: Record<Language, { dark: string; light: string }> = {
  ru: { dark: 'Тёмная', light: 'Светлая' },
  en: { dark: 'Dark', light: 'Light' },
  uk: { dark: 'Темна', light: 'Світла' },
  de: { dark: 'Dunkel', light: 'Hell' },
  es: { dark: 'Oscuro', light: 'Claro' },
  fr: { dark: 'Foncé', light: 'Clair' },
};

export function ThemeSwitcher() {
  const { theme, cycleTheme } = useTheme();
  const { language, t } = useLanguage();
  return (
    <button
      type="button"
      className="btn icon"
      onClick={cycleTheme}
      title={`${t('theme')}: ${THEME_NAME[language][theme === 'dark' ? 'dark' : 'light']}`}
      aria-label={t('theme')}
    >
      {theme === 'dark' ? <IconSun /> : <IconMoon />}
    </button>
  );
}
