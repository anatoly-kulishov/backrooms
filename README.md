# The Backrooms: Endless Survival

By **Anatoly Kulishov**. A liminal first-person game inspired by [The Backrooms](https://en.wikipedia.org/wiki/The_Backrooms).

The game takes place in Level 0. A fresh run begins in a real-world stockroom: the service door at the far end is a real noclip point that drops you into the yellow rooms. Found-footage mode adds a VHS overlay, timecode, grain, battery drain, tape hiss and gentle handheld camera sway. The Being follows sound and sight. Break its line of sight, crouch to quiet your steps and back away when it winds up. It knocks or scrapes in the dark before it appears and can make the lights flicker nearby. A successful escape from a chase gives you a short regroup window, and it gets interrupted if the Being reaches you again.

![The Backrooms](docs/media/readme/cover.jpg)

## Play

- Browser and PWA: [backrooms-rose.vercel.app](https://backrooms-rose.vercel.app/)
- Telegram Mini App: [@backrooms_level0_bot](https://t.me/backrooms_level0_bot)

## Gameplay

<table>
  <tr>
    <td><img src="docs/media/readme/start.gif" width="240" alt="Survival start room"></td>
    <td><img src="docs/media/readme/chase.gif" width="240" alt="Being chase in Survival"></td>
    <td><img src="docs/media/readme/halls.gif" width="240" alt="Generated halls in Survival"></td>
  </tr>
  <tr>
    <td align="center">Survival start</td>
    <td align="center">Being chase</td>
    <td align="center">Generated halls</td>
  </tr>
</table>

| Stockroom prologue | Level 0 corridor |
| --- | --- |
| ![Stockroom prologue](docs/media/readme/stockroom.jpg) | ![Level 0 corridor](docs/media/readme/corridor.jpg) |
| **Survival start** | **Being** |
| ![Survival start](docs/media/readme/survival.jpg) | ![Being](docs/media/readme/being.jpg) |

## Repository layout

| Path | Purpose |
| --- | --- |
| `src/` | Web game source. `start.ts` is the entry point; layers are `shared/`, `engine/`, `app/`, `level0/` |
| `src/app/` | `boot/` startup and platforms, `assets/` manifest, `audio/`, `campaign/` state and records, `content/` texts and changelog, `ui/` interface |
| `src/level0/` | `world/` seeds and plans, `render/` Three.js scene and models, `game/` rules, AI and modes, `main.ts` orchestrator |
| `public/` | Served assets and PWA files, layout in [public/README.md](public/README.md) |
| `artwork-src/` | Raw art sources, never served |
| `blender/`, `scripts/`, `tools/` | Asset generators, build and verification scripts, dev tools |
| `tests/` | Unit, scenario and architecture tests |
| `docs/` | Documentation map in [docs/README.md](docs/README.md); workflow and best practices in [docs/development/](docs/development/workflow.md) |
| `supabase/`, `telegram/` | Cloud backend and Telegram bot profile |

Development rules and checks live in [docs/development/workflow.md](docs/development/workflow.md) and [docs/development/best-practices.md](docs/development/best-practices.md).

## Play locally

Use Node.js 22.23 or newer and npm. Needs WebGL 2. Keyboard and mouse in desktop Chrome, or touch in landscape on a phone or tablet.

```sh
npm ci
npm run dev
```

On the same Wi-Fi, run `npm run dev -- --host 0.0.0.0` and open Vite’s Network URL on the phone.

Level 0 surface maps load as GPU-compressed KTX2/Basis textures (ETC1S for color/roughness, UASTC for normals, smaller mobile variants); WebP stays as the source and fallback.

Open `/?dev=1` for the in-game developer panel: level and seed jump, live state and performance, teleports to records, controls, exits and the Being, Being freeze and god mode. Press `` ` `` or the panel button to expand and collapse it. `window.__dev` exposes the same API in the browser console.

### Touch controls

Turn the device sideways and tap **Start game**. Drag the left stick to walk and push it to the edge to sprint. Swipe the scene to look around.

- Face a nearby device and tap **Use**. Tap **Jump** to jump and **Crouch** for low ducts.
- Use the upper-left buttons for pause and sound. Turning upright pauses the game. Rotate back and tap **Resume**.

### Campaign

**Level 0** asks for two signals in any order. You can finish with the sound off. Turn on sound captions for directions. After 45 seconds without progress, a clue appears. After 90 seconds, check **Journal** in the pause menu.

| Signal | Where to look | What to do |
| --- | --- | --- |
| Electricity | Follow the damp carpet stain north to the mirrored STOP sign. | Use the switch by the sign to change the light in the next room. |
| Voice | In the starting room, face the doorway beyond the damp stain. Turn left, go through two doorways and turn left again. | Face the cardboard greeter and record its message. |
| Screen | Follow the marks south past the greeter. | Clear the interference on the distant TV. |

Once you have two signals, look away from the looping passage and leave it clear. When it seals, return to the starting room. Turn on the radio and TV, face the blue tape door and walk forward. The radio can draw the Being to the exit. The door ends the run.

The third signal unlocks a bonus recording. With both devices on, use the radio to cycle through 88.3, 96.7 and 103.1 MHz. Match the symbol on the radio to the one on the TV. Pressing **Use** once more after the last station turns the radio off. Turn it back on before leaving.

### Level 0 depth

The generated halls change across six depth stages. As you travel farther from the starting rooms, lights dim, the hum shifts and furniture tilts and sinks. The same seed gives each room the same depth.

The entry room is a double-width hall with a central film-style mound of old furniture: stacked warm wooden chests under a tilted CRT television facing the spawn, two pale sofas and a wooden chair piled on the left, a pale cabinet with a chair behind-right, and an armchair, a wooden chair and a small table on the floor in front, on the chevron wallpaper carried into the pole room. The next room has leaning utility poles with missing-person flyers, matching the film location, followed by the north rooms with the mirrored STOP sign. The east wing holds a plain wall hatch in the south-west corner of the north-east room: a dark rectangular opening high in the wallpapered wall with no metal frame or grille, a simple ladder up to it, and a dark raised low passage with a flat floor and no steps that crosses the wall into the north room and descends by a second ladder; there are two hazmat walkers carrying a black case across the hub room, a laundry chute with a skewed corridor portal, a dinner room with three seated figures built from Microsoft Rocketbox avatars, a laid table, ladderback chairs and an open refrigerator holding a severed head, and a showroom fragment with shelves, price tags and the Ottoman Empire sign. On seed 42 the named rooms sit at their reference cells: chute (4,0), hub (4,1), vent (4,2), showroom (5,0) and dinner (5,2); every other seed shuffles the eight non-entry named sites across the authored cells while the entry stays at (0,0). Footprints in the armchair room lead from the south doorway toward the chair. Deeper generated rooms add architectural glitches: leaning wall panels, intersecting arches, ceiling-sweeping fused furniture piles, loose stop signs, hanging ceiling tiles, a bare tube and dark ceiling holes. The prologue stockroom shows the glowing wall slit, the breaker panel and the store sign. The set pieces use authored GLBs with credits in `docs/assets.md`. The same raised wallpapered vent shafts, with a hatch and ladder, also recur occasionally in generated halls.

<details>
<summary>Optional route spoiler</summary>

After recording the screen signal, walk into the flickering CRT in the far halls. It sends you to Level -0, a dim version of the same route. Head back toward the starting rooms to return to Level 0.

</details>

### Survival

The public entry opens **Survival** on Level 0: after the stockroom prologue the run starts in the Level 0 entry room at the spawn view. There are no signals, objectives or exits. Most doors loop into a random clear generated room, while radios, TVs, switches and notes remain interactive. Cardboard greeters still speak when you approach, but there is nothing to record. Keep moving, break line of sight and stay out of the Being. Pressure grows without a ceiling from the first 90 seconds, so the Being, encounters and chases speed up and the regroup window shortens smoothly. Generated plain rooms may repeat the armchair, a radio or a CRT station.

Low passages are unlit and safe from the Being, but a hound can enter them. Standing in a low passage for 7 seconds brings the hound after a warning at 4 seconds. If the Being is chasing you when you enter a low passage, it whistles and calls the hound in 1.5 seconds. Escaping the passage makes the hound dissolve and lose the trail. The wall hatch and its raised passage follow the same hound rules, and the Being no longer tries to climb into them. The same raised shafts recur in generated halls and follow the same rules. Distant rooms stay dark until you approach, and wall switches darken only the room on their own circuit. A dark room shortens the Being sight range; close proximity still gives you away. A powered radio or TV pulls the Being off a chase and pins it to the device. Noticing a changed room steadies your hands and quiets your steps for 20 seconds. Facelings, Smilers, Hounds and Skin-Stealers roam the generated halls here too, and a lunge from one gives the Being a fresh bearing on that spot. Standing still while crouched hides you from the Being and starts a 7 second breath hold; the gasp that follows gives you away. Some generated rooms hold a takeaway bottle of almond water on a crate. Picking it up quiets your steps for 30 seconds and stores a bottle, up to 3; pressing G drops one as a decoy that pulls the Being to the sound for 22 seconds. At 60, 180, 360 and 600 seconds the halls dim and fog thickens, while runs award Survivor, Veteran and Wanderer badges at 2 minutes, 5 minutes and 15 visited rooms. First runs show tips about low passages, breath holding and almond water.

The best time is stored separately from campaign records and cleared by **Reset progress**. The run URL keeps `?survival=1&seed=<n>`, and the results screen shows run time, rooms and chases. Campaign levels remain available through development URLs with `?dev=1`.

### Level 0 records and the white door

Eight optional records sit in the core, wing and north room. Press **E** to collect them and read the texts in **Journal**:

| Record | Where to look |
| --- | --- |
| M.E.G. notice | On the south wall of the starting room, left of the blue tape door. |
| Almond water | On a low crate in the room east of the starting room. Drinking it softens your footsteps for 30 seconds. |
| Wanderer's diary | On a crate in the south-east corner of the armchair room. |
| VHS tape | On the crate in the east room. |
| ASYNC field log | On the wall shelf in the north part of the far wing. |
| Voice recorder | On the floor in the armchair room. Playing it lures the Being to the recorder in Survival or sends it to investigate in the campaign. |
| ASYNC memo | On the dinner table. Reading it makes the Being investigate your position. |
| M.E.G. directive | On the north crate in the northern room. Reading it quiets your steps for 20 seconds. |

The greeter speaks recorded greeting lines in 14 languages. When the language differs from the caption language, the subtitle shows the original line and its translation. The white door on the south wall of the far south-east wing room opens an alternate ending back to reality once you carry all three ASYNC records: the field log, the M.E.G. notice and the VHS tape. The blue tape door gives the standard ending. Pale watchers, Smilers, Hounds and Skin-Stealers also appear now and then in the generated halls. Watchers and Smilers vanish when approached or stared at. A Hound follows loud steps and loses a crouched, quiet player. A Skin-Stealer repeats your voice from the dark and vanishes when you get close.

### Progress and results

Escaping Level 0 saves your best time. **Replay seed** starts the same layout again. **New run** changes the seed. A seed fixes the layout for a generator version, including doorways, partitions and pillars in the Level 0 core rooms and east wing; seed 42 keeps the reference layout. The Being still reacts to how you play.

The game stores checkpoints and records in the browser. **Continue run** restores the last safe position, device states, journal and elapsed play time. Loading gives you a 20-second break from pursuit. If a new generator version cannot load a checkpoint, you keep your unlocked levels and past records. Before your first win, the first capture in a run returns you to the latest signal or the starting room. A second capture ends that run.

Version 0.9.3 removes Pipe Dreams, Poolrooms, Engine Room and Abandoned Office from the campaign. Level 0 and Freight Depot keep their saved progress and records. An old depot checkpoint at a power switch resumes in the receiving room and keeps the elapsed time. Version 0.9.4 fixes waypoint labels: the arrow always names its actual target, while the far-zone danger warning stays separate. Version 0.9.5 adds the Credits and licenses screen, puts the Reduce flashing switch into the first-launch notice, removes the duplicate Settings menu button and keeps CrazyGames builds ad-free until Full Launch. Version 0.9.6 makes Survival the public entry after the prologue, adds the hound summon whistle and dissolve effect, restores per-room switch lighting and distant room darkness, repeats armchair, radio and TV props in generated halls, and adds loop videos to the title menu and loading screen with lightweight mobile versions. Version 0.9.7 rebuilds eight key Level 0 and prologue objects in Blender with PBR materials and mobile copies, replaces flat lore placeholders with authored M.E.G. and ASYNC prints, wall stencils and a new prologue poster, and ships separate Russian and English lore atlases. Version 0.9.8 replaces the Level 0 ladder tunnel, furniture pile with CRT and hazmat pair with authored CC0 and CC BY models, packs the furniture into one mesh with a shared atlas, and ships optimized desktop and mobile copies. Version 0.9.9 removes the unused Navigation hints setting from Gameplay, replaces the drawn faces on the pole-room missing flyers with printed photo portraits, and closes the low-tunnel exploit that let players reset the hound timer by stepping to the passage edge. Version 0.9.10 removes the voice recording prompt from Survival, drops the More collapse from pause and refreshes pause copy and credits when the language changes, and removes hidden daily and level picker leftovers, unused copy and legacy sprites. Version 0.9.11 adds Photo mode from Pause and on touch devices, Look Back on X with matching prompts and audio, corner lean on Q and E, a Hide HUD setting, an endless window in the pole room, dark metal ventilation ducts and a warmer film grade. The VHS look now runs in the render shader on every quality profile and reaches saved photo frames, while the camera adds strafe roll, step bob, landing dip and a smooth Look Back turn. Touch devices gain lean buttons and photo zoom, graphics settings add a Film grain slider, and a dark silhouette sometimes crosses the endless window corridor. Version 0.9.12 compresses the five store screenshots to 1.4-1.6 MB at 1920x1080 so they fit the 3 MB upload limit of storefronts; the script `scripts/shrink-store-png.py` runs as part of `npm run capture:store`. Version 0.9.13 removes the Freight Depot from the game, assets and trailer, so the campaign and the blue tape ending stay on Level 0. Pause gains an interactive Level 0 map with zoom, pan, exploration tracking and a separate prologue stockroom panel that shows the live player marker during the intro. Version 0.9.13 also fixes visual details: the survival HUD labels are centered, the showroom sign is fixed to the wall and its bookcase price tags say BOOKCASE, missing-person flyers wrap around the poles without clipping, the pole-room window gets a deeper frame and corridor view, the ventilation shaft is rebuilt as a wallpapered chase to the ceiling with a taller crawl clearance, low passages and generated walls are wallpapered, carpet floor risers and stray carpet stains are gone, camera recording LEDs sit on the CCTV housings, survival replays roll a fresh seed, and practice mode hides the run timer. Version 0.9.14 shuffles the eight named rooms across authored cells per seed and rebuilds the wing dinner room with a laid table, GLB ladderback chairs, ready seated Microsoft Rocketbox avatars and a realistic severed head in the open refrigerator. The ventilation shaft ladder descends back from the top landing, generated blue tape doors work in Survival too, the ASYNC observation camera sits on a proper tripod mount, and Level 0 is tighter and darker: narrower doorways and corridors, lower beams and soffits, closer fog and room darkness, colder light, louder lamp hum and low pressure audio in tight spaces. Version 0.9.15 removes start stutters with loading-screen prewarm and spare-frame chunk building, adds the Minimal profile and p95 auto quality, adds Show FPS and makes Reduce flashing work on the minimal profile. Version 0.9.16 adds almond water storage up to 3 and a 22 second decoy on G, crouched breath holding with a noisy gasp, time decay at 60, 180, 360 and 600 seconds, Survivor, Veteran and Wanderer badges, compact Survival HUD labels, first-run tips, dust, rare distant silhouettes and chalk tally marks. It also adds three lore records with outcomes, rebuilds the ventilation shaft as a raised low passage with a ladder and no steps, and blocks the Being from the shaft while the hound is summoned there. Version 0.9.17 rebuilds the entry-room furniture pile closer to the film with stacked warm chests, a tilted CRT, piled sofas and chairs, doubles the entry hall width by joining the neighbouring fixed cell, brightens and warms Level 0 light and fog toward the film references, and recaptures the loading still and loops for it, gives halls watchers dark-tinted hazmat clones instead of procedural silhouettes, and fixes Being routing, stalled chases, noise-driven search flicker and twitching in the entry furniture pile. Version 0.9.18 rebuilds the entry furniture pile closer to the film and widens the entry hall, warms and brightens Level 0 light and recaptures the loading still and loops, adds recurring raised vent shafts in generated halls and smooth camera-safe ladder transitions, removes the raw Skin-Stealer and dark silhouette while thinning ambient watchers, makes the Being harder to evade in Survival, and adds the Camera shake slider, Toggle crouch, input buffering and layout-aware key labels. Version 0.9.19 replaces the vent ladder with a wooden one, reworks footstep animation and sound for the hound, the Being and the hazmat pair, lets the vent hound climb the ladder and lengthens the upper tunnel to 3.1 m, and adds a portrait phone title layout with a dedicated portrait loop. Version 0.9.20 adds the dev model podium (`npm run podium`): a `/podium.html` page that lists Level 0 GLB models, shows their dimensions and material settings, and lets you tune transforms and materials without starting a level.

Results include active play time, signal order, unique rooms, chases, escapes and events you noticed and survived. Best times are separate for each level, generator version and difficulty. Finish unseen for **Unseen**, collect all three signals for **Explorer**, notice an anomaly for **Observer** or escape a chase for **Runner**.

**Save report** on the results screen downloads `backrooms-<level>-<seed>.json` locally. The report includes the result, checkpoint journal, up to 512 recent gameplay events from the current session, and a snapshot of frame, rendering, streaming and navigation costs. Add `?telemetry=1` to the URL for periodic console samples, WebGL context-loss counters and Core Web Vitals samples (`window.__backroomsVitals`), or use **F3** and `?dev=1` in game.

### Keyboard and mouse

Open the address Vite prints and click **Start game**. The level starts as soon as loading finishes. If the browser blocks mouse capture, move the mouse over the scene to look around; the screen edges also turn the view. The version button in the top bar opens the in-game changelog.

| Controls | Action |
| --- | --- |
| WASD · Mouse · Shift · Space | Move, look, sprint, jump (default bindings, remappable in Settings > Gameplay) |
| C · Ctrl | Crouch |
| X | Look back (default binding, remappable in Settings > Gameplay) |
| Q · E | Lean left and right (remappable in Settings > Gameplay) |
| F | Use the nearby device you are facing |
| G | Drop an almond water decoy in Survival (remappable in Settings > Gameplay) |
| M | Open the map and pause the run |
| Shift+M | Mute or restore sound |
| F3 | Toggle debug readout |
| Esc | Pause and release the mouse |

**Map** in Pause shows authored Level 0 rooms, explored halls, offices and the prologue stockroom. Drag to pan, use the wheel or pinch to zoom, or open it with **M** during a run. The prologue stockroom panel tracks your position until the fall into Level 0.

Pause has **Photo mode**: it freezes the scene, hides the HUD, lets you fly the camera with WASD, drag to look, zoom with the wheel, toggle a rule-of-thirds grid with G and save a PNG frame. On touch devices the photo camera uses on-screen move, height and zoom buttons with drag look. Touch controls also include hold-to-lean buttons. **Settings > Graphics > Film grain** controls grain and tape noise strength. **Settings > Gameplay > Hide HUD** hides the normal HUD during play.

Sound starts at your last volume, or 80% on first play. If the browser blocks autoplay, click the window or press **M**. Master volume is in the main menu; **Settings > Audio** adds separate effects, voice and music levels, mono audio and subtitle size. During the intro, pause and choose **Skip intro** to leave the stockroom at once.

Starting a level shows a loading screen with the current stage, progress bar, rotating tips and **Cancel**. Rendered stills crossfade in the background, then a pre-rendered five-second doorway loop plays while the level builds. The loop is disabled when reduced motion, **Reduce flashing** or Save-Data is enabled, or when the browser is offline. On touch devices and in Telegram the splash uses lighter mobile stills and menu posters. The PWA installs only the app shell and first frame up front, then warms level models, textures and audio in the background after the menu opens.

### Settings

Settings opens from the top bar and has four tabs: **Profile**, **Gameplay**, **Graphics** and **Sound**. On desktop the tabs sit on the left; on narrow screens they stay on top. The dialog keeps a stable height when switching tabs.

- **Profile**: nickname, cloud sync status, **Sync now** and **Reset progress**. Reset clears checkpoints, unlocked levels, records, the Survival best time and collection, keeps settings, clears the saved intro flag and returns the next run to the stockroom prologue.
- **Audio**: sound, master volume, effects, voice and music volume, mono audio, sound captions and subtitle size (Small, Normal, Large, Extra large). Mono audio downmixes spatial cues for one-ear or single-speaker setups.
- **Gameplay**: look sensitivity, field of view, invert vertical look, key bindings, reduce flashing, found footage, camera sway, **Camera shake** from 0 to 100%, **Toggle crouch**, crosshair color, real-world intro, **Hide HUD** and practice mode. Found footage controls the VHS pass and the REC readout; Hide HUD hides the timer, crosshair, captions and camcorder while playing. Practice mode keeps the Being dormant and marks the run as non-record: checkpoints, records and leaderboards stay untouched. Camera sway can be turned off while keeping the VHS overlay, camera shake defaults to 100% (0% with reduced motion) and scales impact trauma such as vent landings, and the crosshair can be white, amber or cyan. Select an action in **Keys**, then press a key; a conflicting key swaps with the other action, while labels follow the active keyboard layout. Esc, F3 and M stay fixed. The controls cheat sheet and title help follow the current bindings. Use and Jump buffer for 0.15 seconds so a short press before landing is not lost.
- **Graphics**: quality preset (Auto, Minimal, Low, Balanced, High), **Film grain** strength from 0 to 100% and **Show FPS**. The FPS meter shows FPS, average and worst frame time, the active profile, resolution scale and draw calls while playing. Quality applies after reloading the game and steps down automatically on slow frames; the grain slider and FPS toggle take effect at once. Minimal renders without the post chain, normal maps, shadows, env map and extra lights, and uses compact mobile assets on weak devices.

To regenerate synthesized audio after editing, run `node tools/sound-bank.mjs` (FFmpeg with libopus), then rebuild the mobile audio copies with `python3 scripts/build-mobile.py`. The title track is the external Creepy (CrEEP) by TokyoGeisha; the synthesized title loop in the script runs only with `--title` and overwrites `src/app/audio/title.ogg`. Greeter voices live in `src/app/audio/greeter.ogg` with timings in `src/app/audio/greeter.json`; rebuild them with `npm run voices` (needs `uvx edge-tts` and FFmpeg with libopus; it also refreshes the mobile copies).

`npm test` runs unit tests. `npm run build` type-checks and writes `dist/`, then `npm run preview` serves it locally. `npm run test:precache` builds the PWA and runs integration tests against the generated `dist/sw.js`: install precache, failed install and MP3 fallback caching. `npm run check:platforms` builds every store target and verifies the store rules for links, SDK files and relative paths. `npm run smoke` runs the production build through headless Chromium: first-launch notice, menu dialogs, level start and KTX2/Basis texture decoding without a WebP fallback. `npm run smoke:levels` loads Level 0 through the dev explorer. The release checklist and platform build commands live in [docs/release/release-checklist.md](docs/release/release-checklist.md).

To rebuild streamed furniture models, run `npm run furniture` with Blender installed. See [docs/assets.md](docs/assets.md) for the greeter and almond water bottle generators. Wall plates and carpet stain decals are rebuilt with `npm run props`. Level 0 wall, carpet and ceiling maps are rebuilt with `python3 scripts/build-level0-surfaces.py`. Level 0 wall, carpet and ceiling maps ship as GPU-compressed KTX2/Basis files with desktop and mobile variants; the WebP files stay as the readable source and load fallback. Rebuild them with `python3 scripts/build-ktx2.py` after generating the WebP maps (needs KTX-Software 4.4+ `ktx`, or set `KTX_BIN`). Optimized chairs and the textured pack props are rebuilt from `artwork-src/level0/` with `python3 scripts/optimize-models.py` (uses `@gltf-transform/cli` via `npx`) and keep near-lossless textures and meshopt geometry. Regenerate the extracted CC BY props with `python3 scripts/build-backrooms-props.py && python3 scripts/optimize-models.py`.

Store texts, age answers and submission checklist for Telegram, Yandex Games, VK, CrazyGames and itch.io live in [docs/release/store-listing.md](docs/release/store-listing.md). Telegram Mini App setup, local `/tg/` preview and the dedicated build (`VITE_TELEGRAM=1`) are described in [docs/telegram.md](docs/telegram.md). Platform builds (`VITE_PLATFORM=yandex|vk|crazygames|standalone`, optional `VITE_BASE=./` for ZIP hosting), the shared `PlatformAdapter` and moderation rules are described in [docs/release/platform-builds.md](docs/release/platform-builds.md). Content notes for age ratings live in [docs/game/content-rating.md](docs/game/content-rating.md), privacy in [docs/privacy.md](docs/privacy.md).

Cloud records and progress sync are optional. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` and deploy the SQL migrations and Edge Function described in [supabase/README.md](supabase/README.md). Apply all files in `supabase/migrations/` in filename order. If an older database does not have the `reset_at` column yet, the client keeps syncing without it and falls back gracefully until the migration is applied. Without these variables the game stays fully local and the Records dialog reports that online records are not configured. With cloud enabled, Settings shows the nickname and sync status, and **Records** shows top times with seed replay and personal run stats. Use **Copy run link** after a run to share its level and seed. Cloud sync runs in the background and never blocks startup or gameplay: each request times out after 6 seconds, failed syncs retry after 15 and 30 seconds and then stop until the network returns or Sync now is pressed, and the local save keeps working when Supabase is unreachable. When Supabase is unreachable, the top bar shows a **Local mode** badge (or **No network** when the browser is offline) and highlights Settings; selecting the badge opens the sync panel.

## Stack

[Three.js](https://threejs.org/), [Rapier](https://rapier.rs/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vite.dev/), [Basis Universal](https://github.com/BinomialLLC/basis_universal), [Barlow Condensed](https://github.com/jpt/barlow), [IBM Plex Mono](https://github.com/IBM/plex) via [Fontsource](https://fontsource.org/).

Level 0 wallpaper: [Yasu's Backrooms Material Pack](https://github.com/avbr1982-png/yasus-backrooms-materials) by @mvyasu (CC BY 4.0), resized to 2048 and converted to WebP. See `public/artwork/level0/licenses/ATTRIBUTION-yasu-wallpaper.txt`. Ceiling: [amini-allight/backrooms-textures](https://github.com/amini-allight/backrooms-textures) (CC0). Carpet: ambientCG Carpet011 (CC0).

Textured pack props: [GAME READY BACKROOMS ASSET PACK VOL. 2](https://sketchfab.com/3d-models/game-ready-backrooms-asset-pack-vol-2-4d0ee1ba795140b69288819764db10e8) by Oxygen3D and [Worm Dossier M.E.G Game Ready](https://sketchfab.com/3d-models/worm-dossier-meg-game-ready-e94be6e9166440e69bbfd58be613957e) by NightmareBunny, all CC BY 4.0. See `public/artwork/level0/licenses/ATTRIBUTION-pack-props.txt` and `docs/assets.md`.

## License

Code and game: [PolyForm Noncommercial 1.0.0](LICENSE.md) © 2026 Anatoly Kulishov. You may use, study and modify the project for noncommercial purposes. Commercial use requires separate permission from the author.

Third-party models, textures, fonts and audio stay under their own licenses. Credits and attribution files are listed in [docs/assets.md](docs/assets.md), [docs/asset-rights.md](docs/asset-rights.md) and the in-game Credits screen.

Repo: [github.com/anatoly-kulishov/backrooms](https://github.com/anatoly-kulishov/backrooms) (public). Telegram Mini App: [@backrooms_level0_bot](https://t.me/backrooms_level0_bot).
