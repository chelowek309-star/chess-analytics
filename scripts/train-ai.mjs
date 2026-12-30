import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { Chess } from 'chess.js';
import { gunzipSync, gzipSync } from 'fflate';

const root = process.cwd();
const outArgIndex = process.argv.indexOf('--out');
const outPath = outArgIndex >= 0 ? process.argv[outArgIndex + 1] : path.join(root, 'src/ai/trainedKnowledge.ts');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-train-ai-'));
const entry = path.join(tmp, 'entry.ts');
fs.writeFileSync(entry, [
  `export { ALL_GAMES } from '${path.resolve('src/data/games.ts')}';`,
  `export { assessPosition } from '${path.resolve('src/ai/evaluation.ts')}';`,
].join('\n'));
const bundle = path.join(tmp, 'bundle.mjs');
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: bundle, logLevel: 'silent' });
const runtime = await import(`file://${bundle}?t=${Date.now()}`);

function decodeCompressedGames() {
  const text = fs.readFileSync(path.join(root, 'src/data/compressedGames.ts'), 'utf8');
  const match = text.match(/DB_BASE64 = "([^"]+)"/);
  if (!match) throw new Error('DB_BASE64 not found in compressedGames.ts');
  const bytes = Uint8Array.from(Buffer.from(match[1], 'base64'));
  const json = new TextDecoder().decode(gunzipSync(bytes));
  return json.split('\n').filter(Boolean).map((line) => {
    const r = JSON.parse(line);
    return {
      id: r.id, white: r.w, black: r.b, result: r.r, year: r.y,
      tournament: r.t, opening: r.o, eco: r.e, moves: r.m.split(' ').filter(Boolean),
    };
  });
}

const games = [
  ...runtime.ALL_GAMES.map((g) => ({ ...g, source: 'seed' })),
  ...decodeCompressedGames().map((g) => ({ ...g, source: 'compressed' })),
];

const normalizeName = (name) => String(name || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ')
  .replace(/\s+/g, ' ').trim();

const outcomeWhite = (result) => result === '1-0' ? 1 : result === '0-1' ? 0 : result === '1/2-1/2' ? 0.5 : null;
const positionKey = (fen) => fen.split(' ').slice(0, 3).join(' ');
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const round3 = (value) => Math.round(value * 1000) / 1000;

const book = new Map(); // key -> Map san -> {count, score}
const players = new Map();
const calibration = new Map();
const patterns = {
  moves: 0,
  captures: 0,
  checks: 0,
  castles: 0,
  hangingAfterMove: 0,
  hangingByPhase: {
    opening: { total: 0, hanging: 0 },
    middlegame: { total: 0, hanging: 0 },
    endgame: { total: 0, hanging: 0 },
  },
  castlePlies: [],
  validGames: 0,
  invalidGames: 0,
};

const surnameGroups = new Map(); // surname -> Map(normalized full name -> appearances)
for (const game of games) {
  for (const rawName of [game.white, game.black]) {
    const normalized = normalizeName(rawName);
    const tokens = normalized.split(' ').filter(Boolean);
    if (tokens.length > 1) {
      const surname = tokens[tokens.length - 1];
      if (!surnameGroups.has(surname)) surnameGroups.set(surname, new Map());
      const group = surnameGroups.get(surname);
      group.set(normalized, (group.get(normalized) || 0) + 1);
    }
  }
}
function pickDominant(candidates, threshold) {
  if (!candidates.length) return null;
  const total = candidates.reduce((sum, [, count]) => sum + count, 0);
  const sorted = [...candidates].sort((a, b) => b[1] - a[1]);
  return sorted[0][1] / total >= threshold ? sorted[0][0] : null;
}
function canonicalPlayerKey(name) {
  const normalized = normalizeName(name);
  const tokens = normalized.split(' ').filter(Boolean);
  if (!tokens.length) return normalized;
  const surname = tokens[tokens.length - 1];
  const group = [...(surnameGroups.get(surname) || [])];
  if (tokens.length === 1) {
    if (group.length === 1) return group[0][0];
    return pickDominant(group, 0.7) ?? normalized;
  }
  if (tokens[0].length <= 2) {
    // Initialised record, e.g. "G Kasparov" / "M Tal": resolve to a full name
    // with the same surname and initial when unambiguous (or clearly dominant).
    const full = group.filter(([candidate]) => {
      const first = candidate.split(' ')[0];
      return first.length > 2 && first[0] === tokens[0][0];
    });
    if (full.length === 1) return full[0][0];
    return pickDominant(full, 0.75) ?? normalized;
  }
  return normalized;
}

const MINOR_START = {
  w: new Set(['b1', 'c1', 'f1', 'g1']),
  b: new Set(['b8', 'c8', 'f8', 'g8']),
};
function developedMinors(chess, color) {
  let count = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color && (sq.type === 'n' || sq.type === 'b') && !MINOR_START[color].has(sq.square)) count++;
    }
  }
  return count;
}

