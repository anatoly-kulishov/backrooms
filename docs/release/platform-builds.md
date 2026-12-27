# Platform builds and moderation rules

`VITE_PLATFORM` selects the target: `standalone` (default), `yandex`, `vk` or `crazygames`. `VITE_TELEGRAM=1` stays a separate flag for the dedicated Telegram Mini App build and is ignored on other platform targets. The campaign contains Level 0 on every platform.

## Commands

Build the regular PWA:

```bash
npm run build
npm run test:precache
```

Build for Yandex Games, VK or CrazyGames:

```bash
VITE_PLATFORM=yandex VITE_BASE=./ npm run build
VITE_PLATFORM=vk npm run build
VITE_PLATFORM=crazygames npm run build
```

Yandex Games hosts the archive under a nested path, so its build uses `VITE_BASE=./` and the ZIP must contain the contents of `dist/` with `index.html` at the root. Without `VITE_BASE=./` the HTML points at `/assets/...` and breaks on the Yandex host.

Build a ZIP for a subpath host (for example itch.io) with relative paths:

```bash
VITE_PLATFORM=standalone VITE_BASE=./ npm run build
```

With `VITE_BASE=./` Vite emits relative `./assets/...` links, the build rewrites public asset URLs in chunks, CSS, HTML and `manifest.webmanifest`, and skips service worker registration. Put the contents of `dist/` at the root of the ZIP, with `index.html` at the top level. Level 0 KTX2 textures load through the bundled Basis transcoder from `public/basis/`; `basisTranscoderPath()` follows `VITE_BASE`, so relative ZIP builds resolve `./basis/basis_transcoder.{js,wasm}`.

## What changes per platform

| Behavior | standalone | yandex | vk | crazygames |
|---|---|---|---|---|
| External links (`supportsExternalLinks`) | shown | removed | removed | removed |
| Supabase cloud (`supportsCloud`) | available if env is set | disabled | disabled | disabled |
| Telegram SDK `/telegram-web-app.js` | kept for `/tg/` preview and `VITE_TELEGRAM=1` | removed from `dist` | removed from `dist` | removed from `dist` |
| Platform SDK adapter | localStorage | Yandex Games SDK v2 | VK Bridge | CrazyGames SDK v3 |
| Campaign save mirror | localStorage | Yandex player data + localStorage fallback | VK storage + localStorage fallback | SDK data + localStorage fallback |
| Interstitial ads | none | results screen, 2 min cap | results screen, 2 min cap | none (Basic Launch stays ad-free) |

The GitHub credit in the top bar is removed from the HTML during platform builds and hidden at runtime through `html.no-external-links`. No Telegram bot, donation or third-party links exist in the game UI.

## PlatformAdapter

`src/app/boot/platform.ts` defines `PlatformAdapter` and four implementations. `createPlatformAdapter()` reads `VITE_PLATFORM`; `src/start.ts` creates one adapter and wires it to the shell:

- `init()` loads the platform SDK script and falls back to localStorage when the SDK is blocked or unavailable.
- `gameplayReady()` runs when the menu is painted; `gameplayStart()` and `gameplayStop()` follow controller mode changes.
- `onPause()` merges SDK lifecycle events with visibility and blur into the existing pause and audio suspension path.
- `getLanguage()` drives the default English/Russian language when the player has no saved choice.
- `saveData()` and `loadData()` mirror campaign state through `bindPlatformCampaignSync()` in `src/app/boot/platform-saves.ts`. The game remains playable with localStorage if platform storage fails or is full.
- `showInterstitial()` and `showRewarded()` resolve `false` on missing SDK, `adError`, rejected requests or missing ad fill. `showRewarded()` never grants a reward on standalone builds. `AdScheduler` in `src/app/boot/ads.ts` shows at most one results-screen interstitial per two minutes on Yandex and VK builds, stores the last timestamp in `sessionStorage` under `backrooms.ad.lastShown`, and never requests ads on standalone, CrazyGames Basic Launch, Telegram or developer previews. CrazyGames ads stay off in `platformSupportsAds()` until a Full Launch build is prepared.

SDK scripts are loaded only on the matching platform target: `https://yandex.ru/games/sdk/v2`, `https://unpkg.com/@vkontakte/vk-bridge/dist/browser.min.js`, `https://sdk.crazygames.com/crazygames-sdk-v3.js`. CSP for a platform host must allow its own SDK origin. API details still need checking against the current platform documentation before submitting.

