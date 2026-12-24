# ♚ Chess Analytics — Разбор шахматных партий

Веб-приложение для анализа шахматных партий великих гроссмейстеров с визуальной оценкой каждого хода и возможностью загрузки собственных партий.

![Chess Analytics](https://img.shields.io/badge/Chess-Analytics-blue?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHRleHQgeD0iNCIgeT0iMjAiIGZvbnQtc2l6ZT0iMjAiPuKZmjwvdGV4dD48L3N2Zz4=)
![Version](https://img.shields.io/badge/version-v1.0.0-brightgreen)
![License](https://img.shields.io/badge/license-GPL--3.0--only-blue)
![Offline](https://img.shields.io/badge/offline-Stockfish%20WASM-purple)
![Node](https://img.shields.io/badge/node-%3E%3D20.19-326932)

---

## 🚀 Как запустить

### Вариант 1: Готовый файл из релиза (без установки)

В [Releases](../../releases) на GitHub лежит самодостаточный файл `ChessAnalytics-v1.0.0.html` (и его `.sha256`) — все стили, скрипты и движок Stockfish WASM встроены в него.

1. Скачайте **`ChessAnalytics-v1.0.0.html`** из релиза v1.0.0
2. Откройте файл в любом браузере (Chrome, Firefox, Edge, Safari)
3. Готово: сайт и анализ работают без сервера и без интернета

### Вариант 2: Сборка из исходников

**Требования:**
- [Node.js](https://nodejs.org/) версии 20.19 или выше
- npm (устанавливается вместе с Node.js)

```bash
cd chess-analytics
npm ci
npm run verify      # typecheck + build
npm run dev         # http://localhost:5173
```

`npm run verify` создаёт оптимизированный самодостаточный `dist/index.html`; `npm run preview` открывает его предпросмотр.

### Проверка перед релизом

```bash
npm ci
npm run verify
git tag -a v1.0.0 -m "Release v1.0.0"
git push --follow-tags
```

Push тега `v*` автоматически запускает workflow `.github/workflows/release.yml`, который проверяет сборку и публикует готовый HTML с контрольной суммой в GitHub Release.

---

## 📋 Возможности

### 🏆 Каталог партий (500+)
- **20 детально разобранных** легендарных партий (Каспаров, Морфи, Фишер, Таль, Андерсен и др.)
- **480+ сгенерированных** с реальными дебютными последовательностями из 16 дебютов
- Полноэкранный каталог с фильтрами (клик на логотип в шапке)

### 🔍 Система фильтров
- Поиск по игроку, турниру, дебюту
- Фильтр по году, результату, дебюту, игроку
- Мгновенная фильтрация среди 500 партий

### ♟ Интерактивная доска
- SVG-фигуры единого стиля
- **Анимация движения фигур** при переключении ходов
- Подсветка последнего хода
- Навигация клавишами (← → Home End)

### 🎯 Оценка каждого хода (Stockfish WASM)
- Встроенный **Stockfish 10 (WebAssembly)** работает локально в Web Worker — интернет не нужен
- Для точного расчёта потери использует поиск лучшего хода и принудительный поиск сыгранного хода (`searchmoves`), чтобы исключить шум соседних позиций
- 💎 Блестящий, 🌟 Отличный, ✅ Лучший, 👍 Хороший
- 📖 Теория, ⚠️ Неточность, ❌ Ошибка, 💀 Зевок, 🔒 Вынужденный
- Развёрнутое объяснение **ПОЧЕМУ** ход хороший или плохой + комментарии гроссмейстеров из классических PGN

### 📊 Статистика
- Точность игры обоих игроков (%)
- Разбивка по качеству ходов
- График оценки позиции
- Анимированная шкала оценки

### 📤 Загрузка PGN
- Вставка PGN-нотации или загрузка .pgn файла
- Автоматический анализ с оценкой каждого хода
- Пример для тестирования (Бессмертная партия Андерсена)

### 👤 Система аккаунтов
- Регистрация / вход
- Сохранение загруженных партий в localStorage
- Удаление партий

### 🌍 Локализация
- Русский / English — переключение в шапке

### 🎨 4 темы оформления

| Тема | Описание |
|------|----------|
| ⚡ **Неон Dark** | Фиолетово-голубой, футуристичный, sans-serif |
| ⚡ **Неон Light** | Светлый вариант неона |
| ♜ **Клуб Dark** | Зелёное сукно, тёмное дерево, serif-шрифт |
| ♜ **Клуб Light** | Пергамент, классика, зелёные акценты |

---

## 🛠 Технологии

- **React 19** — UI-библиотека
- **TypeScript** — типизация
- **Vite 7** — сборщик
- **Tailwind CSS 4** — стили
- **chess.js** — шахматный движок для валидации ходов
- **stockfish.js (Stockfish 10 WASM)** — локальный аналитический движок в Web Worker, встроен в `dist/index.html`

---

## 📁 Структура проекта

```
src/
├── App.tsx                    # Главный компонент
├── main.tsx                   # Точка входа
├── index.css                  # Стили и анимации
├── types.ts                   # TypeScript типы
│
├── components/
│   ├── ChessBoard.tsx         # Доска с анимацией фигур
│   ├── ChessPiece.tsx         # SVG-фигуры
│   ├── EvalBar.tsx            # Шкала оценки
│   ├── GameAnalysis.tsx       # Страница анализа партии
│   ├── GameCard.tsx           # Карточка партии
│   ├── GameStats.tsx          # Статистика партии
│   ├── MoveList.tsx           # Список ходов + детали
│   ├── CatalogModal.tsx       # Полноэкранный каталог
│   ├── UploadModal.tsx        # Загрузка PGN
│   ├── AuthModal.tsx          # Вход / регистрация
│   ├── Header.tsx             # Шапка сайта
│   ├── UserMenu.tsx           # Меню пользователя
│   ├── LanguageSwitcher.tsx   # Переключатель языка
│   ├── ThemeSwitcher.tsx      # Переключатель темы
│   └── Particles.tsx          # Частицы на фоне
│
├── contexts/
│   ├── LanguageContext.tsx     # Контекст языка (RU/EN)
│   ├── ThemeContext.tsx        # Контекст темы (4 варианта)
│   └── AuthContext.tsx         # Контекст авторизации
│
├── i18n/
│   └── translations.ts        # Словарь RU/EN
│
├── data/
│   ├── curatedGames.ts        # 20 классических партий с комментариями
│   └── games.ts               # Каталог 500 партий (20 + 480 дебютных)
│
└── utils/
    ├── chess.ts               # Классификация качества ходов и анализ партии
    ├── chessEngine.ts         # Позиции и утилиты (chess.js)
    ├── moveExplanations.ts    # Объяснения ходов
    ├── pgnParser.ts           # Парсер и экспорт PGN
    ├── stockfish.ts           # Web Worker Stockfish UCI + очередь запросов
    └── stockfishWasm.ts       # Встроенный WASM-бинарник Stockfish (base64)
```

---

## 📝 Лицензия и атрибуция

- Код проекта и встроенный бинарник Stockfish 10 распространяются под **GPL-3.0-only** — см. [LICENSE](LICENSE).
- Используемые сторонние компоненты и источник классических PGN перечислены в [NOTICE](NOTICE).
- История изменений: [CHANGELOG.md](CHANGELOG.md).
- CI и автоматическая публикация релизов: `.github/workflows/`.
