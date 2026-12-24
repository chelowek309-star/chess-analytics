import type React from 'react';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ThemeName } from '@/types';

interface ThemeMeta {
  id: ThemeName;
  labelRu: string;
  labelEn: string;
  icon: string;
}

export const THEMES: ThemeMeta[] = [
  { id: 'neon-dark', labelRu: 'Неон Dark', labelEn: 'Neon Dark', icon: '⚡' },
  { id: 'neon-light', labelRu: 'Неон Light', labelEn: 'Neon Light', icon: '⚡' },
  { id: 'club-dark', labelRu: 'Клуб Dark', labelEn: 'Club Dark', icon: '♜' },
  { id: 'club-light', labelRu: 'Клуб Light', labelEn: 'Club Light', icon: '♜' },
];

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeName>(() => {
    const saved = localStorage.getItem('chess-analytics-theme') as ThemeName | null;
    return saved && THEMES.some((t) => t.id === saved) ? saved : 'neon-dark';
  });
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('chess-analytics-theme', theme);
  }, [theme]);
  const value = useMemo<ThemeContextValue>(() => ({
    theme,
    setTheme,
    cycleTheme: () => setTheme((current) => THEMES[(THEMES.findIndex((t) => t.id === current) + 1) % THEMES.length].id),
  }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
