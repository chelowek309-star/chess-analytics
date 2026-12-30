# Языки — Заход 2: ядро (словари, ИИ-тексты, локализация дебютов/игроков)

Дата: 2026-12-29. Протокол: `docs/V2.5.0-WORKPROTOCOL.md` (3 захода × ~1,5 ч; этот — заход 2).
Предыдущий: `docs/I18N-AUDIT-pass1.md` (инвентаризация и фундамент).

## Что сделано

### 1. Словари интерфейса: 179/179 × 6 языков

- Полные переводы uk/de/es/fr для всех ключей; добавлено 11 новых ключей под строки,
  которые раньше жили тернарниками в компонентах (BoardEditor ×8, `gameOpen`,
  `startPositionHint`, `rareMoveNote`) — итого **179 ключей** с паритетом во всех шести словарях.
- `scripts/i18n-check.mjs`: coverage `{"ru":179,"en":179,"uk":179,"de":179,"es":179,"fr":179}`.

### 2. ИИ-тексты конвертированы в многоязычные таблицы

RU/EN-строки сохранены дословно (см. гейт ниже); добавлены uk/de/es/fr эквиваленты
с родом/падежами там, где это нужно (аккузатив/датив у фигур, артикли в de/es/fr).

| Файл | Что конвертировано |
|---|---|
| `src/utils/moveExplanations.ts` | переписан целиком: quality/motif/tags + все шаблоны `bestMoveReason`/`explainMove`/`insightText` (consequence/bestPurpose/threat) по 6 языкам; таблицы фигур NOM/ACC/GEN (+ uk датив) |
| `src/ai/evaluation.ts` | 14 факторов: `labelRu/labelEn/detailRu/detailEn` → `label/detail: LocalizedText`; `summaryRu/En` → `summaries: Record<Language,string>` |
| `src/ai/tactics.ts` | находки: `label/detail: LocalizedText`; MOTIF_LABEL ×6; субъект/объект фигур по языкам (ru/en — прежние формы байт-в-байт) |
| `src/ai/deepAnalysis.ts` | `explanationRu/En` → `explanations`, `detailRu/En` сравнения → `detail: LocalizedText`; `formatScore` по языкам («мат за N / mate in N / Matt in N / mate en N / mat en N») |
| `src/ai/narrator.ts` | все предложения мотивов, книжные теги, материальный свинг, фолбэк — таблицы ×6 |
| `src/ai/planner.ts` | все 17 целей плана ×6 (+ de-аккузатив с капитализацией артикля) |
| `src/ai/review.ts` | фазы/виды моментов ×6, все `detail` моментов и `verdict` ×6. Попутно исправлен баг: `label` момента раньше всегда брался из `KIND_RU` (в EN-режиме подписи моментов показывались по-русски) |
| `src/ai/learning.ts` | `describePlayerStyle`: 7 тегов стиля ×6 |

Потребители обновлены: `AiAnalystPanel` (explanations/detail/label/summaries по текущему языку),
`MoveInspector` (`bestMoveReasonFallback` — uk/de/es/fr с артиклями; en оставлена прежняя
форма с буквой фигуры, чтобы не менять вывод), `BoardEditor`, `GameCard`, `GameAnalysis`
(title для uk — Ru-вариант с фолбэком на En), `ThemeSwitcher` (названия тем ×6).

### 3. Локализация дебютов, игроков, турниров (`src/i18n/localize.ts`)

- **OPENING_xx**: полные карты всех 46 ключей OPENING_RU для uk/de/es/fr (сицилианская,
  испанская, гамбиты, защиты… — с локальной терминологией: `Sizilianische Verteidigung`,
  `Defensa Siciliana`, `Défense sicilienne`…).
- **`transliterateUk`** (+ таблица UK в `transliterate.ts`): і/ї вместо и, е вместо ё/э,
  суффиксы -скі→-ський. RU-путь не изменён (та же таблица вынесена в параметр).
- **PLAYER_UK**: 64 оверрайда — полные имена топ-игроков в украинских формах
  (Михайло Таль, Гаррі Каспаров, Сергій Карякін, Василь Смислов…) + фамилии;
  остальные игроки-каталожники идут через `transliterateUk`.
- Турниры: uk — транслитерация (`transliterateUk`), de/es/fr — английские названия
  (как в шахматной литературе), ru — прежняя карта.

## Гейты

- `npx tsc --noEmit` — OK.
- `npm run ai:check` — **AI CHECK OK** (RU/EN наррация байт-в-байт; регрессии narration не тронуты).
- `npm run i18n:check` — 179/179 ×6, detectable пока ru,en (расширение — заход 3).
- `npm run verify` — OK, build **6361,93 kB / gzip 2943,28 kB** (+~96 kB к заходу 1 — цена четырёх словарей и карт).
- E2E (`scripts/e2e-smoke.py`): **51/51**, `errors: []` (первый прогон 50/51 — известный MultiPV-тайминг-флейк, повторный зелёный; падший чек — не языковой).

## Осталось на заход 3 (Языки)

1. `DETECTABLE_LANGUAGES` → все шесть: автоопределение браузера для uk/de/es/fr + `ua`→uk.
2. `LanguageSwitcher` из тоггла RU↔EN — в настоящий селектор шести языков.
3. E2E: переключение языков в UI, детект по локали, персистентность выбора; `i18n:check` — требовать 100% ×6 как гейт (сейчас только трекает покрытие).
4. Визуальная проверка uk/de/es/fr в браузере (панель ИИ, каталог, редактор).

Пункт «Языки» закрывается заходом 3; следующий по протоколу — Полировка/релиз v2.5.0.
