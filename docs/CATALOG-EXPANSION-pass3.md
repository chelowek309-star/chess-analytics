# Catalog Expansion — Pass 3 (targeted fill 1990–2024)

Goal from the Pass-1 audit: the draft catalog was 1950–89-heavy and starved
in the 1990s (249 games) and 2010s (265). This pass adds **2 200 games** via
decade-quota ingests from PGN Mentor event files, then relabels, re-audits,
retrains and re-verifies.

## Method

`scripts/ingest-catalog.mjs` gained `--to-year` (windowed runs; ascending
order inside a window so the decade's WC core is not starved). Each run
validates with chess.js, dedupes against the whole current catalog
(exact moves + surname/year/opening key), preserves ECO, and canonicalizes
player names through `src/data/playerNames.ts` (Pass-2 hardening).

| run | window | added | files | dedupe skips |
|---|---|---|---|---|
| 1 | 1990–1999 | 650 | 5 | 36 |
| 2 | 2000–2009 | 550 | 3 | 32 |
| 3 | 2010–2019 | 550 | 21 | 291 (overlap with the earlier modern tranche) |
| 4 | 2020–2026 | 450 | 19 | 547 (overlap likewise) |
| **total** | | **2 200** | | 0 invalid, 0 download errors |

World-championship matches, Candidates, Olympiads and majors (Tata Steel,
Norway Chess, Dortmund, Linares-era events…) come first by the script's
existing priority.

After ingest, `scripts/catalog-cleanup.mjs` relabeled 178 new
`Uncommon Opening` games via ECO-donor majority and dropped nothing.

## Resulting distribution (real games, by decade)

Before → after: 1990s 249 → **899** · 2000s 694 → **1 244** · 2010s 265 →
**815** · 2020s 535 → **985**. The catalog is now balanced across
1950–2024; the thinnest decades are pre-1920s (expected — few recorded
games exist). Top players now include Magnus Carlsen (244 games) and
Fabiano Caruana (228); Garry Kasparov 225. Catalog: **12 459 games**
(10 370 real + 2 089 generated).

## Gates (all green)

- `node scripts/catalog-audit.mjs` (full legality replay): ILLEGAL 0,
  DUP IDS 0, full-fingerprint 0, strict-prefix 0, SHORT 0, ECO bad 0,
  ` Rus` names 0, `Uncommon Opening` 0, RU unlocalized 0.
- AI retrained: 10 370 valid / 0 invalid, 810 113 moves, book 15 249
  positions / 26 231 moves, 577 profiles, 11 calibration buckets.
- `npm run ai:check` OK; `npm run verify` OK — build 6 265.89 kB /
  gzip 2 912.29 kB (growth is the +2 200 games, as budgeted).
- `python3 scripts/e2e-smoke.py`: **51/51 PASS, `errors: []`**
  (constants updated from measured counts: 12 459 / 10 370 real,
  Kasparov search 320, Sicilian 1 862).
- Public counts updated: `package.json`, `README.md`, `NOTICE`.

Catalog item complete (Passes 1–3). Next protocol item: **Languages
UA/DE/ES/FR**.
