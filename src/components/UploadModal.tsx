import { useRef, useState } from 'react';
import type { ChessGame } from '@/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { parsePgn, SAMPLE_PGN } from '@/utils/pgnParser';

interface UploadModalProps {
  onClose: () => void;
  onAnalyze: (game: ChessGame) => void;
}

export function UploadModal({ onClose, onAnalyze }: UploadModalProps) {
  const { t } = useLanguage();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setText(await file.text());
    setError(null);
  };

  const submit = () => {
    const parsed = parsePgn(text);
    if (!parsed.game) {
      setError(`${t('invalidPgn')}: ${parsed.error ?? ''}`);
      return;
    }
    onAnalyze(parsed.game);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="panel w-full max-w-2xl p-6 fade-up max-h-[90vh] overflow-y-auto"
        style={{ background: 'var(--surface-solid)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold accent-text">{t('uploadTitle')}</h2>
          <button type="button" className="glass-btn !px-2.5 !py-1" onClick={onClose}>✕</button>
        </div>
        <label className="block text-sm mb-2">
          <span className="block mb-1 font-semibold" style={{ color: 'var(--muted)' }}>{t('pgnLabel')}</span>
          <textarea
            className="input-field font-mono text-xs leading-relaxed"
            rows={12}
            value={text}
            onChange={(e) => { setText(e.target.value); setError(null); }}
            placeholder={t('pgnPlaceholder')}
          />
        </label>
        {error && <div className="text-sm font-semibold mb-3" style={{ color: 'var(--danger)' }}>{error}</div>}
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <input
            ref={fileRef}
            type="file"
            accept=".pgn,text/plain"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <button type="button" className="glass-btn" onClick={() => fileRef.current?.click()}>📂 {t('chooseFile')}</button>
          <button type="button" className="glass-btn" onClick={() => { setText(SAMPLE_PGN); setError(null); }}>✨ {t('loadExample')}</button>
          <div className="flex-1" />
          <button type="button" className="glass-btn" onClick={onClose}>{t('cancel')}</button>
          <button type="button" className="glass-btn primary" onClick={submit}>♟ {t('analyze')}</button>
        </div>
      </div>
    </div>
  );
}
