import { Chess, type Square } from 'chess.js';

export const PIECE_CP: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

export interface CaptureIdea {
  from: Square;
  to: Square;
  attacker: string;
  victim: string;
  see: number; // centipawns, positive = winning capture for side to move
}

function flip(color: 'w' | 'b'): 'w' | 'b' {
  return color === 'w' ? 'b' : 'w';
}

/** Standard recursive Static Exchange Evaluation (negamax over capture sequences). */
function seeAfter(board: Chess, to: Square, side: 'w' | 'b', depth = 0): number {
  if (depth > 10) return 0;
  const attackers = board.attackers(to, side)
    .filter((sq) => board.get(sq)?.type !== 'k')
    .sort((a, b) => (PIECE_CP[board.get(a)!.type] ?? 0) - (PIECE_CP[board.get(b)!.type] ?? 0));
  for (const from of attackers) {
    const piece = board.get(from);
    if (!piece) continue;
    const next = new Chess(board.fen());
    try { next.move({ from, to }); } catch { continue; }
    const value = PIECE_CP[piece.type] ?? 0;
    const reply = seeAfter(next, to, flip(side), depth + 1);
    return Math.max(value - reply, 0);
  }
  return 0;
}

/** Net material outcome of a capture, considering the full exchange sequence. */
export function seeCapture(chess: Chess, from: Square, to: Square): number {
  const attacker = chess.get(from);
  const victim = chess.get(to);
  if (!attacker || !victim || attacker.color === victim.color) return 0;
  const next = new Chess(chess.fen());
  try { next.move({ from, to }); } catch { return 0; }
  return (PIECE_CP[victim.type] ?? 0) - seeAfter(next, to, flip(attacker.color));
}

/** All legal captures for a side, ranked by SEE outcome. */
export function captureIdeas(chess: Chess, color: 'w' | 'b', limit = 10): CaptureIdea[] {
  const moves = chess.moves({ verbose: true }).filter((m) => m.color === color && m.captured);
  const ideas: CaptureIdea[] = [];
  for (const m of moves) {
    ideas.push({
      from: m.from,
      to: m.to,
      attacker: m.piece,
      victim: m.captured!,
      see: seeCapture(chess, m.from, m.to),
    });
  }
  ideas.sort((a, b) => b.see - a.see);
  return ideas.slice(0, limit);
}

/** Best (highest SEE) and worst (most negative SEE) captures available to a side. */
export function captureSummary(chess: Chess, color: 'w' | 'b') {
  const ideas = captureIdeas(chess, color, 64);
  const winning = ideas.filter((c) => c.see >= 80);
  const losing = ideas.filter((c) => c.see <= -80).sort((a, b) => a.see - b.see);
  return { winning, losing, total: ideas.length };
}
