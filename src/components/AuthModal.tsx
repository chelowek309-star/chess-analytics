import type React from 'react';
import { useEffect, useState } from 'react';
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

  useEffect(() => {
    document.body.dataset.modalOpen = '1';
    return () => { delete document.body.dataset.modalOpen; };
  }, []);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const err = mode === 'register' ? register(name, email, password) : login(email, password);
    if (err) setError(t(err as Parameters<typeof t>[0]));
    else onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card w-full max-w-md p-6 fade-in" style={{ boxShadow: 'var(--shadow)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5 pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <h2 className="text-xl font-bold">{mode === 'login' ? t('login') : t('register')}</h2>
          <button type="button" className="btn icon" onClick={onClose} aria-label={t('close')}>×</button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          {mode === 'register' && (
            <label className="block text-[13px]">
              <span className="block mb-1" style={{ color: 'var(--muted)' }}>{t('name')}</span>
              <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </label>
          )}
          <label className="block text-[13px]">
            <span className="block mb-1" style={{ color: 'var(--muted)' }}>{t('email')}</span>
            <input className="input-field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={mode === 'login'} />
          </label>
          <label className="block text-[13px]">
            <span className="block mb-1" style={{ color: 'var(--muted)' }}>{t('password')}</span>
            <input className="input-field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <div className="text-[13px] font-semibold" style={{ color: 'var(--q-blunder)' }}>{error}</div>}
          <button type="submit" className="btn primary w-full !py-2.5">
            {mode === 'login' ? t('login') : t('register')}
          </button>
        </form>
        <div className="mt-4 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
          {mode === 'login' ? t('noAccount') : t('hasAccount')}{' '}
          <button
            type="button"
            className="font-bold underline"
            style={{ color: 'var(--text)' }}
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}
          >
            {mode === 'login' ? t('register') : t('login')}
          </button>
        </div>
      </div>
    </div>
  );
}
