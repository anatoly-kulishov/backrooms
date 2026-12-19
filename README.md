# The Backrooms

By **Anatoly Kulishov**. A liminal first-person game inspired by [The Backrooms](https://en.wikipedia.org/wiki/The_Backrooms).

Level 0: infinite yellow rooms, fluorescent hum, wrong geometry, a wandering Being and a cardboard greeter.

## Play locally

Use Node.js 22.23 or newer and npm. Needs WebGL 2. Keyboard and mouse in desktop Chrome, or touch in landscape on a phone or tablet.

```sh
npm ci
npm run dev
```

On the same Wi-Fi, run `npm run dev -- --host 0.0.0.0` and open Vite’s Network URL on the phone.

### Touch controls

Turn the device sideways and tap **Enter**. Drag the left stick to walk and push it to the edge to sprint. Swipe the scene to look around.

- Tap **Jump** to jump, **Use** to interact with the radio or CRT, and **Crouch** for low ducts.
- Upper-left buttons: pause and sound. Turning upright pauses. Rotate back and tap **Resume**.

### Goal

Seal the looping passage by finding the damp stain and the north room, then return to the start room. Switch on both the radio and the CRT and walk into the blue tape door. The run ends with an ambiguous result and a short stats screen: run time, visited rooms and survived events.

### Keyboard and mouse

Open the address Vite prints and click **Enter**. Walk into the blue tape door outline to clip through the wall.

| Controls | Action |
| --- | --- |
| WASD · Mouse · Shift · Space | Move, look, sprint, jump |
| C · Ctrl | Crouch |
| E | Use radio, CRT and other nearby props |
| M | Mute or restore sound |
| F3 | Toggle debug readout |
| Esc | Pause and release the mouse |

Sound starts at your last volume, or 80% on first play. If the browser blocks autoplay, click the window or press **M**. Volume is in the main menu.

To regenerate synthesized audio after editing, run `node tools/sound-bank.mjs` (FFmpeg with libopus). Greeter voices live in `src/app/greeter.ogg` with timings in `src/app/greeter.json`; rebuild them with `npm run voices` (needs `uv` for `uvx edge-tts` and FFmpeg with libopus).

`npm test` runs unit tests. `npm run build` type-checks and writes `dist/`, then `npm run preview` serves it locally.

To rebuild streamed furniture models, run `npm run furniture` with Blender installed.

Telegram Mini App setup, local `/tg/` preview and the dedicated build (`VITE_TELEGRAM=1`) are described in [TELEGRAM.md](TELEGRAM.md).

## Stack

[Three.js](https://threejs.org/), [Rapier](https://rapier.rs/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vite.dev/), [Barlow Condensed](https://github.com/jpt/barlow), [IBM Plex Mono](https://github.com/IBM/plex) via [Fontsource](https://fontsource.org/).

Level 0 wallpaper: [Yasu's Backrooms Material Pack](https://github.com/avbr1982-png/yasus-backrooms-materials) by @mvyasu (CC BY 4.0), resized to 2048 and converted to WebP. See `public/artwork/level0/ATTRIBUTION-yasu-wallpaper.txt`. Ceiling: [amini-allight/backrooms-textures](https://github.com/amini-allight/backrooms-textures) (CC0). Carpet: ambientCG Carpet011 (CC0).

Repo: [github.com/anatoly-kulishov/backrooms](https://github.com/anatoly-kulishov/backrooms) (private).
