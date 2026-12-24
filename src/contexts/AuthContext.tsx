import type React from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ChessGame, UserAccount } from '@/types';

interface AuthContextValue {
  user: UserAccount | null;
  savedGames: ChessGame[];
  register: (name: string, email: string, password: string) => string | null;
  login: (email: string, password: string) => string | null;
  logout: () => void;
  saveGame: (game: ChessGame) => void;
  deleteGame: (id: string) => void;
  isSaved: (id: string) => boolean;
}

const USERS_KEY = 'chess-analytics-users';
const SESSION_KEY = 'chess-analytics-session';
const gamesKey = (userId: string) => `chess-analytics-games:${userId}`;

function hashPassword(password: string): string {
  let h1 = 0xdeadbeef ^ password.length;
  let h2 = 0x41c6ce57 ^ password.length;
  for (let i = 0; i < password.length; i++) {
    const ch = password.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

function readUsers(): UserAccount[] {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]'); } catch { return []; }
}

function readSavedGames(userId: string): ChessGame[] {
  try { return JSON.parse(localStorage.getItem(gamesKey(userId)) ?? '[]'); } catch { return []; }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(() => {
    const id = localStorage.getItem(SESSION_KEY);
    if (!id) return null;
    return readUsers().find((u) => u.id === id) ?? null;
  });
  const [savedGames, setSavedGames] = useState<ChessGame[]>(() =>
    user ? readSavedGames(user.id) : [],
  );

  useEffect(() => {
    if (user) localStorage.setItem(SESSION_KEY, user.id);
    else localStorage.removeItem(SESSION_KEY);
    setSavedGames(user ? readSavedGames(user.id) : []);
  }, [user]);

  const register = useCallback((name: string, email: string, password: string): string | null => {
    const normalized = email.trim().toLowerCase();
    if (!name.trim() || !normalized || !password) return 'fillFields';
    if (password.length < 6) return 'shortPassword';
    const users = readUsers();
    if (users.some((u) => u.email === normalized)) return 'emailExists';
    const account: UserAccount = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim(),
      email: normalized,
      passwordHash: hashPassword(password),
      createdAt: Date.now(),
    };
    localStorage.setItem(USERS_KEY, JSON.stringify([...users, account]));
    setUser(account);
    return null;
  }, []);

  const login = useCallback((email: string, password: string): string | null => {
    const normalized = email.trim().toLowerCase();
    const account = readUsers().find((u) => u.email === normalized && u.passwordHash === hashPassword(password));
    if (!account) return 'wrongCredentials';
    setUser(account);
    return null;
  }, []);

  const logout = useCallback(() => setUser(null), []);

  const saveGame = useCallback((game: ChessGame) => {
    if (!user) return;
    const current = readSavedGames(user.id);
    if (current.some((g) => g.id === game.id)) return;
    const next = [game, ...current];
    localStorage.setItem(gamesKey(user.id), JSON.stringify(next));
    setSavedGames(next);
  }, [user]);

  const deleteGame = useCallback((id: string) => {
    if (!user) return;
    const next = readSavedGames(user.id).filter((g) => g.id !== id);
    localStorage.setItem(gamesKey(user.id), JSON.stringify(next));
    setSavedGames(next);
  }, [user]);

  const isSaved = useCallback((id: string) => savedGames.some((g) => g.id === id), [savedGames]);

  const value = useMemo<AuthContextValue>(() => ({
    user, savedGames, register, login, logout, saveGame, deleteGame, isSaved,
  }), [user, savedGames, register, login, logout, saveGame, deleteGame, isSaved]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
