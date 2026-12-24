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
        className="card w-full max-w-2xl p-6 fade-in max-h-[90vh] overflow-y-auto"
        style={{ boxShadow: 'var(--shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4 pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <h2 className="text-xl font-bold">{t('uploadTitle')}</h2>
          <button type="button" className="btn icon" onClick={onClose} aria-label={t('close')}>×</button>
        </div>
        <label className="block text-[13px] mb-2">
          <span className="block mb-1 font-semibold" style={{ color: 'var(--muted)' }}>{t('pgnLabel')}</span>
          <textarea
            className="input-field mono text-xs leading-relaxed"
            rows={12}
            value={text}
            onChange={(e) => { setText(e.target.value); setError(null); }}
            placeholder={t('pgnPlaceholder')}
          />
        </label>
        {error && <div className="text-[13px] font-semibold mb-3" style={{ color: 'var(--q-blunder)' }}>{error}</div>}
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <input
            ref={fileRef}
            type="file"
            accept=".pgn,text/plain"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>{t('chooseFile')}</button>
          <button type="button" className="btn ghost" onClick={() => { setText(SAMPLE_PGN); setError(null); }}>{t('loadExample')}</button>
          <div className="flex-1" />
          <button type="button" className="btn ghost" onClick={onClose}>{t('cancel')}</button>
          <button type="button" className="btn primary" onClick={submit}>{t('analyze')}</button>
        </div>
      </div>
    </div>
  );
}
