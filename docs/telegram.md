# Telegram Mini App

Use the regular site at `https://backrooms-rose.vercel.app/` for the PWA. The Telegram preview uses `https://backrooms-rose.vercel.app/tg/` or `https://backrooms-rose.vercel.app/?tg=1` after the updated build is deployed. A plain browser can open either preview without the Telegram bridge. The Telegram target is available only in standalone builds (`VITE_PLATFORM=standalone`, the default); other platform builds remove the Telegram SDK and preview entry.

## Production setup

Create a separate Vercel project for this repository with `VITE_TELEGRAM=1` in its build environment. Set the build command to `npm run build`, the output directory to `dist`, and attach the Telegram hostname. Use `https://telegram.backrooms.example/` as a placeholder for that hostname. Keep the existing PWA on its own origin so a Mini App never starts under a previously installed PWA service worker. For a temporary test with the existing host, use `https://backrooms-rose.vercel.app/tg/`.

In [@BotFather](https://t.me/BotFather), open `/mybots` and select the bot. Set **Bot Settings > Menu Button > Configure Menu Button** to the production Telegram URL, with `Play` as its label. For the main Mini App profile button, use **Bot Settings > Configure Mini App > Main Mini App** and set the same HTTPS URL. The direct link for a main Mini App is `https://t.me/<botusername>?startapp`. This build has no bot server, login or payments. [Telegram Mini Apps reference](https://core.telegram.org/bots/webapps)

## Bot profile

Bot name, English and Russian descriptions, and the menu button live in `telegram/profile.json`. The avatar is `telegram/avatar.png` (512 x 512), generated from `telegram/avatar.svg` in the favicon style. Run `node scripts/telegram-profile.mjs` to print the BotFather-ready copy and character counts, or apply the Bot API fields with `TELEGRAM_BOT_TOKEN=... node scripts/telegram-profile.mjs --apply`. See [telegram/README.md](../telegram/README.md) for the full checklist.

Do not add bot commands: the bot has no command server, so `/start` and custom commands would not answer. The Mini App button is the whole interaction.

## Local verification

Run `npm run dev`. Open `http://127.0.0.1:5173/?tg=1&telemetry=1` for the bridge-free Telegram layout. The menu exposes language, sound, comfort and graphics before loading the world. **Settings > Audio** has effects, voice and music channels, mono audio, subtitle size and sound captions. **Settings > Gameplay** has field of view, invert look, camera sway, found footage, Hide HUD, crosshair color, key bindings on desktop and Practice mode without the Being. **Settings > Graphics** has quality and Film grain strength. Photo mode and touch lean buttons are available on touch controls. Mobile profiles load the smaller KTX2/Basis surface maps and WebP remains the fallback. Use `?tg=1&quality=low&telemetry=1` to exercise the low graphics profile, or choose **Graphics** in Settings. If the world is already loaded, the menu offers to reload and apply the new profile. A physical Telegram client needs an HTTPS staging preview reachable from the device.

| Client | Checks |
| --- | --- |
| Telegram iOS | Start once from portrait and again from landscape. Check safe areas, orientation changes, the first audio cue, minimise and resume, and repeated Back presses. |
| Telegram Android | Move with the left stick and look with a swipe on the right at the same time. Verify pause, Back, swipe-to-minimise in the menu and fullscreen. |
| Telegram Desktop | Select **Start game**. The level starts as soon as it loads; move the mouse to look and use the screen edges to turn. Test WASD, Escape and Back. |
| Telegram Web | Test the same desktop controls and check that landscape play remains accessible without native fullscreen support. |
| Regular desktop and Android browsers | Confirm that the Telegram SDK stays absent. Install the PWA, wait for its service worker to activate, disable the network and reload. Open the menu and start the level offline. |

Open **Controls** from the title menu at any time. In **Pause**, review the current level, objective and run time, and open **Journal** to revisit clues. **Save report** is available on the results screen and downloads a local run report. Test the order of Back on each screen. It should close the open dialog first, then return from pause to the title menu. When loading, Back cancels the queued start. On touch, turning the device upright pauses the level. Turn it sideways and tap **Resume**.

Use a new WebView session or fresh browser context for cold measurements. Enable `telemetry=1` and collect `backrooms:shell-menu-ready`, `backrooms:start-intent`, `backrooms:first-play-frame` and `backrooms:game-ready` from the Performance panel; `window.__backroomsVitals` and the periodic `[backrooms] metrics` samples include Web Vitals, WebGL context-loss counters and GL errors without sending data off the device. The Telegram menu target is a visible, enabled Start button within 2.2 seconds from navigation. The menu should require no game chunk, model, sound bank or splash video. Record bytes and time separately until the visible menu, from Start until the first controllable frame, and for background loading. The earlier Chrome baseline used an 844 × 390 viewport, DPR 2, SwiftShader and no throttling. Its local web build took about 8 to 9 seconds to show the menu, transferred 17.97 MB of HTTP bodies without a worker, and transferred 20.44 MB with a worker through the local gzip server. Measure native Telegram clients separately.
