# Catalog Audit — Pass 1 (inventory & acceptance criteria)

Reproducible gate: `node scripts/catalog-audit.mjs` (add `--legality=skip` for a fast pass).
Full legality replay of every real game through chess.js included.

## Inventory (verified from source, not docs)

| source | games |
|---|---|
| curated seeds (`curatedGames.ts`) | 20 |
| real seeds (`realGames.ts`) | 475 |
| historical seeds (`historicalGames.ts`) | 236 |
| archive seeds (`archiveGames.ts`) | 180 |
| compressed archive (`compressedGames.ts`, base64+gzip JSONL) | 7 513 |
| **real total** | **8 424** |
| generated descriptors (`gen-*`, deterministic pseudo-games) | 2 089 |
| **catalog total** | **10 513** |

App merge (`App.tsx`): custom uploads + COMPRESSED_ENTRIES + CATALOG_ENTRIES filtered by custom ids only.

## Hard gates — PASS

- **Legality: 0 illegal games** out of 8 424 (full replay).
- **Duplicate ids: 0** (within and across sources).
- **Results**: 1-0 ×3 083, 0-1 ×1 919, draws ×3 422; no `*` results.
- **ECO**: compressed archive has exactly 2 bad ECOs (`db-20`, `db-21` = `?`); 583 seed games lack ECO in source but runtime `detectOpening` fills it.
- **Years**: all present, range 1783–2024. **Self-games: 0.**
- **Localization (RU)**: `localizePlayer/Tournament/Opening` cover everything alphabetic — 0 unlocalized player/tournament/opening strings. Exception: 13 games carry junk numeric tournament values (`15`, `07`, …) from the old archive.
- **DB_INDEX ply counts** match actual move lists (0 mismatches).

## Duplicates — the real debt

1. **179 full duplicates, all `archive` seed ↔ compressed twin.** Identical players and full move lists; both copies carry comments (the compressed DB was built from these seeds). Pure phantom entries: catalog shows the same game twice under `arch-*` and `db-*` ids.
2. **289 soft-fingerprint groups** (same surnames + year + first 12 moves), 620 games:
   - 174 groups have identical move lists (name-format variants defeated the exact fingerprint);
   - 94 groups are **inside the compressed archive** (same game ingested from two PGN Mentor event files — WC and Candidates overlap);
   - **9 strict-prefix truncations**: a shorter copy of the same game (e.g. `db-906` = first 33 plies of the 47-ply Immortal Game `curated-5`; `real-397` ⊂ `real-394`);
   - ~75 groups genuinely diverge within 14 plies — different games, keep.
3. Cause: `scripts/ingest-catalog.mjs` dedupes *new* records against everything with exact-key + opening-key, but the pre-existing 6 713-record archive was never internally deduped, and name variants (`Kasparov` vs `Garry Kasparov`) defeat surname-only keys across sources.

## Name & label debt

- **Player variants**: Kasparov appears as `Kasparov` ×114, `Gary Kasparov` ×71, `Garry Kasparov` ×17, `G. Kasparov` ×10, `Kasparov Garry Rus` ×1 — catalog filters and search split one player into five. 1 821 distinct player strings overall.
- **Junk names**: 15 names end with glued ` Rus` country token (`Timofeev Rus`, `Kramnik Vladimir Rus` — also reversed order next to `Vladimir Kramnik Rus`).
- **Openings**: 7 207/7 513 compressed games carry Latin opening names (runtime-localized fine), but only 30 distinct labels; **`Uncommon Opening` ×952** (old-archive records; newer ingest uses `detectOpening` and is finer). ECO is preserved correctly on those.

## Era skew

Decades: 1950s 1 357 · 1960s 1 210 · 1970s 1 573 · 1980s 1 083 · **1990s 277** · 2000s 767 · **2010s 265** · 2020s 535. The chronological WC/Candidates-first ingest ordering filled 1950–89 and starved the Kasparov era and the 2010s. Top players are Petrosian (331), Smyslov (303), Kortschnoj (298) — Interzonal-heavy, as expected from the file priority.

## Short games

59 games < 16 plies. Mostly legitimate miniatures/traps; spot-check during Pass 2 cleanup (ingest already rejects < 24 plies for *new* records; these are legacy).

## Pass 2 acceptance criteria (dedup & normalization)

- Full-fingerprint duplicates → **0**: drop the 179 `archiveGames` seed twins from assembly (compressed copies carry identical moves + comments), verify per-field richness first.
- Soft groups merged with preference: seed > compressed, longer/complete > truncated, with-comments > without; strict-prefix copies removed (9 pairs); compressed-internal same-game groups (94) collapsed to the most complete record. Genuinely divergent games (~75 groups) kept.
- Normalized player display names in the compressed archive: variant map for top players (Kasparov → ≤2 forms), strip ` Rus` junk, fix reversed `Last First Rus` forms; `displayName()` rules hardened in ingest for future tranches.
- Recompute the 952 `Uncommon Opening` labels via `detectOpening(moves)` (ECO unchanged); repair 13 junk tournament strings and 2 `?` ECOs.
- Rebuild `compressedGames.ts` through a deterministic cleanup script (not by hand-editing base64); catalog counts updated everywhere (UI/strings/package/README/NOTICE); AI retrain (book/profiles change with dedup); gates: audit script green, `ai:check`, `verify`, E2E 51/51.

