import { useEffect, useMemo, useState } from 'react';
import type { ChessGame } from '@/types';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CATALOG_ENTRIES, getGameById, toCatalogEntry } from '@/data/games';
import { COMPRESSED_ENTRIES, getCompressedGame } from '@/data/compressedDb';
import { Header } from '@/components/Header';
import { GameAnalysis } from '@/components/GameAnalysis';
import { CatalogModal } from '@/components/CatalogModal';
import { UploadModal } from '@/components/UploadModal';
import { BoardEditor } from '@/components/BoardEditor';

function Workspace() {
  const { savedGames } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>('curated-4');
  const [compressedGame, setCompressedGame] = useState<ChessGame | null>(null);
  const [sessionGames, setSessionGames] = useState<ChessGame[]>([]);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogTab, setCatalogTab] = useState<'all' | 'saved'>('all');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    if (catalogOpen || uploadOpen) document.body.dataset.modalOpen = '1';
    else delete document.body.dataset.modalOpen;
    return () => { delete document.body.dataset.modalOpen; };
  }, [catalogOpen, uploadOpen, editorOpen]);

  const savedIds = useMemo(() => new Set(savedGames.map((g) => g.id)), [savedGames]);

  const entries = useMemo(() => {
    const customMap = new Map([...savedGames, ...sessionGames].map((g) => [g.id, toCatalogEntry(g)]));
    const customEntries = Array.from(customMap.values());
    const seen = new Set(customEntries.map((e) => e.id));
    return [...customEntries, ...COMPRESSED_ENTRIES, ...CATALOG_ENTRIES.filter((e) => !seen.has(e.id))];
  }, [savedGames, sessionGames]);

  const game: ChessGame | null = useMemo(() => {
    if (selectedId?.startsWith('db-')) return compressedGame;
    if (!selectedId) return null;
    const custom = [...savedGames, ...sessionGames].find((g) => g.id === selectedId);
    return custom ?? getGameById(selectedId) ?? null;
  }, [selectedId, savedGames, sessionGames, compressedGame]);

  const selectGame = (id: string) => {
    setSelectedId(id);
    if (id.startsWith('db-')) {
      void getCompressedGame(id).then((g) => setCompressedGame(g ?? null));
    }
  };

  const handleAnalyzeUpload = (uploaded: ChessGame) => {
    setSessionGames((prev) => [uploaded, ...prev.filter((g) => g.id !== uploaded.id)]);
    setSelectedId(uploaded.id);
    setCatalogTab('all');
  };

  const handleAnalyzeFen = (fen: string) => {
    const custom: ChessGame = {
      id: `fen-${Date.now()}`,
      white: 'White', black: 'Black', result: '*',
      year: new Date().getFullYear(), tournament: 'FEN',
      opening: 'Custom position', moves: [], initialFen: fen,
    };
    setSessionGames((prev) => [custom, ...prev]);
    setSelectedId(custom.id);
  };

  const openCatalog = (tab: 'all' | 'saved' = 'all') => {
    setCatalogTab(tab);
    setCatalogOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        onOpenCatalog={() => openCatalog('all')}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenSaved={() => openCatalog('saved')}
        onOpenEditor={() => setEditorOpen(true)}
      />
      <GameAnalysis
        game={game}
        onOpenCatalog={() => openCatalog('all')}
        onOpenUpload={() => setUploadOpen(true)}
      />
      {catalogOpen && (
        <CatalogModal
          entries={entries}
          initialTab={catalogTab}
          savedIds={savedIds}
          selectedId={selectedId}
          onClose={() => setCatalogOpen(false)}
          onSelect={selectGame}
        />
      )}
      {uploadOpen && (
        <UploadModal onClose={() => setUploadOpen(false)} onAnalyze={handleAnalyzeUpload} />
      )}
      {editorOpen && (
        <BoardEditor
          initialFen={game?.initialFen}
          onClose={() => setEditorOpen(false)}
          onAnalyze={handleAnalyzeFen}
        />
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
