# Assets

Private inventory of third-party art used in The Backrooms. Keep URL, license, and local paths in sync when you swap packs.

Source originals for Level 0 textures and unused spare models live in `artwork-src/level0/` outside `public/`, so they are not deployed. Runtime copies stay in `public/`.

The real-world prologue stockroom (`src/level0/prologue.ts`) uses a procedural Three.js shell and runtime canvas textures for concrete, walls, ceiling, cardboard, wood, poster, clock, window and signs. Its desk workstation, chair, printer, water cooler, kiosk, dossier and warning notes use the CC BY pack props listed below.

## Authored pack props

`scripts/build-backrooms-props.py` extracts a selected prop subset from three user-supplied Sketchfab packs into `artwork-src/level0/props/`, then `scripts/optimize-models.py` writes meshopt-compressed desktop GLBs to `public/artwork/level0/props/` and 512 px mobile copies to `public/mobile/artwork/level0/props/`. Each prop is centered on XZ with its base at Y = 0. Attribution is mirrored in `public/artwork/level0/ATTRIBUTION-pack-props.txt`.

| Local files | Source | Author | License |
|---|---|---|---|
| `public/artwork/level0/props/{boxes,broken_crt_monitor,broken_office_chair_1,computer_case,computer_mouse,damaged_boxes,damaged_cardboard_pile,filing_cabinet,keyboard,office_chair,office_table,on_crt_monitor,printer,recorder,stack_of_paper,telephone,trash_can,vhs_tape,wall_cctv_camera,warning_sign_1,warning_sign_2,water_cooler}.glb` | [GAME READY BACKROOMS ASSET PACK VOL. 2](https://sketchfab.com/3d-models/game-ready-backrooms-asset-pack-vol-2-4d0ee1ba795140b69288819764db10e8) (`artwork-src/level0/backrooms_pack_vol2.glb`) | [Oxygen3D](https://sketchfab.com/oxygen3d) | CC BY 4.0 |
| `public/artwork/level0/props/worm_dossier.glb` | [Worm Dossier M.E.G Game Ready](https://sketchfab.com/3d-models/worm-dossier-meg-game-ready-e94be6e9166440e69bbfd58be613957e) (`artwork-src/level0/worm_dossier.glb`) | [NightmareBunny](https://sketchfab.com/NightMareBunny_Officiel) | CC BY 4.0 |
| `public/artwork/level0/props/kiosk_machine.glb` | [Kiosk Machine - Retro Horror Vending Automat](https://sketchfab.com/3d-models/kiosk-machine-retro-horror-vending-automat-300c0c705eea4c0f9d510021c847646f) (`artwork-src/level0/kiosk_machine.glb`) | [ZwiebelGames](https://sketchfab.com/ZwiebelGames) | CC BY 4.0 |

Rebuild the extracted props with `python3 scripts/build-backrooms-props.py && python3 scripts/optimize-models.py`. The prologue, Level 0 lore station and Level 4 office stage load these models via `src/level0/prop-models.ts`; the player sees their procedural placeholders until the textured models arrive.

## Level 0 textures

| Local file | Source | License |
|---|---|---|
| `public/artwork/level0/backrooms-wall-diffuse.webp` / `.ktx2` | [Yasu's Backrooms Material Pack](https://github.com/avbr1982-png/yasus-backrooms-materials) Wallpaper 04 by @mvyasu, 2048 px WebP source in `artwork-src/level0/surfaces/yasu-wall-diffuse.webp`, processed by `scripts/build-level0-surfaces.py` with subtle age mottling and paper fibres; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | CC BY 4.0 |
| `public/artwork/level0/backrooms-wall-normal.webp` / `.ktx2` | same (NormalGL), source in `artwork-src/level0/surfaces/yasu-wall-normal.webp`, blended with faint paper grain by `scripts/build-level0-surfaces.py`; KTX2/Basis UASTC from `scripts/build-ktx2.py` | CC BY 4.0 |
| `public/artwork/level0/backrooms-wall-roughness.webp` / `.ktx2` | same (Roughness), source in `artwork-src/level0/surfaces/yasu-wall-roughness.webp`, smudge variation added by `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | CC BY 4.0 |
| `artwork-src/level0/backrooms-wall-diffuse.png` | [amini-allight/backrooms-textures](https://github.com/amini-allight/backrooms-textures) (legacy spare) | CC0 1.0 |
| `artwork-src/level0/backrooms-wall-normal.png` | same (legacy spare) | CC0 1.0 |
| `artwork-src/level0/backrooms-carpet-diffuse.png` | same (spare) | CC0 1.0 |
| `artwork-src/level0/backrooms-carpet-normal.png` | same (spare) | CC0 1.0 |
| `artwork-src/level0/carpet011-color.jpg` | [ambientCG Carpet011](https://ambientcg.com/view?id=Carpet011) 1K | CC0 1.0 |
| `artwork-src/level0/carpet011-normal.jpg` | same (NormalGL) | CC0 1.0 |
| `artwork-src/level0/surfaces/ambientcg-carpet011-color.jpg` | same source copy used by `scripts/build-level0-surfaces.py` | CC0 1.0 |
| `artwork-src/level0/surfaces/ambientcg-carpet011-normal.jpg` | same (NormalGL) source copy | CC0 1.0 |
| `public/artwork/level0/carpet011-color.webp` / `.ktx2` | Carpet011 color map with subtle wear grading from `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | CC0 1.0 |
| `public/artwork/level0/carpet011-normal.webp` / `.ktx2` | Carpet011 normal map from `scripts/build-level0-surfaces.py`; KTX2/Basis UASTC from `scripts/build-ktx2.py` | CC0 1.0 |
| `public/artwork/level0/carpet011-roughness.webp` / `.ktx2` | Pile roughness derived from luminance and fibre noise by `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | project asset |
| `artwork-src/level0/backrooms-ceiling-tile-diffuse.png` | amini-allight | CC0 1.0 |
| `artwork-src/level0/surfaces/amini-ceiling-tile-diffuse.png` | same source copy used by `scripts/build-level0-surfaces.py` | CC0 1.0 |
| `public/artwork/level0/backrooms-ceiling-tile-diffuse.webp` / `.ktx2` | amini-allight ceiling tile with subtle stain and fibre aging from `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | CC0 1.0 |
| `public/artwork/level0/backrooms-ceiling-tile-normal.webp` / `.ktx2` | Height-derived acoustic tile normal map from `scripts/build-level0-surfaces.py`; KTX2/Basis UASTC from `scripts/build-ktx2.py` | project asset |
| `public/artwork/level0/backrooms-ceiling-tile-roughness.webp` / `.ktx2` | Acoustic tile roughness map from `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | project asset |
| `artwork-src/level0/backrooms-ceiling-light-diffuse.png` | same | CC0 1.0 |
| `public/artwork/level0/bacteria_lifeform.glb` | [Bacteria_lifeform_backrooms](https://sketchfab.com/3d-models/bacteria-lifeform-backrooms-a820e6b211e145a89a012c1c4fa416c4) by timothyOculos | CC BY 4.0 |
| `public/artwork/level0/armchair.glb` | [Backrooms movie armchair](https://sketchfab.com/3d-models/backrooms-movie-armchair-4f3a576de7684c518faded42ad837eed) by ilovedrywallyumm; built from `artwork-src/level0/armchair.glb` with near-lossless WebP for PNG textures, original JPEGs kept, textures capped at 1024 and meshopt geometry | CC BY 4.0 |
| `public/artwork/level0/ladderback_chair.glb` | [Backrooms Movie Ladderback Restaurant Chair](https://sketchfab.com/3d-models/backrooms-movie-ladderback-restaurant-chair-1ce6e2e3f9914fa49e6b20264b52438f) by fordev3d; built from `artwork-src/level0/ladderback_chair.glb` with near-lossless WebP textures and meshopt geometry | CC BY 4.0 |
| `public/artwork/level0/movie_chair.glb` | [Backrooms Movie - Acurrate Chair Movie](https://sketchfab.com/3d-models/backrooms-movie-acurrate-chair-movie-693de82e2d8d41e0b650208c157b23cb) by estefannih7; built from `artwork-src/level0/movie_chair.glb` with near-lossless WebP for PNG textures, textures capped at 1024 and meshopt geometry | CC BY 4.0 |
| `public/artwork/level0/outlet.webp` | Outlet plate from [Backrooms Blender Kit](https://sketchfab.com/3d-models/backrooms-blender-kit-89fad66d968e44aabedf65ac5a06f877) by rjh41; checker background masked to alpha (legacy spare) | CC BY 4.0 |
| `public/artwork/level0/switch.webp` | Toggle plate from the same Blender Kit by rjh41 (legacy spare) | CC BY 4.0 |
| `public/artwork/level0/outlet-detail.webp` | Generated by `scripts/build-prop-textures.py` for crisp outlets | project asset |
| `public/artwork/level0/switch-detail.webp` | Generated by `scripts/build-prop-textures.py` for crisp switches | project asset |
| `public/artwork/level0/stain.webp` | Generated by `scripts/build-prop-textures.py`; irregular carpet stain decal | project asset |
| `artwork-src/level0/mannequiny.glb` | [Mannequiny](https://opengameart.org/content/mannequiny-the-open-3d-mannequin) 0.4.0 (GDQuest / Luciano Muñoz et al.), spare, no longer loaded | CC BY 4.0 |
| `artwork-src/level0/captain_clark.glb` | [Captain Clark](https://sketchfab.com/3d-models/captain-clark-e3d778bf4a7a4cf6a2360d53be60571e) by BALD_0S PLAYZ, scaled to 1.9 m, textures 512 px JPEG, animations Idle/Walk/Run/Kill/CWalk/CIdle kept, spare and not loaded | CC BY 4.0 |
| `public/artwork/level0/window.glb` | [Window [Backrooms]](https://sketchfab.com/3d-models/window-backrooms-3168eac4cca9477e92c4dbc06d9d82f4) by SamelCookie, re-exported: backdrop box replaced by a thin wall plane, silhouettes flattened into the opening and clipped, window centred on X with sill at y = 0.91 and wall face at z = 0 | CC BY 4.0 |
| `public/artwork/level0/mirrored_stop.glb` | `level0_props.zip` pack (user-supplied) | private project asset |
| `public/artwork/level0/field_case.glb` | `level0_props.zip` pack (user-supplied) | private project asset |
| `public/artwork/level0/furniture/*.glb` | Generated by `blender/level0_furniture.py` (`blender/furniture.sh`) | project asset |
| `docs/media/chair-shot.mp4` | Rendered in-engine via `npm run shot:chair` | project footage |

Full waiver text for amini pack: `public/artwork/level0/LICENSE-textures.txt`.

Yasu wallpaper attribution and license text: `public/artwork/level0/ATTRIBUTION-yasu-wallpaper.txt` and `public/artwork/level0/LICENSE-yasu-wallpaper.txt`.

The Being is the Bacteria lifeform mesh, scaled to 2.46 m. Sketchfab CC Attribution assets need author credit. Mannequiny stays in `artwork-src/` as a spare and is not loaded or deployed.

The mobile copies in `public/mobile/artwork/level0/` use the same KTX2/Basis path with smaller source maps. The runtime Basis transcoder in `public/basis/` comes from Three.js (`basis_transcoder.js`, `basis_transcoder.wasm`, Basis Universal, Apache License 2.0).

## Campaign environments

`src/level0/stage-plan.ts` defines the rooms and collision geometry. `src/level0/stages.ts` builds the following project assets in Three.js.

- Level 1 uses concrete panels, steel racks, pallets and crates.
- Poolrooms uses glazed tiles, dry platforms, a drain valve and stairs. A single shader draws the shallow water.
- Level 3 uses pipes, pumps and steel shutters.
- Level 4 Abandoned Office uses textured pack desks, monitors, keyboards, mice, phones, paper stacks, chairs, bins, filing cabinets, water coolers and box stacks while keeping the authored stage footprints and collisions.

All three levels share the existing Being model. Keep its credit in `public/artwork/level0/ATTRIBUTION-sketchfab.txt`.

Freight Depot and campaign-stage props are project assets generated by `blender/stage_props.py` (`blender/stages.sh`). Wall props (`breaker_box.glb`, `pressure_gauge.glb`, `fire_extinguisher.glb`, `lifebuoy.glb`) sit on stage walls near the start and controls; their origin lies on the wall plane and their front faces local +Z. Floor props with matching colliders (`barrel.glb`, `pallet_jack.glb`, `lockers.glb`) are placed by `src/level0/stage-plan.ts` in closed-side corners of stage rooms, away from checkpoints, controls and exits.

| Local file | Role | Notes |
|---|---|---|
| `public/artwork/level1/drain.glb` | Floor drain grates | Replaces the earlier decorative puddles |
| `public/artwork/level1/leak_pipe.glb` | Overhead leak pipes | Placed above drains; ambient drip sound cues the leak |
| `public/artwork/level1/pallet_stack.glb` | Shrink-wrapped cartons on a wooden pallet | Replaces procedural warehouse box stacks |

## Commercial release checks

The non-commercial Caveman Cutout model was removed from the repository. The Level 0 greeter is the project-owned procedural cardboard standee in `src/level0/standee.ts`.

`tools/voice-bank.mjs` generates every greeter line with Edge neural TTS (`uvx edge-tts`), runs it through a band-limited standee-speaker chain and encodes the sprite with FFmpeg. `src/app/greeter.ogg`, `src/app/greeter.json` and `public/mobile/audio/greeter.{ogg,mp3}` are generated by `npm run voices`.

## Splash

| Local file | Role | Notes |
|---|---|---|
| `public/loading/doorway.webp` | Menu poster | Mirrored STOP sign through the north doorway, lit ceiling |
| `public/loading/stockroom.webp` | Loading still / loop poster | First stockroom view down the aisle toward the service door |
| `public/loading/armchair.webp` | Loading still | Movie armchair in the parlor cell, three-quarter front |
| `public/loading/depth.webp` | Loading still | Fluorescent colonnade and CRT in the procedural wing |
| `public/loading/freight.webp` | Level 1 menu poster and loading backdrop | Freight Depot interior, 1600×1000 |
| `public/loading/poolrooms.webp` | Level 37 menu poster and loading backdrop | Poolrooms flooded halls, 1600×1000 |
| `public/loading/engine.webp` | Level 3 menu poster and loading backdrop | Engine Room machinery, 1600×1000 |
| `public/loading/loop.mp4` | Loading loop (H.264) | 5 s seamless handheld sway on the stockroom first-room shot, 1920×1080, CRF 30, no audio |
| `public/loading/loop.webm` | Loading loop (VP9) | Same loop, smaller; starts with the loading overlay, skipped for reduced motion, Reduce flashing and Save-Data |

All loader frames and level posters are rendered in-engine. The loading loop is rendered from the `?splashShot=1` `stockroom` preset frame by frame, not recorded gameplay. It matches the first playable prologue frame, and the prologue props and shaders are warmed under the loading overlay before the fade. Movie stills used as composition references are not shipped. Mobile copies of the posters live in `public/mobile/loading/` at 720×450.

Recapture stills at 2560×1440 WebP ~0.94, supersampled from a 3840×2160 buffer: `npm run splash` (needs `npm run build` first, or a dev server on :5173). Recapture the loop at 1920×1080: `npm run splash:loop`. Presets live in `src/level0/main.ts` (`?splashShot=<name>`, capture-only `shotScale`; `stockroom` is the prologue scene).

## Icons

`public/icons/favicon.svg` is the source mark (yellow wall, dark doorway, ceiling lamp, mirrored STOP). `npm run icons` rasterizes it into `favicon-16/32/48.png`, `apple-touch-icon.png`, `icon-192/512.png` and `icon-maskable-512.png` via `scripts/build-icons.mjs`.

## Title music

| Local file | Source | License |
|---|---|---|
| `src/app/title.ogg` | [Creepy (CrEEP)](https://opengameart.org/content/creepy) by TokyoGeisha | CC0 1.0 |

Loops on splash and in the menu. Stops when a level starts, leaving ambience, footsteps, and heartbeat.

## Rejected / do not use without license check

- ShareTextures Wallpaper 29 - marked "Custom CC0", not treated as CC0 1.0 here.
- Poly Haven Decrepit Wallpaper / Mounted Fluorescent Lights - optional later; not in tree yet.

## Sol note (2026-12-18)

Prefer CC0 carpet; characteristic yellow wallpaper and drop ceiling can stay custom/procedural if a perfect CC0 match is missing. Blender only when a repeating prop needs real UVs - not for splash renders.

## Atmosphere slice

- Heartbeat: synthesized in `Mixer.thump` (no bank sample).
- Props: movie armchair, ladderback chair and a sunk movie chair from Sketchfab GLBs, plus beveled procedural crates and a detailed radio/CRT pair in `src/level0/interact.ts`, outlet/switch plates in the starting room and stains in `src/level0/props.ts`. Level 0 lore and the stockroom prologue add textured CC BY props from Oxygen3D, NightmareBunny and ZwiebelGames.
- Streamed furniture: instanced GLBs from `blender/level0_furniture.py` via `src/level0/furniture.ts` (chair, sofa, table, cabinet, dresser, CRT, boxes, carton). The shader adds procedural wood grain, fabric weave, cardboard flutes, CRT scanlines and roughness variation per material family. Far from the core, furniture gradually sinks, tilts and clips into walls.
- Wall plate and decal textures: run `python3 scripts/build-prop-textures.py` to regenerate `outlet-detail.webp`, `switch-detail.webp` and `stain.webp`. Run `python3 scripts/build-level0-surfaces.py` to regenerate the wall, carpet and ceiling maps from `artwork-src/level0/surfaces/`.
- Ceiling lamps: instanced louvered troffers with working, dim and dead tubes via `src/level0/lamps.ts`.
- Generated spaces: low crawl corridors requiring crouch, pillar halls, partitioned rooms, office clusters, unlit cells, painted wall marks. Ambient watchers (`src/level0/presences.ts`: facelings, smilers, hounds, skin-stealers) are shaped procedural meshes batched by material.
- Campaign stages: `src/level0/stages.ts` adds roughness-mapped concrete, steel and pool tile plus merged wall vents, breaker boxes, conduits, gauges, fire extinguishers, notice boards, pool rings, clocks and floor wear. Each stage survivor in `src/level0/visitors.ts` has a distinct role silhouette, gear, hair/headgear, clipboard or vest and a handheld work lantern with subtle idle motion.
- Wing + silhouette: `src/level0/wing.ts` seed 42, east of noclip exit.
- Guidance: `src/level0/standee.ts` greeter standee with multilingual captions and synthesized speaker lines; `Level0Ambience.distant` schedules synthesized far-off cues (`Mixer.distant`), biased toward nearby standees as chimes or whispers.
- Greeter voices: `src/app/greeter.ogg` (sprite) and `src/app/greeter.json` (offsets), generated by `tools/voice-bank.mjs` (`npm run voices`) with Edge neural TTS, then band-limited and coloured as a cheap standee speaker. Text and language list stay in `src/level0/standee.ts`.

## Mobile variants

Run `python3 scripts/build-mobile.py` from the repository root. The verified toolchain is Python 3.14, Pillow 12.3 with WebP support, and FFmpeg 9.0.2 with libopus and libmp3lame. The script reads the original files and writes only to `public/mobile/`. The original licenses and attribution above still apply.

- `loading/` contains 1280 × 720 `doorway.webp`, `armchair.webp` and `depth.webp` loading stills plus 720 × 450 `freight.webp`, `poolrooms.webp` and `engine.webp` copies of the level posters.
- `artwork/level0/` contains the three chairs and the 24 extracted pack props with meshopt-compressed geometry and WebP textures capped at 512 px. Material bindings, alpha channels and author metadata are retained; desktop keeps 1024 px textures with PNG converted to near-lossless WebP and existing JPEGs untouched. Rebuild both desktop and mobile props from `artwork-src/level0/` with `python3 scripts/optimize-models.py` (`gltf-transform` via `npx`). The script also optimizes `artwork-src/level0/props/*.glb` after `scripts/build-backrooms-props.py` regenerates them. `scripts/build-mobile.py` calls the same pipeline for mobile models.
- `artwork/level0/furniture/` contains compact copies of the streamed furniture models (boxes, cabinet, carton, chair, crt, dresser, sofa, table) with simplified geometry and quantized attributes. Rebuild them with `sh scripts/build-mobile-models.sh` after changing `public/artwork/level0/furniture/*.glb`. `src/app/assets.ts` selects these copies on mobile; the same source attributions apply.
- Wall maps are capped at 768 px. Ceiling and carpet color, normal and roughness maps are capped at 512 px. Normal vectors are renormalized after resizing. The same batches are encoded as KTX2/Basis files (ETC1S for color/roughness, UASTC for normals) by `python3 scripts/build-ktx2.py`, which needs KTX-Software 4.4+ (`ktx` or `KTX_BIN`).
- `audio/` contains mono tracks encoded from the source banks at 24 kHz with target bitrates of 32 kbit/s for Ogg Opus and 56 kbit/s for MP3. The 52 effects and 14 greetings retain the cue offsets in `src/app/sounds.json` and `src/app/greeter.json`. The menu uses the first 12 seconds of the title with fades. If Web Audio cannot decode the preferred format, the mixer tries the alternate format once.
- Run `node --import tsx --test tests/mobile-assets.test.ts` to check model data, profile selection and audio fallback. After a codec or source change, decode both banks in a browser and compare each cue at its original offset, including the final cue.
