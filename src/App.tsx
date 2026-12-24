import { useMemo, useState } from 'react';
import type { ChessGame } from '@/types';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CATALOG_ENTRIES, getGameById, toCatalogEntry } from '@/data/games';
import { Particles } from '@/components/Particles';
import { Header } from '@/components/Header';
import { GameAnalysis } from '@/components/GameAnalysis';
import { CatalogModal } from '@/components/CatalogModal';
import { UploadModal } from '@/components/UploadModal';

function Workspace() {
  const { savedGames } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>('curated-4');
  const [sessionGames, setSessionGames] = useState<ChessGame[]>([]);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogSavedOnly, setCatalogSavedOnly] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  const entries = useMemo(() => {
    const customMap = new Map([...savedGames, ...sessionGames].map((g) => [g.id, toCatalogEntry(g)]));
    const customEntries = Array.from(customMap.values());
    const seen = new Set(customEntries.map((e) => e.id));
    return [...customEntries, ...CATALOG_ENTRIES.filter((e) => !seen.has(e.id))];
  }, [savedGames, sessionGames]);

  const game: ChessGame | null = useMemo(() => {
    if (!selectedId) return null;
    const custom = [...savedGames, ...sessionGames].find((g) => g.id === selectedId);
    return custom ?? getGameById(selectedId) ?? null;
  }, [selectedId, savedGames, sessionGames]);

  const handleAnalyzeUpload = (uploaded: ChessGame) => {
    setSessionGames((prev) => [uploaded, ...prev.filter((g) => g.id !== uploaded.id)]);
    setSelectedId(uploaded.id);
    setCatalogSavedOnly(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Particles />
      <Header
        onOpenCatalog={() => { setCatalogSavedOnly(false); setCatalogOpen(true); }}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenSaved={() => { setCatalogSavedOnly(true); setCatalogOpen(true); }}
      />
      <GameAnalysis
        game={game}
        onOpenCatalog={() => { setCatalogSavedOnly(false); setCatalogOpen(true); }}
        onOpenUpload={() => setUploadOpen(true)}
      />
      {catalogOpen && (
        <CatalogModal
          entries={entries}
          initialSavedOnly={catalogSavedOnly}
          savedIds={new Set(savedGames.map((g) => g.id))}
          onClose={() => setCatalogOpen(false)}
          onSelect={(id) => setSelectedId(id)}
        />
      )}
      {uploadOpen && (
        <UploadModal onClose={() => setUploadOpen(false)} onAnalyze={handleAnalyzeUpload} />
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <AuthProvider>
          <Workspace />
        </AuthProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}
