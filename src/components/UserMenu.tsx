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
        <button type="button" className="btn ghost sm" onClick={() => setAuthOpen(true)}>{t('login')}</button>
        {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
      </>
    );
  }

  return (
    <div className="relative">
      <button type="button" className="btn ghost sm" onClick={() => setMenuOpen((v) => !v)} title={user.name}>
        <span
          className="mono w-5 h-5 inline-flex items-center justify-center text-[11px] font-bold rounded"
          style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          {user.name[0]?.toUpperCase()}
        </span>
        <span className="hidden md:inline max-w-[90px] truncate">{user.name}</span>
      </button>
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
          <div className="card absolute right-0 mt-1.5 z-50 w-[200px] py-1 fade-in" style={{ boxShadow: 'var(--shadow)' }}>
            <div className="px-3 py-2 border-b truncate text-[11px]" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
              {user.email}
            </div>
            <button
              type="button"
              className="w-full text-left px-3 py-2 text-[13px] hover:opacity-80"
              onClick={() => { setMenuOpen(false); onOpenSaved(); }}
            >
              {t('savedGames')} ({savedGames.length})
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 text-[13px] hover:opacity-80"
              onClick={() => { setMenuOpen(false); logout(); }}
            >
              {t('logout')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
