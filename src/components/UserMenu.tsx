import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { AuthModal } from './AuthModal';

export function UserMenu({ onOpenSaved }: { onOpenSaved: () => void }) {
  const { user, savedGames, logout } = useAuth();
  const { t } = useLanguage();
  const [authOpen, setAuthOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  if (!user) {
    return (
      <>
        <button type="button" className="glass-btn" onClick={() => setAuthOpen(true)}>
          <span>👤</span>
          <span className="hidden sm:inline">{t('login')}</span>
        </button>
        {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
      </>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        className="glass-btn"
        onClick={() => setMenuOpen((v) => !v)}
        title={user.name}
      >
        <span
          className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold text-white"
          style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-2))' }}
        >
          {user.name[0]?.toUpperCase()}
        </span>
        <span className="hidden md:inline max-w-[100px] truncate">{user.name}</span>
      </button>
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
          <div className="panel absolute right-0 mt-2 z-50 p-2 min-w-[190px] fade-up" style={{ background: 'var(--surface-solid)' }}>
            <div className="px-2 py-1.5 border-b text-xs" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
              {user.email}
            </div>
            <button
              type="button"
              className="w-full text-left px-2 py-2 rounded-lg text-sm hover:opacity-80 transition"
              onClick={() => { setMenuOpen(false); onOpenSaved(); }}
            >
              📚 {t('savedGames')} ({savedGames.length})
            </button>
            <button
              type="button"
              className="w-full text-left px-2 py-2 rounded-lg text-sm hover:opacity-80 transition"
              onClick={() => { setMenuOpen(false); logout(); }}
            >
              🚪 {t('logout')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
