import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ThemeName } from '@/types';

interface ThemeMeta {
  id: ThemeName;
  labelRu: string;
  labelEn: string;
}

export const THEMES: ThemeMeta[] = [
  { id: 'dark', labelRu: 'Тёмная', labelEn: 'Dark' },
  { id: 'light', labelRu: 'Светлая', labelEn: 'Light' },
];

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeName>(() => {
    const saved = localStorage.getItem('chess-analytics-theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('chess-analytics-theme', theme);
  }, [theme]);
  const value = useMemo<ThemeContextValue>(() => ({
    theme,
    setTheme,
    cycleTheme: () => setTheme((current) => (current === 'dark' ? 'light' : 'dark')),
  }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