## Pass 3 acceptance criteria (targeted expansion)

- Fill the holes with decade quotas from PGN Mentor: WC matches + Candidates + Olympiads + majors for **1990–2024** (1990s and 2010s first), target +1 500–2 500 chess.js-legal, deduped, ECO-preserved games; fix ingest ordering with `--from-year` + per-decade caps instead of chronological exhaustion.
- Watch bundle size: every +1 000 games ≈ +230 KB gzip on the single-file build — prefer high-value events over bulk.
- Full re-audit + retrain + `verify` + E2E before closing the Catalog item.

---

## Addendum (deep dive, same pass)

### Tranche quality (by compressed id range)

| tranche | n | Uncommon | " Rus" junk | ECO bad | with comments | decades |
|---|---|---|---|---|---|---|
| T0 `db-1..1513` (original archive) | 1513 | 111 | 12 | 2 | 1153 | 2000s 693 |
| T1 `db-1514..6713` (historical ingest) | 5200 | 791 | 0 | 0 | 0 | 1970s 1493, 1950s 1186 |
| T2 `db-6714..7513` (modern ingest) | 800 | 50 | 0 | 0 | 0 | 2020s 535, 2010s 265 |

The historical ingest (T1) is where the 1950–89 skew and 791 of 952 `Uncommon Opening` labels came from.

### The 179 twins: keep the seed copy

Seed vs compressed twin field comparison: tournaments differ in only 6/179 (whitespace), results/years never; **seed comments are strictly richer in 179/179 cases** (8 notes vs 6). Keep-rule: drop the compressed twin, keep the `archiveGames` seed.

### Soft-group classification (289 groups, pairwise move overlap)

| class | groups | action |
|---|---|---|
| identical move lists | 171 | merge (see identical-moves count below) |
| strict-prefix truncated | 7 | keep the longer/complete record |
| near-identical (≥90% common prefix) | 1 (`real-415`/`real-422`, Kasparov) | manual inspection in Pass 2 |
| divergent | 110 | **keep both** — different games (e.g. `real-375`/`real-378` Seirawan–Karpov 1982 even have opposite results) or unprovably-different recordings |

Identical-moves groups overall: **180** (179 archive↔compressed + 1 curated↔historical), i.e. 180 extra copies to drop. The 94 compressed-internal soft groups fall in the divergent bucket — same players/year/opening, different continuations; not provably the same game, so they stay.

### Short games are truncated, all of them

59 games < 16 plies: **0 end in mate, 0 in stalemate/draw — all 59 end mid-play** with results attached (e.g. `real-252` Fischer–Jones 1964 stops at 15 plies on Bh6+ with result 1-0). These are incomplete PGNs, not miniatures. Pass 2: drop all 59 (new ingest already enforces ≥24 plies).

### `Uncommon Opening` cannot be fixed by `detectOpening`

Re-running `detectOpening` on 300 sampled Uncommon games returns `Uncommon Opening` for all 300 — it only names games matching its book lines from move 1. Correct fix is an **ECO-donor relabel**: for each ECO, take the majority opening label among named games of the same ECO. Coverage: **904/952 games** get a donor label (purity is high, e.g. B90 → Najdorf 49/50); 48 games across 7 ECOs (A10, A18, A19, A20, A59, A89, A99) have no donor and need an ECO-family fallback label.

### Name normalization must be a curated alias map, not surname merging

319 surnames have >1 display form; 983 of 1 821 players appear exactly once; 389 appear ≥10 times. Blind surname merging is **wrong**: `Luis Bronstein` (17 games) is a different person from `David Bronstein` (×12 + `David I Bronstein` ×195); `Em Lasker` ×40 (Emanuel) ≠ `Ed Lasker` ×20 / `Edward Lasker` ×1 (Edward, his brother), and bare `Lasker` ×58 is ambiguous between them. Pass 2 therefore uses a hand-built alias map for frequent players (Kasparov 5 forms → 1, Petrosian/Smyslov/Spassky/Tal/Fischer bare-surname forms → dominant full form, `Anatoli Karpov` typo → `Anatoly Karpov`), strips the 15 ` Rus`-junk names (incl. reversed `Kramnik Vladimir Rus`), and leaves ambiguous bare surnames (Lasker) untouched.

### Expected post-cleanup size (Pass 2 estimate)

8 424 real − 180 identical extras − 59 truncated − ~7 prefix extras ≈ **8 178 real**; catalog ≈ 10 267. Exact count produced by the cleanup script; all public counts (package.json, README, NOTICE, UI) updated from it, then AI retrain + full gates.
