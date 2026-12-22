# Чек-лист релиза

Короткий порядок подготовки и проверки выпуска The Backrooms. Команды выполняются из корня репозитория. Готовим версию 0.9.4.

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
- `docs/ui-plan.md` и `docs/backrooms-lore-research.md`: ссылки и имена файлов;
- `docs/perf-baseline.md`, `docs/mobile-baseline.md`, `docs/store-listing.md`, `docs/nav-pilot.md` и `public/mobile/CREDITS.txt`: замеры, протокол мобильной базы, тексты площадок, пилот навигации и мобильные атрибуции;
- `src/app/changelog-latest.ts`: заметные игрокам изменения на двух языках без длинных и средних тире.

## 3. Автоматические проверки

```sh
npm test
npm run build
npm run test:precache
npm run check:platforms
npm run smoke
npm run smoke:levels
npm run scenario:hud
npm run scenario:touch
git diff --check
```

`npm run build` включает `tsc --noEmit`. `npm run test:precache` пересобирает `dist/` и проверяет сгенерированный `dist/sw.js`: установочный precache, отказ установки и кэширование MP3. `npm run check:platforms` собирает все площадочные варианты, проверяет отсутствие `menu-credit`, GitHub-ссылок и Telegram SDK в платформенных сборках и относительные пути в ZIP-сборке, затем пересобирает обычный standalone `dist/`. `npm run smoke` открывает production-сборку в headless Chromium и проверяет предупреждение первого запуска, «Как играть», настройки, запуск уровня, загрузку KTX2/Basis и отсутствие ошибок страницы. `npm run smoke:levels` дополнительно запускает Уровни 0 и 1 и проверяет завершение забега через грузовой лифт.

Если менялись карты поверхностей Уровня 0, пересоберите их: `python3 scripts/build-level0-surfaces.py && python3 scripts/build-mobile.py && python3 scripts/build-ktx2.py`. Для последнего шага нужен KTX-Software 4.4+ (`ktx` в `PATH` или `KTX_BIN`); WebP остаётся источником и фолбэком.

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
- Дойдите до дальних залов Уровня 0. Проверьте переходы между глубинами, изменение света и звука и погружение мебели.
- Запишите сигнал экрана и войдите в мерцающий телевизор. Пройдите Уровень -0 обратно к исходным комнатам.
- Пройдите склад по жёлтой разметке до лифта. В другом забеге проверьте белую дверь у первого поворота.
- Откройте сохранения Уровней 0 и 1 из предыдущей версии. Для старой контрольной точки у пульта проверьте старт в приёмной и сохранение времени.
- Короткий альбомный экран телефона: пауза, результаты, настройки и диалоги без прокрутки и обрезанных кнопок.
- Реальные Android и iOS, Telegram Mini App и целевые площадки: KTX2/Basis-карты без WebP-фолбэка, звук после сворачивания, раздельные громкости и моно-звук, поворот экрана, кнопка Back, сохранение прогресса.
- Проверка лицензий: в сборке нет `caveman_cutout`, гость и бутылка из Blender загружаются, атрибуции CC BY на месте.
- Для площадок: заполнить возрастную анкету по `docs/content-rating.md`, приложить `PRIVACY.md`, проверить загрузку SDK площадки в CSP и в кабинете площадки.
