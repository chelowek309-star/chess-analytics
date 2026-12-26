import { gunzipSync } from 'fflate';
import type { CatalogEntry, ChessGame, GameResult } from '@/types';
import { DB_BASE64, DB_INDEX } from './compressedGames';

interface CompressedRecord {
  id: string;
  w: string;
  b: string;
  r: GameResult;
  y: number;
  t: string;
  o: string;
  e: string;
  m: string;
  c: Record<number, string>;
}

export const COMPRESSED_COUNT = DB_INDEX.length;

/** Lightweight catalog metadata; moves and comments stay compressed until a game is opened. */
export const COMPRESSED_ENTRIES: CatalogEntry[] = DB_INDEX.map(
  ([id, white, black, result, year, tournament, opening, eco, plyCount]) => ({
    id, white, black, result, year, tournament, opening, eco, plyCount, curated: true,
  }),
);

let cache: Promise<Map<string, CompressedRecord>> | null = null;

function decodeAll(): Promise<Map<string, CompressedRecord>> {
  if (cache) return cache;
  cache = new Promise((resolve, reject) => {
    try {
      const bin = atob(DB_BASE64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const json = new TextDecoder().decode(gunzipSync(bytes));
      const map = new Map<string, CompressedRecord>();
      for (const line of json.split('\n')) {
        if (!line) continue;
        const rec = JSON.parse(line) as CompressedRecord;
        map.set(rec.id, rec);
      }
      resolve(map);
    } catch (err) {
      cache = null;
      reject(err);
    }
  });
  return cache;
}

export async function getCompressedGame(id: string): Promise<ChessGame | undefined> {
  const map = await decodeAll();
  const rec = map.get(id);
  if (!rec) return undefined;
  return {
    id: rec.id,
    white: rec.w,
    black: rec.b,
    result: rec.r,
    year: rec.y,
    tournament: rec.t,
    opening: rec.o,
    eco: rec.e,
    moves: rec.m.split(' ').filter(Boolean),
    comments: rec.c,
    curated: true,
  };
}
