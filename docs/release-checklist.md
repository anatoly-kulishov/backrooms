# Чек-лист релиза

Короткий порядок подготовки и проверки выпуска The Backrooms. Команды выполняются из корня репозитория.

## 1. Версия и changelog

Обновите версию в четырёх местах и сверьте, что она совпадает:

- `package.json`;
- `package-lock.json`, поля `version` в корне и в `packages[""]`;
- `index.html`, запасная подпись `[data-version-label]`;
- `src/app/changelog-latest.ts`, первая запись `RECENT_CHANGELOG`.

В `src/app/changelog-latest.ts` добавляйте только заметные игрокам изменения на русском и английском. Не используйте длинные и средние тире. `npm test` проверяет, что первая запись совпадает с `package.json`.

## 2. Документация

Перед сборкой проверьте связанные документы:

- `README.md`: управление, настройки, отчёты, платформенные сборки;
- `TELEGRAM.md`: сценарии Telegram и расположение кнопок;
- `PRIVACY.md` и `docs/content-rating.md`: данные, SDK площадок, возрастные заметки;
- `docs/platform-builds.md`: команды и поведение платформ;
- `ASSETS.md` и `public/mobile/CREDITS.txt`: лицензии и удалённые ассеты;
- `docs/improvement-roadmap.md`: срез версии и готовность;
- `docs/ui-audit.md`: фактические проверки выпуска;
- `docs/ui-plan.md` и `docs/backrooms-lore-research.md`: ссылки и имена файлов.

## 3. Автоматические проверки

```sh
npm test
npm run build
npm run test:precache
git diff --check
```

`npm run build` включает `tsc --noEmit`. `npm run test:precache` пересобирает `dist/` и проверяет сгенерированный `dist/sw.js`: установочный precache, отказ установки и кэширование MP3.

## 4. Платформенные сборки

Соберите каждый целевой вариант и проверьте `dist/index.html`:

```sh
VITE_PLATFORM=yandex npm run build
VITE_PLATFORM=vk npm run build
VITE_PLATFORM=crazygames npm run build
VITE_PLATFORM=standalone VITE_BASE=./ npm run build
npm run build
```

- В сборках Yandex, VK и CrazyGames нет `menu-credit`, внешних ссылок и `/telegram-web-app.js`.
- В ZIP-сборке ссылки на ассеты относительные (`./assets/...`, `./artwork/...`), `manifest.webmanifest` переписан, service worker не регистрируется.
- Последней командой пересоберите обычный standalone `dist/`, чтобы не оставить в рабочей папке платформенный или относительный вариант.
- Отдельный Telegram-билд (`VITE_TELEGRAM=1`) собирается только для standalone и разворачивается на своём origin по `TELEGRAM.md`.

## 5. Ручная проверка перед публикацией

- Быстрый старт с нуля: меню, пролог, пауза, «Как играть», настройки, сброс прогресса.
- Короткий альбомный экран телефона: пауза, результаты, настройки и диалоги без прокрутки и обрезанных кнопок.
- Реальные Android и iOS, Telegram Mini App и целевые площадки: звук после сворачивания, поворот экрана, кнопка Back, сохранение прогресса.
- Проверка лицензий: в сборке нет `caveman_cutout`, голос гостя синтезирован проектом, атрибуции CC BY на месте.
- Для площадок: заполнить возрастную анкету по `docs/content-rating.md`, приложить `PRIVACY.md`, проверить загрузку SDK площадки в CSP и в кабинете площадки.