## Размеры сборок 0.9.20

Сборка 0.9.20 не упаковывалась в архивы, платформенные цели не собирались: изменений в игре и ассетах нет, прод-сборка не включает `podium.html` и `src/dev/`. Проверены `npm test` (335), `npm run build`, `npm run smoke`, `npm run smoke:levels` и `git diff --check`.

## Размеры сборок 0.9.19

Сборка 0.9.19 не упаковывалась в архивы. Проверены `npm test` (334), `npm run build`, `npm run smoke`, `npm run smoke:levels`, `npm run scenario:touch`, `npm run test:precache` (4/4), `npm run perf:gate` (p95 16,8 мс, 640x360, minimal, ошибок 0/0) и `git diff --check`; платформенные цели, ZIP для itch.io и Яндекс Игр нужно собрать заново по чек-листу перед публикацией. Деревянная лестница уменьшила `ladder.glb` с 132 592 до 43 632 байт desktop и с 73 936 до 30 732 байт mobile.

## Размеры сборок 0.9.18

Сборка 0.9.18 не упаковывалась в архивы. Проверены `npm test` (330), `npm run build`, `npm run smoke`, `npm run smoke:levels`, `npm run test:precache` (4/4), `npm run perf:gate` (p95 16,7 мс, 640x360, minimal, ошибок 0/0) и `git diff --check`; платформенные цели, ZIP для itch.io и Яндекс Игр нужно собрать заново по чек-листу перед публикацией.

## Размеры сборок 0.9.17

Сборка 0.9.17 не упаковывалась в архивы. Проверены `npm test` (296), `npm run build` и `git diff --check`; платформенные цели, ZIP для itch.io и Яндекс Игр нужно собрать заново по чек-листу перед публикацией.

## Размеры сборок 0.9.16

Сборка 0.9.16 не упаковывалась в архивы. После `npm run build` проверены `npm test` (290), `npm run build`, `npm run smoke`; платформенные цели, ZIP для itch.io и Яндекс Игр нужно собрать заново по чек-листу перед публикацией.

## Размеры сборок 0.9.15

Сборка Yandex Games (`VITE_PLATFORM=yandex VITE_BASE=./`) упакована в `release/backrooms-0.9.15-yandex.zip`: 37 МиБ, 256 записей, `index.html` в корне, все пути относительные (`./assets`, `./artwork`, `./basis`), `menu-credit`, ссылки на GitHub и `telegram-web-app.js` отсутствуют, service worker не регистрируется. Материалы для кабинета лежат в `~/Downloads/backrooms-yandex/`.

## Размеры сборок 0.9.14

Замер 24.12.2026 на macOS после `npm run build`: standalone `dist/` содержит 226 файлов, суммарный размер файлов 45 660 530 байт (43,5 МиБ). Добавлены четыре модели столовой в desktop и mobile, лицензии Rocketbox, подзаголовок Endless Survival и две тестовые проверки. Проверены `npm run build` и `npm test` (278 из 278). ZIP для itch.io (`VITE_PLATFORM=standalone VITE_BASE=./`) содержит 226 файлов и весит 39 300 795 байт (37,5 МиБ), `release/backrooms-0.9.14-web.zip` лежит в корне архива с `index.html`, относительные пути `./assets` и `./basis`, без регистрации service worker.

## Размеры сборок 0.9.13

Замер 24.12.2026 на macOS после `npm run build`: standalone `dist/` содержит 216 файлов и весит 39,7 МиБ; удаление Freight Depot уменьшило сборку на 12 файлов. ZIP для itch.io (`VITE_PLATFORM=standalone VITE_BASE=./`) содержит 216 файлов и весит 34 МиБ, `release/backrooms-0.9.13-web.zip` лежит в корне архива с `index.html`. Проверены `npm run build`, `npm test` (272 из 272), `npm run smoke` и `npm run smoke:levels`.

## Размеры сборок 0.9.12

Замер 23.12.2026 на macOS после `npm run build`: standalone `dist/` содержит 228 файлов и весит 40,5 МиБ, кодовые ассеты не менялись. ZIP для itch.io (`VITE_PLATFORM=standalone VITE_BASE=./`) содержит 228 файлов и весит 34,1 МиБ, `release/backrooms-0.9.12-web.zip` лежит в корне архива с `index.html`. Проверены `npm run build` и `npm test` (277 из 277). Платформенные цели в 0.9.12 отдельно не перемерялись; ориентир остаётся по замеру 0.9.11.

