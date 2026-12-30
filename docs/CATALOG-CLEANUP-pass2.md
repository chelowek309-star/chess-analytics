# Catalog Cleanup — Pass 2 (dedup & normalization)

Input state (Pass 1 audit): 8 424 real games with 180 identical-move phantom
copies, 59 truncated games, 9 strict-prefix copies, 952 `Uncommon Opening`
labels, 5 Kasparov name forms and junk ` Rus` names. All changes below are
reproducible: `scripts/catalog-cleanup.mjs` rebuilds the compressed archive
deterministically; `node scripts/catalog-audit.mjs` is the gate.

## What was removed

Compressed archive (7 513 → **7 270**):
- 178 compressed twins of seed games (identical move lists; seeds kept — their comments are richer in 179/179 cases; one further twin was removed as short);
- 54 truncated games (< 16 plies, all ending mid-play);
- 9 strict-prefix copies (e.g. `db-906` = first 33 plies of the Immortal Game);
- 2 corrupt records (`db-20`, `db-21`: fake year 1900 + ECO `?`).

Seed files (911 → **900** entries deleted from `realGames.ts` / `historicalGames.ts` / `archiveGames.ts`):
- 5 truncated shorts (`real-252`, `hist-52`, `hist-73`, `hist-89`, `arch-1`);
- 4 prefix-shorter copies (`real-397`, `real-467`, `real-11`, `real-349`);
- 1 near-identical shorter recording (`real-422`, Kasparov–Short 1988; kept `real-415`);
- 1 curated/historical identical pair (`hist-125` duplicate of `curated-26`).

Kept on purpose: 114 divergent soft-fingerprint groups (263 games) — same
players/year/opening but different continuations; not provably the same game.

## Normalization

- **Player names**: new single source of truth `src/data/playerNames.ts`
  (`SURNAME_CANONICAL` + `PLAYER_ALIASES` + `canonicalPlayerName`).
  Applied to compressed records in data (372 records renamed), to seeds and
  generated games at runtime in `games.ts`, and to future ingest
  (`displayName` in `scripts/ingest-catalog.mjs` now canonicalizes).
  Kasparov: 5 forms → `Garry Kasparov` (202 games). Deliberately NOT merged:
  bare `Lasker` (Emanuel vs Edward), bare `Bronstein`, `Luis Bronstein`,
  `Edward Lasker` — different/ambiguous people (see Pass-1 addendum).
- **Openings**: 949 `Uncommon Opening` games relabeled by ECO-donor majority
  (majority label among named games of the same ECO), 54 via family fallback
  (A01 Nimzowitsch-Larsen, A10/A18/A19/A20 English, A59 Benko, A89/A99 Dutch).
  Seed games with no book line get the same donor treatment at runtime in
  `games.ts` (search `Uncommon` in catalog: 62 hits → 0). RU map gained
  `Nimzowitsch-Larsen Attack` and `Benko Gambit`.
- **Junk fields**: 15 numeric-only tournament strings in the archive and 2 in
  seeds (`arch-33`, `arch-148`) cleared to empty (event lost in old PGNs).

## Counts after cleanup (all public strings updated)

Real games **8 170** (900 seeds + 7 270 compressed), generated 2 089,
catalog **10 259**. Annotations: 13 116. `package.json`, `README.md`,
`NOTICE` and `scripts/e2e-smoke.py` constants updated from measured values
(Kasparov search 297, Sicilian 1504, tab `Реальные · 8170+`).

AI retrained on the cleaned catalog: 8 170 valid / 0 invalid, 621 507 moves,
book 12 316 positions / 21 162 moves, 415 profiles, 11 calibration buckets.

## Gates (all green)

- `node scripts/catalog-audit.mjs` (full legality replay): ILLEGAL 0,
  DUP IDS 0, full-fingerprint 0, strict-prefix 0, SHORT 0, ECO bad 0,
  ` Rus` names 0, `Uncommon Opening` 0, RU unlocalized (player/tournament/
  opening) 0.
- `npm run ai:check` OK; `npm run verify` OK — build 5 516.33 kB /
  gzip 2 496.21 kB (smaller than pre-cleanup 5 692 kB).
- `python3 scripts/e2e-smoke.py`: **51/51 PASS, `errors: []`**.
- Browser smoke: catalog search `Uncommon` → 0, `Атака Нимцовича` → 7,
  `Партия века` → 1 (no truncated twin), Kasparov unified.

## Incident worth remembering

The first seed-donor build crashed the page (`Cannot access ... before
initialization`): the ECO-donor map was declared below its first use in
`CURATED_GAMES`, and an initial version imported `COMPRESSED_ENTRIES` from
`compressedDb`, risking module-order TDZ. Fixed by building the donor map
from `DB_INDEX` (dependency-free module) above `CURATED_GAMES`. Caught by
browser smoke before E2E — exactly what Pass-3-style probing is for.
