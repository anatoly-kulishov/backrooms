# Privacy Policy / Политика конфиденциальности

The Backrooms is a single-player browser game by Anatoly Kulishov. The standalone build can be played offline. No analytics, advertising IDs, tracking pixels or third-party tracking scripts are bundled. The game itself does not embed an advertising SDK; store builds may show interstitial ads only through the hosting platform's own SDK, under that platform's terms and privacy policy.

Игра The Backrooms - одиночная браузерная игра Анатолия Кулишова. Автономная сборка работает офлайн. В игре нет аналитики, рекламных идентификаторов, трекеров и сторонних скриптов слежки. Игра сама не встраивает рекламный SDK; площадочные сборки могут показывать межстраничную рекламу только через официальный SDK площадки на её условиях и по её политике конфиденциальности.

## Data stored on your device / Данные на устройстве

The game stores settings, progress, checkpoints, records, collected notes and the optional nickname in `localStorage` under keys beginning with `backrooms.` (including `backrooms.campaign.v1`, `backrooms.lang`, `backrooms.volume`, `backrooms.volume.effects`, `backrooms.volume.speech`, `backrooms.volume.music`, `backrooms.audio.mono`, `backrooms.captionSize`, `backrooms.cameraSway`, `backrooms.hideHud`, `backrooms.filmGrain`, `backrooms.aimColor`, `backrooms.practice`, `backrooms.keybindings.v1`, `backrooms.quality`, `backrooms.safetyNotice`). The last interstitial ad timestamp is kept in `sessionStorage` under `backrooms.ad.lastShown` to enforce the frequency cap. These entries stay in your browser and can be removed with **Settings > Reset progress** or by clearing site data.

Игра хранит настройки, прогресс, контрольные точки, рекорды, заметки и необязательный никнейм в `localStorage` под ключами `backrooms.*` (включая `backrooms.campaign.v1`, `backrooms.lang`, `backrooms.volume`, `backrooms.volume.effects`, `backrooms.volume.speech`, `backrooms.volume.music`, `backrooms.audio.mono`, `backrooms.captionSize`, `backrooms.cameraSway`, `backrooms.hideHud`, `backrooms.filmGrain`, `backrooms.aimColor`, `backrooms.practice`, `backrooms.keybindings.v1`, `backrooms.quality`, `backrooms.safetyNotice`). Время последнего показа рекламы хранится в `sessionStorage` под ключом `backrooms.ad.lastShown` для ограничения частоты. Эти данные остаются в браузере и удаляются кнопкой сброса прогресса или очисткой данных сайта.

## Local diagnostics / Локальная диагностика

With `?telemetry=1` and in the developer panel (`?dev=1`), the game keeps runtime samples in memory: frame timing, draw calls, WebGL context-loss and error counters, and Core Web Vitals (LCP, CLS, INP, long tasks), exposed as `window.__backroomsVitals`. These samples are not sent anywhere and disappear when the page closes. **Save report** downloads a local JSON file only when the player clicks it.

При `?telemetry=1` и в панели разработчика (`?dev=1`) игра держит в памяти образцы производительности: время кадра, draw calls, счётчики потери WebGL-контекста и ошибок, а также Core Web Vitals (LCP, CLS, INP, long tasks), доступные как `window.__backroomsVitals`. Эти данные никуда не отправляются и исчезают при закрытии страницы. Кнопка «Сохранить отчёт» скачивает локальный JSON только по нажатию игрока.

## Optional online cloud and leaderboard / Необязательное облако и таблица рекордов

On the standalone website build, when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured, the game can create an anonymous Supabase account and send the nickname, campaign progress, reset timestamp, run results and leaderboard entries to the project's Supabase database to sync progress between devices and show records. The anonymous account identifier is a random UUID. No email, phone number, password, location or contact list is requested. The player can avoid all network requests by not using cloud actions or by playing a build without Supabase configuration. Platform builds (`VITE_PLATFORM=yandex|vk|crazygames`) disable Supabase cloud sync and keep data in localStorage and the platform storage only. For lifecycle events, language and saves, a platform build loads the target platform's official SDK script (`yandex.ru/games/sdk/v2`, VK Bridge or CrazyGames SDK v3); that SDK is governed by the platform's own privacy policy.

На сайте (standalone) при заданных `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` игра может создать анонимный аккаунт Supabase и отправить в базу проекта никнейм, прогресс кампании, время сброса, результаты забегов и записи таблицы рекордов для синхронизации и отображения рекордов. Идентификатор анонимного аккаунта - случайный UUID. Email, телефон, пароль, геолокация и контакты не запрашиваются. Платформенные сборки отключают облако Supabase и используют только localStorage и хранилище площадки. Для событий жизненного цикла, языка и сохранений платформенная сборка загружает официальный SDK целевой площадки (`yandex.ru/games/sdk/v2`, VK Bridge или CrazyGames SDK v3); на этот SDK распространяется политика конфиденциальности площадки.

## Your choices / Ваши действия

- Clear local data: **Settings > Reset progress** or clear browser site data.
- Delete cloud data: reset progress in the app and contact the author if server-side deletion is required.
- Contact: [github.com/anatoly-kulishov/backrooms/issues](https://github.com/anatoly-kulishov/backrooms/issues).

- Очистить локальные данные: сброс прогресса в настройках или очистка данных сайта в браузере.
- Удалить облачные данные: сбросьте прогресс в игре и свяжитесь с автором, если нужно удаление на сервере.
- Связь: [github.com/anatoly-kulishov/backrooms/issues](https://github.com/anatoly-kulishov/backrooms/issues).

This document describes the current build and is not legal advice. Update it if analytics, ads or new SDKs are added.
