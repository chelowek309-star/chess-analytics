import { Chess } from 'chess.js';
import type { ChessGame, GameResult } from '@/types';
import { detectOpening } from './chessEngine';

export const SAMPLE_PGN = `[Event "Berlin"]
[Site "Berlin GER"]
[Date "1852.??.??"]
[White "Adolf Anderssen"]
[Black "Jean Dufresne"]
[Result "1-0"]
[ECO "C52"]

1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 Ba5 6.d4 exd4 7.O-O d3
8.Qb3 Qf6 9.e5 Qg6 10.Re1 Nge7 11.Ba3 b5 12.Qxb5 Rb8 13.Qa4 Bb6
14.Nbd2 Bb7 15.Ne4 Qf5 16.Bxd3 Qh5 17.Nf6+ gxf6 18.exf6 Rg8 19.Rad1
Qxf3 20.Rxe7+ Nxe7 21.Qxd7+ Kxd7 22.Bf5+ Ke8 23.Bd7+ Kf8 24.Bxe7# 1-0`;

export interface PgnParseResult {
  game?: ChessGame;
  error?: string;
}

export function parsePgn(input: string, id?: string): PgnParseResult {
  const text = input.trim();
  if (!text) return { error: 'empty' };
  const tags: Record<string, string> = {};
  const headerEnd = text.search(/\n\s*\n/);
  const header = headerEnd >= 0 ? text.slice(0, headerEnd) : '';
  const body = headerEnd >= 0 ? text.slice(headerEnd) : text;
  for (const match of header.matchAll(/\[(\w+)\s+"([^"]*)"\]/g)) {
    tags[match[1]] = match[2];
  }
  // Remove comments, variations, NAGs, move numbers, result token
  let clean = body.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  while (clean.includes('(')) clean = clean.replace(/\([^()]*\)/g, ' ');
  clean = clean.replace(/\$\d+/g, ' ').replace(/\d+\.+/g, ' ');
  const tokens = clean.split(/\s+/).filter(Boolean);
  const chess = new Chess();
  const moves: string[] = [];
  for (const token of tokens) {
    if (['1-0', '0-1', '1/2-1/2', '1/2', '*'].includes(token)) continue;
    try {
      const move = chess.move(token);
      moves.push(move.san);
    } catch {
      return { error: `Illegal or unparsable move: ${token}` };
    }
  }
  if (moves.length === 0) return { error: 'No moves found in PGN' };
  const rawResult = tags.Result ?? '*';
  const result: GameResult =
    rawResult === '1/2' ? '1/2-1/2'
      : (['1-0', '0-1', '1/2-1/2'].includes(rawResult) ? rawResult as GameResult : '*');
  const openingInfo = detectOpening(moves);
  const yearMatch = (tags.Date ?? '').match(/^(\d{4})/);
  const game: ChessGame = {
    id: id ?? `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    white: tags.White?.replace(/,/g, ' ') || 'White',
    black: tags.Black?.replace(/,/g, ' ') || 'Black',
    result,
    year: yearMatch ? Number(yearMatch[1]) : new Date().getFullYear(),
    tournament: tags.Event && tags.Event !== '?' ? tags.Event : 'Uploaded PGN',
    opening: openingInfo.name,
    eco: tags.ECO || openingInfo.eco,
    moves,
    userUploaded: true,
    pgn: text,
  };
  return { game };
}

export function gameToPgn(game: ChessGame): string {
  const tags = [
    `[Event "${game.tournament}"]`,
    `[Site "?"]`,
    `[Date "${game.year}.??.??"]`,
    `[White "${game.white.replace(/"/g, '')}"]`,
    `[Black "${game.black.replace(/"/g, '')}"]`,
    `[Result "${game.result}"]`,
    game.eco ? `[ECO "${game.eco}"]` : '',
  ].filter(Boolean).join('\n');
  const lines: string[] = [];
  let line = '';
  game.moves.forEach((san, index) => {
    const token = index % 2 === 0 ? `${Math.floor(index / 2) + 1}. ${san}` : san;
    if ((line + ' ' + token).length > 78) {
      lines.push(line.trim());
      line = token;
    } else {
      line += ` ${token}`;
    }
  });
  lines.push(line.trim(), game.result);
  return `${tags}\n\n${lines.join('\n')}\n`;
}
