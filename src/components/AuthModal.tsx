import type React from 'react';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';

export function AuthModal({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const { register, login } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const err = mode === 'register' ? register(name, email, password) : login(email, password);
    if (err) setError(t(err as Parameters<typeof t>[0]));
    else onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="panel w-full max-w-md p-6 fade-up"
        style={{ background: 'var(--surface-solid)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold accent-text">{mode === 'login' ? t('login') : t('register')}</h2>
          <button type="button" className="glass-btn !px-2.5 !py-1" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          {mode === 'register' && (
            <label className="block text-sm">
              <span className="block mb-1" style={{ color: 'var(--muted)' }}>{t('name')}</span>
              <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </label>
          )}
          <label className="block text-sm">
            <span className="block mb-1" style={{ color: 'var(--muted)' }}>{t('email')}</span>
            <input className="input-field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={mode === 'login'} />
          </label>
          <label className="block text-sm">
            <span className="block mb-1" style={{ color: 'var(--muted)' }}>{t('password')}</span>
            <input className="input-field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <div className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</div>}
          <button type="submit" className="glass-btn primary w-full !py-2.5">
            {mode === 'login' ? t('login') : t('register')}
          </button>
        </form>
        <div className="mt-4 text-center text-xs" style={{ color: 'var(--muted)' }}>
          {mode === 'login' ? t('noAccount') : t('hasAccount')}{' '}
          <button
            type="button"
            className="font-bold underline"
            style={{ color: 'var(--accent)' }}
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}
          >
            {mode === 'login' ? t('register') : t('login')}
          </button>
        </div>
      </div>
    </div>
  );
}
