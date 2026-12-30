# Languages — Pass 1 audit & foundation

Goal: add Ukrainian, German, Spanish and French (6 UI languages total),
building on the existing RU/EN setup without breaking it. Geo-based
auto-selection stays planned for v3.0.0; browser-language detection is the
mechanism prepared here, manual override always wins.

## Current architecture (measured)

- `Language = 'ru' | 'en'` (`src/types.ts`); context in
  `src/contexts/LanguageContext.tsx`: persisted in localStorage
  (`chess-analytics-lang`), `document.documentElement.lang` kept in sync,
  `t(key)` with key fallback.
- `src/i18n/translations.ts`: **168 keys**, RU/EN parity enforced by the
  `Record<Language, Record<TranslationKey, string>>` type.
- `src/i18n/localize.ts`: curated maps (`OPENING_RU` ~34 entries,
  `PLAYER_RU` ~47, `TOURNAMENT_RU` ~12) over a deterministic
  Latin→Cyrillic transliterator (`transliterate.ts`). That's how 1 700+
  player names and 1 000+ event names localize with tiny dictionaries.
- Language switcher: single toggle button showing the current code.

## Hardcoded bilingual surface (the real Pass-2 work)

35 `language === 'ru'` sites in 13 files, biggest first:
`utils/moveExplanations.ts` (17 — quality labels, motif labels, move
explanations, insights), `ai/review.ts` (3), `MoveInspector.tsx` (3),
`GameCard.tsx` (2), the rest 1 each (narrator, planner, learning,
AiAnalystPanel, BoardEditor, GameAnalysis, ThemeSwitcher, LanguageSwitcher,
localize). The AI text generators already take `language: Language`
(`narrateMove`, `buildPlan`, `buildGameReview`, `qualityInfo`, …) but branch
internally to RU/EN string pairs (44 such spots in `src/ai/*` +
`moveExplanations.ts`); `deepAnalysis` additionally builds separate
`explanationRu/En` fields and a `ru: boolean` score formatter.

Opening-label universe to map in Pass 2: 33 compressed labels (+ seed
runtime labels of the same families). Player names for DE/ES/FR stay Latin
(standard in those chess medias); Ukrainian gets Cyrillic transliteration
plus curated overrides for top players, mirroring the RU strategy.

## Foundation implemented in this pass

- `Language` widened to `'ru' | 'en' | 'uk' | 'de' | 'es' | 'fr'`.
- `translations` is now `Record<Language, Partial<...>>` with
  `uk/de/es/fr = {}`; `t()` falls back `lang → en → key`, so partial
  coverage can never render blank.
- New `src/i18n/detect.ts`: pure, testable browser-language detection
  (`navigator.languages` ranking, `ua`→`uk` alias, allowlist + fallback).
  Initial language order: saved preference → browser detection restricted
  to fully translated languages (`DETECTABLE_LANGUAGES = ['ru','en']` for
  now; Pass 3 expands to all six) → `'ru'`.
- `scripts/i18n-check.mjs` (`npm run i18n:check`, wired into `verify`):
  asserts RU/EN completeness, detection cases, and reports per-language
  key coverage. Pass 3 flips it to require 100% for all six.
- Type widening where free: `MoveList` prop and `scoreToText` now take
  `Language`.
- E2E seeds `chess-analytics-lang=ru` explicitly (detection is on, so RU
  assertions must not depend on the test browser's locale).

## Verification

`tsc` OK, `ai:check` OK, `i18n:check` OK (168 keys; uk/de/es/fr at 0/168),
`verify` OK (build 6 266.34 kB), E2E **51/51, `errors: []`** with the seeded
preference. No behavior change for existing RU/EN users except: a fresh
browser profile with an `en-*` locale now starts in English instead of RU
(detection), saved preference still wins forever.

## Pass 2 criteria (core translation)

- Fill all 168 keys for uk/de/es/fr (coverage gate → 100%).
- Convert AI text generators to per-language tables (narrator, planner,
  review, learning styles, moveExplanations, deepAnalysis explanations);
  RU/EN outputs byte-identical (`ai:check` guards this).
- `localize.ts`: Ukrainian transliteration (`transliterateUk`) + PLAYER_UK
  overrides for top players; OPENING maps for uk/de/es/fr (~35 labels);
  tournaments stay EN names for de/es/fr (documented), transliterated for uk.

## Pass 3 criteria (integration)

- `DETECTABLE_LANGUAGES` → all six; switcher becomes a real selector.
- E2E: switching to uk/de/es/fr renders localized chrome; detection via
  emulated browser locale; saved pref persistence.
- `i18n:check` requires 100% × 6; `verify` + E2E green; docs.
