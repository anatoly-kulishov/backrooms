# Platform builds and moderation rules

`VITE_PLATFORM` selects the target: `standalone` (default), `yandex`, `vk` or `crazygames`. `VITE_TELEGRAM=1` stays a separate flag for the dedicated Telegram Mini App build and is ignored on other platform targets. `VITE_CONTENT_MODE=demo` hides post-release levels in menus and level selection while keeping their saves and unlocks intact; default `full` shows every registered level.

## Commands

Build the regular PWA:

```bash
npm run build
npm run test:precache
```

Build for Yandex Games, VK or CrazyGames:

```bash
VITE_PLATFORM=yandex npm run build
VITE_PLATFORM=vk npm run build
VITE_PLATFORM=crazygames npm run build
```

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

The GitHub credit in the top bar is removed from the HTML during platform builds and hidden at runtime through `html.no-external-links`. No Telegram bot, donation or third-party links exist in the game UI.

## PlatformAdapter

`src/app/platform.ts` defines `PlatformAdapter` and four implementations. `createPlatformAdapter()` reads `VITE_PLATFORM`; `src/start.ts` creates one adapter and wires it to the shell:

- `init()` loads the platform SDK script and falls back to localStorage when the SDK is blocked or unavailable.
- `gameplayReady()` runs when the menu is painted; `gameplayStart()` and `gameplayStop()` follow controller mode changes.
- `onPause()` merges SDK lifecycle events with visibility and blur into the existing pause and audio suspension path.
- `getLanguage()` drives the default English/Russian language when the player has no saved choice.
- `saveData()` and `loadData()` mirror campaign state through `bindPlatformCampaignSync()` in `src/app/platform-saves.ts`. The game remains playable with localStorage if platform storage fails or is full.
- `showInterstitial()` and `showRewarded()` resolve `false` on missing SDK, `adError`, rejected requests or missing ad fill. `showRewarded()` never grants a reward on standalone builds. `AdScheduler` in `src/app/ads.ts` shows at most one results-screen interstitial per two minutes on store builds, stores the last timestamp in `sessionStorage` under `backrooms.ad.lastShown`, and never requests ads on standalone, Telegram or developer previews.

SDK scripts are loaded only on the matching platform target: `https://yandex.ru/games/sdk/v2`, `https://unpkg.com/@vkontakte/vk-bridge/dist/browser.min.js`, `https://sdk.crazygames.com/crazygames-sdk-v3.js`. CSP for a platform host must allow its own SDK origin. API details still need checking against the current platform documentation before submitting.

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
