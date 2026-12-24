import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { IconMoon, IconSun } from './Icons';

export function ThemeSwitcher() {
  const { theme, cycleTheme } = useTheme();
  const { language, t } = useLanguage();
  return (
    <button
      type="button"
      className="btn icon"
      onClick={cycleTheme}
      title={`${t('theme')}: ${language === 'ru' ? (theme === 'dark' ? 'Тёмная' : 'Светлая') : (theme === 'dark' ? 'Dark' : 'Light')}`}
      aria-label={t('theme')}
    >
      {theme === 'dark' ? <IconSun /> : <IconMoon />}
    </button>
  );
}
