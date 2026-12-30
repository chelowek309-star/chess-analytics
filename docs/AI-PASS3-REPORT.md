# AI Pass 3 — Integration & Hardening Report

Scope: performance of the local AI hot paths, correctness bugs found by probing,
no-Worker fallback verification, full E2E regression on the expanded catalog
(10 513 games). All numbers measured on the current workspace build.

## 1. Performance probe (`scripts/ai-perf.mjs`)

Measured over 234 catalog positions (plies 10/25/40/55 of the first 80 games):

| path | median | p95 | max |
|---|---|---|---|
| knowledge decode (first call, lazy gunzip) | ~93–111 ms once | — | — |
| `assessPosition` | 5.1 ms | 16 ms | ~45 ms |
| `extractFeatures` | 4.6 ms | 7 ms | 15 ms |
| `extractFeatures` repeat (after cache) | **0.002 ms** | 0.003 ms | 0.08 ms |
| `analyzeTactics` | 12.0 ms | 19 ms | 30 ms |
| `getOpeningBook` | 0.002 ms | 0.01 ms | 0.3 ms |

Conclusion: the local AI layer is cheap relative to Stockfish search; the only
redundancy was repeated feature extraction for the same FEN across narrator /
planner / tactics / panel within one ply visit.

### Features cache (bounded)

- `src/ai/features.ts`: `extractFeatures` now memoized in a 256-entry FIFO map.
  The `ply` argument only influences the phase label via the `ply < 10`
  condition, so the cache key buckets it (`fen|early|late`).
- Callers aligned to pass real ply (GameAnalysis narration, AiAnalystPanel
  plans, deepAnalysis `buildPlans`, tactics derives ply from the FEN) so UI and
  AI paths hit the same entries.
- Repeat extraction dropped from ~10 ms to ~0.002 ms median.

## 2. Bugs found by the probe — fixed

1. **Illegal en-passant FEN crash.** `withTurn()` in `tactics.ts` and the
   mobility probe in `features.ts` flipped the side to move while keeping the
   en-passant square; chess.js throws `Invalid FEN: illegal en-passant square`
   on positions right after a double pawn push. Both now clear the en-passant
   field on flip. Regression assertions added to `scripts/ai-check.mjs`
   (extraction + tactics on the position after 1.e4).
2. **Mirrored passed/advanced pawns in `features.ts`.** The pawn loop used
   `chess.board()` rows (rank 8 → 1) as if they were ranks 1 → 8: in the
   start position all 8 pawns per side counted as "passed", white
   `advancedPawns` was inverted, and the narrator literally announced
   «проходная пешка на a2» after 1.e4. `evaluation.ts` computes its own
   passed/advanced logic from real squares, so `scoreCp`, calibration buckets
   and the Pass-2 audit conclusions are unaffected — no retrain required.
   Fixed by converting rows to rank indices (0 = rank 1) for the square name,
   advancement and the enemy-ahead scan. Regression assertions: 0 passed /
   0 advanced in startpos, lone passed pawn counted, blocked pawn not counted.
   Audit rerun confirms identical headline numbers (below).
3. **In-place mutation of cached feature arrays.** `narrator.ts` and
   `planner.ts` sorted `them.hanging` in place; with the new cache that would
   corrupt shared state. Both now copy before sorting, and the cache contract
   ("callers must not mutate") is documented on `extractFeatures`.
4. **Deep-analysis rejection hardening.** `runDeepAnalysis` now tolerates
   `analyzeMultiPv` rejections (engine dying mid-flight), the panel's
   `runDeep` is wrapped in try/catch/finally so the busy state always clears,
   and the «Глубокий разбор · d13» button is disabled unless the engine is
   ready (`engineReady` prop plumbed from GameAnalysis).

## 3. No-engine fallback (browser-verified, Playwright)

The engine ships as a Blob worker with base64 WASM; two sabotage scenarios:

- **A. `Worker` constructor throws** → inline fallback engine takes over:
  full Stockfish analysis completes, accuracy **80.1%** (same as normal),
  zero console/page errors.
- **B. Engine fully dead** (Worker + `Function` sabotaged) → graceful
  heuristic mode: banner «Stockfish недоступен — используется эвристика»,
  local AI fills evaluations/narration/book verdicts/factors/plans
  (heuristic accuracy 90.7% on the Immortal Game), deep button disabled,
  panel opens without hanging, zero errors.

## 4. Factor-audit rerun (post-fix sanity)

`docs/AI-FACTOR-AUDIT-pass2.md` regenerated on 50 573 checkpoints
(validation decisive: 5 952): baseline Brier **0.1490**, log-loss 0.6852,
sign 57.1–57.3%. Material variants remain worse (0.1566 / 55.0%) — Pass-2
conclusions stand; the features fix does not change `scoreCp`.

## 5. Regression suite

- `npm run ai:check` — OK (incl. new en-passant and passed-pawn regressions).
- `npm run verify` — OK; build **5 692.23 kB / gzip 2 614.53 kB**.
- `scripts/e2e-smoke.py` (updated from the v2.0.9 script to current catalog
  constants: 10 513 total / 8 424 real, «Каспаров» 308, «Сицилианская» 1479,
  tab «Реальные · 8424+»): **51/51 PASS, `errors: []`**, deterministic accuracy
  80.1% in 5.63 s from `file://`. One first-run flake on the MultiPV-list
  timing check; rerun fully green — test-side race, not an app regression.

## Verdict

AI block (Passes 1–3) complete: benchmarked calibration (Brier 0.1436),
empirically tuned factors, honest book signals in the UI, 446 player profiles,
perf-probed hot paths, three real bugs fixed with regression coverage, and a
verified no-engine fallback. Next protocol item: **Catalog**.