function playerRecord(name) {
  const key = canonicalPlayerKey(name);
  if (!players.has(key)) {
    players.set(key, {
      key, names: new Map(), games: 0, wins: 0, draws: 0, losses: 0,
      whiteGames: 0, whiteScore: 0, blackGames: 0, blackScore: 0,
      plies: 0, moves: 0, captures: 0, checks: 0, castles: 0, castlePlies: [],
      developedBy12Sum: 0, developedSamples: 0, earlyMoves: 0, hanging: 0, endgames: 0,
      openings: new Map(),
    });
  }
  const rec = players.get(key);
  rec.names.set(name, (rec.names.get(name) || 0) + 1);
  return rec;
}

function phaseOfPly(ply) {
  return ply < 20 ? 'opening' : ply < 70 ? 'middlegame' : 'endgame';
}

for (const game of games) {
  const scoreWhite = outcomeWhite(game.result);
  const chess = new Chess(game.initialFen || undefined);
  const white = playerRecord(game.white);
  const black = playerRecord(game.black);
  for (const rec of [white, black]) {
    rec.games++;
    rec.plies += game.moves.length;
    if (game.moves.length >= 70) rec.endgames++;
    if (game.opening) rec.openings.set(game.opening, (rec.openings.get(game.opening) || 0) + 1);
  }
  if (scoreWhite === 1) { white.wins++; black.losses++; }
  else if (scoreWhite === 0) { black.wins++; white.losses++; }
  else if (scoreWhite === 0.5) { white.draws++; black.draws++; }
  white.whiteGames++; white.whiteScore += scoreWhite ?? 0.5;
  black.blackGames++; black.blackScore += scoreWhite === null ? 0.5 : 1 - scoreWhite;

  let valid = true;
  for (let ply = 0; ply < game.moves.length; ply++) {
    const beforeFen = chess.fen();
    const mover = chess.turn();
    let move;
    try {
      move = chess.move(game.moves[ply]);
    } catch {
      valid = false;
      break;
    }
    const moverRec = mover === 'w' ? white : black;
    const enemy = mover === 'w' ? 'b' : 'w';
    patterns.moves++;
    moverRec.moves++;
    if (move.captured) { patterns.captures++; moverRec.captures++; }
    if (/[+#]$/.test(move.san)) { patterns.checks++; moverRec.checks++; }
    if (move.san.startsWith('O-O')) {
      patterns.castles++; moverRec.castles++; moverRec.castlePlies.push(ply + 1); patterns.castlePlies.push(ply + 1);
    }
    if (ply < 12) moverRec.earlyMoves++;

    let hanging = false;
    if (move.piece !== 'k') {
      const target = move.to;
      const attackers = chess.attackers(target, enemy).length;
      const defenders = chess.attackers(target, mover).length;
      hanging = attackers > 0 && attackers > defenders;
    }
    const phase = phaseOfPly(ply);
    patterns.hangingByPhase[phase].total++;
    if (hanging) {
      patterns.hangingAfterMove++;
      patterns.hangingByPhase[phase].hanging++;
      moverRec.hanging++;
    }

    if (ply === 11) {
      // Distinct minor pieces developed by both sides after 12 plies (0-2 normally).
      for (const [rec, color] of [[white, 'w'], [black, 'b']]) {
        rec.developedBy12Sum += developedMinors(chess, color);
        rec.developedSamples++;
      }
    }

    if (ply < 20 && scoreWhite !== null) {
      const key = positionKey(beforeFen);
      if (!book.has(key)) book.set(key, new Map());
      const entries = book.get(key);
      const scoreForMover = mover === 'w' ? scoreWhite : 1 - scoreWhite;
      const cur = entries.get(move.san) || { count: 0, score: 0 };
      cur.count++;
      cur.score += scoreForMover;
      entries.set(move.san, cur);
    }

    if (scoreWhite !== null && (ply === 15 || ply === 31 || ply === 47)) {
      try {
        const assessed = runtime.assessPosition(chess.fen(), ply + 1);
        const bucketCp = clamp(Math.round(assessed.scoreCp / 100) * 100, -900, 900);
        const cur = calibration.get(bucketCp) || { bucketCp, games: 0, outcome: 0, scoreSum: 0 };
        cur.games++;
        cur.outcome += scoreWhite;
        cur.scoreSum += assessed.scoreCp;
        calibration.set(bucketCp, cur);
      } catch {
        // Skip malformed checkpoint positions; training remains deterministic for valid FENs.
      }
    }
  }
  if (valid) patterns.validGames++; else patterns.invalidGames++;
}

patterns.castlePlies = patterns.castlePlies.slice(0, 100000);
const avg = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;

const openingBook = {};
let bookPositions = 0;
let bookMoves = 0;
for (const [key, entries] of book.entries()) {
  const total = [...entries.values()].reduce((sum, e) => sum + e.count, 0);
  if (total < 2) continue; // Pass-1 benchmark: >=2 beats >=3 on held-out coverage/top5
  const top = [...entries.entries()]
    .map(([san, e]) => [san, e.count, Math.round((e.score / e.count) * 1000)])
    .sort((a, b) => b[1] - a[1] || b[2] - a[2])
    .slice(0, 5);
  openingBook[key] = [total, top];
  bookPositions++;
  bookMoves += top.length;
}

const profileList = {};
for (const rec of players.values()) {
  if (rec.games < 4) continue;
  const displayName = [...rec.names.entries()].sort((a, b) => b[1] - a[1])[0][0];
  profileList[rec.key] = {
    name: displayName,
    games: rec.games, wins: rec.wins, draws: rec.draws, losses: rec.losses,
    whiteGames: rec.whiteGames, whiteScore: round3(rec.whiteScore / Math.max(1, rec.whiteGames)),
    blackGames: rec.blackGames, blackScore: round3(rec.blackScore / Math.max(1, rec.blackGames)),
    avgPly: Math.round(rec.plies / rec.games),
    captureRate: round3(rec.captures / Math.max(1, rec.moves)),
    checkRate: round3(rec.checks / Math.max(1, rec.moves)),
    castleRate: round3(rec.castles / Math.max(1, rec.games)),
    avgCastlePly: (() => { const v = avg(rec.castlePlies); return v === null ? null : Math.round(v * 10) / 10; })(),
    avgDevelopedBy12: round3(rec.developedBy12Sum / Math.max(1, rec.developedSamples)),
    developmentShare: round3((rec.developedBy12Sum / Math.max(1, rec.developedSamples)) / 4),
    hangingRate: round3(rec.hanging / Math.max(1, rec.moves)),
    endgameRate: round3(rec.endgames / rec.games),
    topOpenings: [...rec.openings.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => [name, count]),
  };
}

const calibrationList = [...calibration.values()]
  .filter((b) => b.games >= 10)
  .sort((a, b) => a.bucketCp - b.bucketCp)
  .map((b) => ({
    bucketCp: b.bucketCp,
    meanCp: Math.round(b.scoreSum / b.games),
    games: b.games,
    expectedScore: round3(b.outcome / b.games),
  }));

const knowledge = {
  version: 1,
  sourceGames: games.length,
  validGames: patterns.validGames,
  invalidGames: patterns.invalidGames,
  movesAnalyzed: patterns.moves,
  openingBook,
  players: profileList,
  calibration: calibrationList,
  patterns: {
    moves: patterns.moves,
    captures: patterns.captures,
    checks: patterns.checks,
    castles: patterns.castles,
    castlingRate: round3(patterns.castles / Math.max(1, patterns.validGames * 2)),
    avgCastlePly: (() => { const v = avg(patterns.castlePlies); return v === null ? null : Math.round(v * 10) / 10; })(),
    hangingAfterMove: patterns.hangingAfterMove,
    hangingRate: round3(patterns.hangingAfterMove / Math.max(1, patterns.moves)),
    hangingByPhase: Object.fromEntries(Object.entries(patterns.hangingByPhase).map(([phase, v]) => [
      phase, { total: v.total, hanging: v.hanging, rate: round3(v.hanging / Math.max(1, v.total)) },
    ])),
  },
};

const rawJson = JSON.stringify(knowledge);
const gz = gzipSync(Buffer.from(rawJson, 'utf8'), { level: 9 });
const b64 = Buffer.from(gz).toString('base64');
const out = `// Deterministic knowledge trained offline from the real-game catalog by scripts/train-ai.mjs.\n` +
  `// Contains an opening book, player profiles and empirical outcome calibration; no external data is loaded at runtime.\n` +
  `export const TRAINED_GAMES = ${knowledge.sourceGames};\n` +
  `export const TRAINED_MOVES = ${knowledge.movesAnalyzed};\n` +
  `export const TRAINED_B64 = ${JSON.stringify(b64)};\n`;
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, out);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(JSON.stringify({
  games: knowledge.sourceGames,
  validGames: knowledge.validGames,
  invalidGames: knowledge.invalidGames,
  moves: knowledge.movesAnalyzed,
  bookPositions,
  bookMoves,
  players: Object.keys(profileList).length,
  calibrationBuckets: calibrationList.length,
  rawKB: Math.round(rawJson.length / 1024),
  gzipKB: Math.round(gz.length / 1024),
  base64KB: Math.round(b64.length / 1024),
  out: path.relative(root, outPath),
}, null, 2));