## Размеры сборок 0.9.11

Замер 23.12.2026 на macOS после `npm run build`: финальный standalone `dist/` содержит 226 файлов и весит 40 МБ распакованно. ZIP для itch.io (`VITE_PLATFORM=standalone VITE_BASE=./`) содержит 254 файла и весит 29 МБ, `release/backrooms-0.9.11-web.zip` лежит в корне архива с `index.html`. Проверены `npm run build`, `npm test` (274 из 274), `npm run smoke` и `npm run smoke:levels`.

## Размеры сборок 0.9.10

Замер после `npm run build`: финальный standalone `dist/` содержит 230 файлов и весит 40 МБ распакованно. Удалены неиспользуемые `outlet.webp` и `switch.webp`, скрытые экраны и мёртвый код. `npm run check:platforms` прошёл для yandex, vk, crazygames, standalone-zip и standalone.

## Размеры сборок 0.9.9

Замер 23.12.2026 на macOS после `npm run build`: финальный standalone `dist/` содержит 233 файла и весит 40 МБ распакованно. Печатный постер объявлений `missing-poster.webp` занимает 64,7 КБ вместо процедурного canvas. Платформенные цели в 0.9.9 отдельно не перемерялись; ориентир остаётся по замерам 0.9.8 ниже.

## Размеры сборок 0.9.8

Замер 22.12.2026 на macOS после `npm run build`: финальный standalone `dist/` содержит 236 файлов и весит 40 МБ распакованно. Пять моделей сценок Уровня 0 и их мобильные копии с атрибуцией добавили 11 файлов: 1 268,5 КиБ в desktop-вариантах и 569,8 КиБ в mobile. `npm run check:platforms` прошёл для yandex, vk, crazygames, standalone-zip и standalone; отдельные замеры платформенных целей в 0.9.8 не снимались.

## Размеры сборок 0.9.7

Замер 22.12.2026 на macOS после `npm run build`: финальный standalone `dist/` содержит 225 файлов и весит 38 МБ распакованно. Новые модели и печатные атласы добавили около 3 МБ. Платформенные цели в 0.9.7 отдельно не перемерялись; ориентир остаётся по замерам 0.9.6 ниже.

## Размеры сборок 0.9.6

Замеры 22.12.2026 на macOS после `npm run check:platforms`; финальный standalone `dist/` содержит 204 файла. Новые loop-ролики меню и загрузки добавили около 4 МБ в распакованную сборку, мобильные варианты лежат в `public/mobile/loading/` и в установочный precache не входят.

| Цель | Размер | Файлы | Старт до управления |
|---|---:|---:|---|
| standalone ZIP (`VITE_BASE=./`) | 35 МБ распаковано, 24 МБ архив | 204 | не замерялся отдельно; путь `./assets` и `./basis` проверен |
| yandex | около 35 МБ распаковано | - | лимит площадки 100 МБ выполняется с запасом |
| crazygames | около 35 МБ распаковано | - | в 0.9.6 не перемерялся; ориентир 0.9.5: desktop 18,56 МБ, android-эмуляция 17,52 МБ, 0,85 с и 2,14 с |

Для CrazyGames ориентиры Basic Launch: 50 МБ initial, 250 МБ total, 1500 файлов; 20 МБ initial для мобильной главной. Сборка по размеру укладывается в лимиты, но Android-замер 0.9.5 был вплотную к 20 МБ, и это эмуляция Chromium, а не физический телефон. Переснять на реальном устройстве перед заявкой.

## Release checks

Run the full release checklist in [release-checklist.md](release-checklist.md). Minimum gate:

```bash
npm test
npm run build
npm run test:precache
npm run check:platforms
VITE_PLATFORM=yandex npm run build
VITE_PLATFORM=vk npm run build
VITE_PLATFORM=crazygames npm run build
VITE_PLATFORM=standalone VITE_BASE=./ npm run build
npm run build
```

Check that platform builds omit `menu-credit`, external links and `dist/telegram-web-app.js`, and that `VITE_BASE=./` keeps every asset path relative and skips service worker registration. Finish with a standalone build so `dist/` matches the default deployment. Do not commit `.env.local` or platform credentials.
