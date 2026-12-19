# The Backrooms

By **Anatoly Kulishov**. A liminal first-person game inspired by [The Backrooms](https://en.wikipedia.org/wiki/The_Backrooms).

Default start: **Level 0** (yellow modular rooms). Classic house/lab tech demo: open with `?classic=1`.

## Play locally

Use Node.js 22.23 or newer and npm. Needs WebGL 2. Keyboard and mouse in desktop Chrome, or touch in landscape on a phone or tablet.

```sh
npm ci
npm run dev
```

On the same Wi-Fi, run `npm run dev -- --host 0.0.0.0` and open Vite’s Network URL on the phone.

### Touch controls

Turn the device sideways and tap **Enter**. Drag the left stick to walk and push it to the edge to sprint. Swipe the scene to look around.

- Tap **Portal** while aiming at a clear wall. For a local pair, tap **Link** on the first wall and **Portal** on the second. **Clear** closes portals.
- Tap **Use** to interact and **Jump** to jump.
- Tap **Item** to switch equipment. Tap **Inspect**, swipe horizontally to turn the item, then tap **Inspect** again to finish.
- Upper-left buttons: pause, sound, lighting. Turning upright pauses. Rotate back and tap **Resume**.

### Keyboard and mouse

Open the address Vite prints and click **Enter**. Aim at a clear wall. When the ring turns green, left-click and walk through.

| Controls | Action |
| --- | --- |
| WASD · Mouse · Shift · Space | Move, look, sprint, jump |
| Left-click · Right-click · R | Open a portal, link two local walls, clear portals |
| E | Interact |
| Mouse wheel · Hold F and scroll | Switch items, inspect an item |
| L · Esc | Cycle lighting, pause and release the mouse |
| M | Mute or restore sound |

Sound starts at your last volume, or 80% on first play. If the browser blocks autoplay, click the window or press **M**. Volume is in the main menu.

To regenerate synthesized audio after editing, run `node tools/sound-bank.mjs` (FFmpeg with libopus). Check with `npm run build && node tests/audio.mjs`.

`npm test` for unit tests. `npm run build && node tests/mobile.mjs` for touch in Chrome mobile emulation. `npm run build` → `dist/`, then `npm run preview`.

## Stack

[Three.js](https://threejs.org/), [Rapier](https://rapier.rs/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vite.dev/), [Barlow Condensed](https://github.com/jpt/barlow), [IBM Plex Mono](https://github.com/IBM/plex) via [Fontsource](https://fontsource.org/).

Level 0 wallpaper: [Yasu's Backrooms Material Pack](https://github.com/avbr1982-png/yasus-backrooms-materials) by @mvyasu (CC BY 4.0), resized to 2048 and converted to WebP. See `public/artwork/level0/ATTRIBUTION-yasu-wallpaper.txt`. Ceiling: [amini-allight/backrooms-textures](https://github.com/amini-allight/backrooms-textures) (CC0). Carpet: ambientCG Carpet011 (CC0).

Repo: [github.com/anatoly-kulishov/backrooms](https://github.com/anatoly-kulishov/backrooms) (private).
