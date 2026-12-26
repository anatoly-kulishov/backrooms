# Assets

## Folder layout

`public/artwork/level0/` is split by purpose: `surfaces/` for wallpaper, carpet and ceiling maps (WebP and KTX2), `models/` for standalone GLBs, `decals/` for posters, atlases, plate details and stain, `devices/`, `furniture/`, `props/` and `setpieces/` for their own groups, `licenses/` for attribution and license texts. `public/mobile/artwork/level0/` mirrors the same folders for lighter mobile files.

Private inventory of third-party art used in The Backrooms. Keep URL, license, and local paths in sync when you swap packs.

Source originals for Level 0 textures and unused spare models live in `artwork-src/level0/` outside `public/`, so they are not deployed. Runtime copies stay in `public/`.

The real-world prologue stockroom (`src/level0/render/prologue.ts`) uses a procedural Three.js shell and runtime canvas textures for concrete, walls, ceiling, cardboard, wood, clock, window and signs. Its desk workstation, chair, printer, water cooler, dossier and warning notes use the CC BY pack props listed below. The safety poster uses the authored print texture listed under Level 0 prints.

## Layout

`public/artwork/level0/` is split by purpose: `surfaces/` for wallpaper, carpet and ceiling maps (WebP and KTX2), `models/` for standalone GLBs, `decals/` for posters, atlases, plate details and stain, `devices/`, `furniture/`, `props/` and `setpieces/` for their own groups, `licenses/` for attribution and license texts. `public/mobile/artwork/level0/` mirrors the same folders for lighter mobile files.

## Authored pack props

`scripts/build-backrooms-props.py` extracts a selected prop subset from three user-supplied Sketchfab packs into `artwork-src/level0/props/`, then `scripts/optimize-models.py` writes meshopt-compressed desktop GLBs to `public/artwork/level0/props/` and 512 px mobile copies to `public/mobile/artwork/level0/props/`. Each prop is centered on XZ with its base at Y = 0. Attribution is mirrored in `public/artwork/level0/licenses/ATTRIBUTION-pack-props.txt`.

| Local files | Source | Author | License |
|---|---|---|---|
| `public/artwork/level0/props/{boxes,broken_crt_monitor,broken_office_chair_1,computer_case,computer_mouse,damaged_boxes,damaged_cardboard_pile,filing_cabinet,keyboard,office_chair,office_table,on_crt_monitor,printer,recorder,stack_of_paper,telephone,trash_can,vhs_tape,wall_cctv_camera,warning_sign_1,warning_sign_2,water_cooler}.glb` | [GAME READY BACKROOMS ASSET PACK VOL. 2](https://sketchfab.com/3d-models/game-ready-backrooms-asset-pack-vol-2-4d0ee1ba795140b69288819764db10e8) (`artwork-src/level0/backrooms_pack_vol2.glb`) | [Oxygen3D](https://sketchfab.com/oxygen3d) | CC BY 4.0 |
| `public/artwork/level0/props/worm_dossier.glb` | [Worm Dossier M.E.G Game Ready](https://sketchfab.com/3d-models/worm-dossier-meg-game-ready-e94be6e9166440e69bbfd58be613957e) (`artwork-src/level0/worm_dossier.glb`) | [NightmareBunny](https://sketchfab.com/NightMareBunny_Officiel) | CC BY 4.0 |

Rebuild the extracted props with `python3 scripts/build-backrooms-props.py && python3 scripts/optimize-models.py`. The prologue and Level 0 lore station load these models via `src/level0/render/prop-models.ts`; the player sees their procedural placeholders until the textured models arrive.

## Level 0 set pieces

`scripts/build-setpieces.py` prepares the Level 0 set-piece source GLBs in `artwork-src/level0/setpieces/` from archived downloads in `artwork-src/level0/setpieces/source/` (see `artwork-src/level0/setpieces/SOURCES.md`). `scripts/optimize-models.py --setpieces` writes meshopt-compressed desktop GLBs with WebP textures to `public/artwork/level0/setpieces/` and compact mobile copies to `public/mobile/artwork/level0/setpieces/`. The runtime attaches them through `src/level0/render/set-pieces.ts`; the footprints stay project geometry. Attribution and license text ship in `public/artwork/level0/setpieces/ATTRIBUTION.txt`.

| Local files | Source | Author | License |
|---|---|---|---|
| `public/artwork/level0/setpieces/ladder.glb` | [Poly Haven Ladder Sectioned 01](https://polyhaven.com/a/ladder_sectioned_01) | MP | CC0 1.0 |
| `public/artwork/level0/setpieces/furniture_pile.glb` | Poly Haven [Television 02](https://polyhaven.com/a/television_02), [Sofa 01](https://polyhaven.com/a/Sofa_01), [Sofa 02](https://polyhaven.com/a/sofa_02), [Green Chair 01](https://polyhaven.com/a/GreenChair_01), [Painted Wooden Cabinet](https://polyhaven.com/a/painted_wooden_cabinet), [Painted Wooden Chair 02](https://polyhaven.com/a/painted_wooden_chair_02), [Vintage Wooden Drawer 01](https://polyhaven.com/a/vintage_wooden_drawer_01), [Wooden Table 02](https://polyhaven.com/a/WoodenTable_02) | Benny Weimer, Kirill Sannikov, James Ray Cock, Fran Calvente | CC0 1.0 |
| `public/artwork/level0/setpieces/hazmat.glb` | [Backrooms Movie : Hazmat](https://sketchfab.com/3d-models/backrooms-movie-hazmat-997c1fa3c2a54a62bc27b8a8b21985fe) | Set Planer | CC BY 4.0 |
| `public/artwork/level0/setpieces/hazmat_case.glb` | [Async Flight Case](https://sketchfab.com/3d-models/async-flight-case-0019eb94f708434b856890c70cc625fa) | OmarVFX | CC BY 4.0 |

The pile joins thirteen decimated instances of eight Poly Haven props into one mesh with a single 1024 px PBR atlas and 16 px replicated edge gutters around each prop cell to stop mipmap bleeding. The cool painted chair and cabinet diffuse maps are warmed in the generator to match the wooden film pile. The hazmat model is decimated, its transmission visor is replaced by an opaque visor, and the pair is animated procedurally from its skeleton. Rebuild with `python3 scripts/build-setpieces.py && python3 scripts/optimize-models.py --setpieces`.

## Level 0 textures

| Local file | Source | License |
|---|---|---|
| `public/artwork/level0/surfaces/backrooms-wall-diffuse.webp` / `.ktx2` | [Yasu's Backrooms Material Pack](https://github.com/avbr1982-png/yasus-backrooms-materials) Wallpaper 04 by @mvyasu, 2048 px WebP source in `artwork-src/level0/surfaces/yasu-wall-diffuse.webp`, processed by `scripts/build-level0-surfaces.py` with subtle age mottling and paper fibres; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | CC BY 4.0 |
| `public/artwork/level0/surfaces/backrooms-wall-normal.webp` / `.ktx2` | same (NormalGL), source in `artwork-src/level0/surfaces/yasu-wall-normal.webp`, blended with faint paper grain by `scripts/build-level0-surfaces.py`; KTX2/Basis UASTC from `scripts/build-ktx2.py` | CC BY 4.0 |
| `public/artwork/level0/surfaces/backrooms-wall-roughness.webp` / `.ktx2` | same (Roughness), source in `artwork-src/level0/surfaces/yasu-wall-roughness.webp`, smudge variation added by `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | CC BY 4.0 |
| `artwork-src/level0/backrooms-wall-diffuse.png` | [amini-allight/backrooms-textures](https://github.com/amini-allight/backrooms-textures) (legacy spare) | CC0 1.0 |
| `artwork-src/level0/backrooms-wall-normal.png` | same (legacy spare) | CC0 1.0 |
| `artwork-src/level0/backrooms-carpet-diffuse.png` | same (spare) | CC0 1.0 |
| `artwork-src/level0/backrooms-carpet-normal.png` | same (spare) | CC0 1.0 |
| `artwork-src/level0/carpet011-color.jpg` | [ambientCG Carpet011](https://ambientcg.com/view?id=Carpet011) 1K | CC0 1.0 |
| `artwork-src/level0/carpet011-normal.jpg` | same (NormalGL) | CC0 1.0 |
| `artwork-src/level0/surfaces/ambientcg-carpet011-color.jpg` | same source copy used by `scripts/build-level0-surfaces.py` | CC0 1.0 |
| `artwork-src/level0/surfaces/ambientcg-carpet011-normal.jpg` | same (NormalGL) source copy | CC0 1.0 |
| `public/artwork/level0/surfaces/carpet011-color.webp` / `.ktx2` | Carpet011 color map with subtle wear grading from `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | CC0 1.0 |
| `public/artwork/level0/surfaces/carpet011-normal.webp` / `.ktx2` | Carpet011 normal map from `scripts/build-level0-surfaces.py`; KTX2/Basis UASTC from `scripts/build-ktx2.py` | CC0 1.0 |
| `public/artwork/level0/surfaces/carpet011-roughness.webp` / `.ktx2` | Pile roughness derived from luminance and fibre noise by `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | project asset |
| `artwork-src/level0/backrooms-ceiling-tile-diffuse.png` | amini-allight | CC0 1.0 |
| `artwork-src/level0/surfaces/amini-ceiling-tile-diffuse.png` | same source copy used by `scripts/build-level0-surfaces.py` | CC0 1.0 |
| `public/artwork/level0/surfaces/backrooms-ceiling-tile-diffuse.webp` / `.ktx2` | amini-allight ceiling tile with subtle stain and fibre aging from `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | CC0 1.0 |
| `public/artwork/level0/surfaces/backrooms-ceiling-tile-normal.webp` / `.ktx2` | Height-derived acoustic tile normal map from `scripts/build-level0-surfaces.py`; KTX2/Basis UASTC from `scripts/build-ktx2.py` | project asset |
| `public/artwork/level0/surfaces/backrooms-ceiling-tile-roughness.webp` / `.ktx2` | Acoustic tile roughness map from `scripts/build-level0-surfaces.py`; KTX2/Basis ETC1S from `scripts/build-ktx2.py` | project asset |
| `artwork-src/level0/backrooms-ceiling-light-diffuse.png` | same | CC0 1.0 |
| `public/artwork/level0/models/bacteria_lifeform.glb` | [Bacteria_lifeform_backrooms](https://sketchfab.com/3d-models/bacteria-lifeform-backrooms-a820e6b211e145a89a012c1c4fa416c4) by timothyOculos | CC BY 4.0 |
| `public/artwork/level0/models/armchair.glb` | [Backrooms movie armchair](https://sketchfab.com/3d-models/backrooms-movie-armchair-4f3a576de7684c518faded42ad837eed) by ilovedrywallyumm; built from `artwork-src/level0/armchair.glb` with near-lossless WebP for PNG textures, original JPEGs kept, textures capped at 1024 and meshopt geometry | CC BY 4.0 |
| `public/artwork/level0/models/ladderback_chair.glb` | [Backrooms Movie Ladderback Restaurant Chair](https://sketchfab.com/3d-models/backrooms-movie-ladderback-restaurant-chair-1ce6e2e3f9914fa49e6b20264b52438f) by fordev3d; built from `artwork-src/level0/ladderback_chair.glb` with near-lossless WebP textures and meshopt geometry | CC BY 4.0 |
| `public/artwork/level0/models/dinner_{suit,knit,dress}.glb` | [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) (Male_Adult_03, Male_Adult_02, Female_Adult_02) with the `sit_table` idle animations; built by `blender/dinner_figures.py`, then `scripts/optimize-models.py --dinner` writes 1024 px WebP desktop and 512 px mobile meshopt GLBs | MIT |
| `public/artwork/level0/models/dinner_head.glb` | [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) Male_Adult_03 head and neck, cut at z = 1.52 m with a capped dark cross-section and bottom-centre origin for the fridge plate; built by `blender/dinner_figures.py` and the same `--dinner` optimizer pass | MIT |
| `public/artwork/level0/models/sunk_chair.glb` | [Backrooms Movie - Acurrate Chair Movie](https://sketchfab.com/3d-models/backrooms-movie-acurrate-chair-movie-693de82e2d8d41e0b650208c157b23cb) by estefannih7; built from `artwork-src/level0/sunk_chair.glb` with near-lossless WebP for PNG textures, textures capped at 1024 and meshopt geometry | CC BY 4.0 |
| `public/artwork/level0/decals/outlet-detail.webp` | Generated by `scripts/build-prop-textures.py` for crisp outlets | project asset |
| `public/artwork/level0/decals/switch-detail.webp` | Generated by `scripts/build-prop-textures.py` for crisp switches | project asset |
| `public/artwork/level0/decals/stain.webp` | Generated by `scripts/build-prop-textures.py`; irregular carpet stain decal | project asset |
| `artwork-src/level0/mannequiny.glb` | [Mannequiny](https://opengameart.org/content/mannequiny-the-open-3d-mannequin) 0.4.0 (GDQuest / Luciano Muñoz et al.), spare, no longer loaded | CC BY 4.0 |
| `artwork-src/level0/captain_clark.glb` | [Captain Clark](https://sketchfab.com/3d-models/captain-clark-e3d778bf4a7a4cf6a2360d53be60571e) by BALD_0S PLAYZ, scaled to 1.9 m, textures 512 px JPEG, animations Idle/Walk/Run/Kill/CWalk/CIdle kept, spare and not loaded | CC BY 4.0 |
| `public/artwork/level0/models/mirrored_stop.glb` | `level0_props.zip` pack (user-supplied) | private project asset |
| `public/artwork/level0/models/field_case.glb` | `level0_props.zip` pack (user-supplied) | private project asset |
| `public/artwork/level0/furniture/*.glb` | Generated by `blender/level0_furniture.py` (`blender/furniture.sh`) | project asset |
| `docs/media/chair-shot.mp4` | Rendered in-engine via `npm run shot:chair` | project footage |
| `docs/media/clips/trailer-16x9.mp4` | Captured in-engine via `npm run capture:trailer`, with sound mixed from the project sound bank and title theme | project footage |
| `docs/media/clips/trailer-yandex-16x9.mp4`, `trailer-yandex-16x9-ru.mp4` | Captured in-engine via `npm run capture:trailer:yandex` and `npm run capture:trailer:yandex-ru`, 26,8 с, EN и RU подписи, без внешнего URL в финальной карточке, под лимит карточки Яндекс Игр | project footage |
| `docs/media/clips/door-en.mp4`, `steps-en.mp4` | Vertical EN clips via `npm run capture:clips:en` | project footage |

Full waiver text for amini pack: `public/artwork/level0/licenses/LICENSE-textures.txt`.

Yasu wallpaper attribution and license text: `public/artwork/level0/licenses/ATTRIBUTION-yasu-wallpaper.txt` and `public/artwork/level0/licenses/LICENSE-yasu-wallpaper.txt`.

The Being is the Bacteria lifeform mesh, scaled to 2.46 m. Sketchfab CC Attribution assets need author credit. Mannequiny stays in `artwork-src/` as a spare and is not loaded or deployed.

The mobile copies in `public/mobile/artwork/level0/` use the same KTX2/Basis path with smaller source maps. The runtime Basis transcoder in `public/basis/` comes from Three.js (`basis_transcoder.js`, `basis_transcoder.wasm`, Basis Universal, Apache License 2.0).

## Campaign environments

## Level 0 dinner figures

`blender/dinner_figures.py` downloads the three Rocketbox avatars and seated `sit_table` actions into a cache, bakes one seated pose per figure, crops the severed head from Male_Adult_03 in its rest pose with a capped neck cut, applies body, head and alpha textures, and writes `artwork-src/level0/models/dinner_{suit,knit,dress,head}.glb`. `python3 scripts/optimize-models.py --dinner` writes the runtime copies to `public/artwork/level0/models/` and `public/mobile/artwork/level0/models/`. The scene swaps them in over the procedural fallbacks; the ASYNC observation camera and its tripod are project geometry, while the wall CCTV prop on the field station comes from Oxygen3D's pack. Attribution and the MIT license ship in `public/artwork/level0/licenses/ATTRIBUTION-rocketbox.txt` and `LICENSE-rocketbox.txt`.

## Level 0 project props

The project creates the meshes and textures for these props. The bottle rests on Oxygen3D's `boxes.glb`, listed under Authored pack props. The game keeps procedural geometry as a loading fallback.

| Paths relative to `artwork-src/level0/` | Blender script | Texture generator |
|---|---|---|
| `greeter.glb`, `almond.glb` | `blender/story_props.py` | `blender/story_print.py` |
| `devices/radio.glb`, `devices/crt.glb`, `devices/stockroom_cabinet.glb`, `devices/vhs.glb` | `blender/devices.py` | `blender/device_textures.py` |
| `devices/outlet.glb`, `devices/switch.glb` | `blender/devices.py` | `scripts/build-prop-textures.py` creates `outlet-detail.webp` and `switch-detail.webp` |

Use Blender 5.2.3 and Python 3 with Pillow and FreeType support. Install the project's npm dependencies for the Fontsource files and set `GLTF_TRANSFORM` if you use a custom path to the CLI.

Run these commands from the repository root.

```sh
blender --background --factory-startup --python-exit-code 1 --python blender/story_props.py
blender --background --factory-startup --python-exit-code 1 --python blender/devices.py
python3 scripts/optimize-models.py --story --devices
```

Each Blender script calls its texture generator and writes source GLBs to `artwork-src/level0/`. The optimizer writes the matching paths under `public/artwork/level0/` and `public/mobile/artwork/level0/`. Both profiles use meshopt high. Desktop converts PNG textures to WebP quality 92 and keeps their resolution. Mobile caps textures at 512 px and uses WebP quality 85. Pass only `--story` or `--devices` to rebuild one group.

## Level 0 prints

| WebP file under `public/artwork/level0/` | Generator | Desktop | Mobile |
|---|---|---|---|
| `lore-en.webp`, `lore-ru.webp` | `scripts/build-lore-print.py` | 1536 × 896 | 768 × 448 |
| `wall-marks.webp` | `blender/wall_marks.py` | 2048 × 2048 | 1024 × 1024 |
| `safety-poster.webp`, `safety-poster-ru.webp` | `scripts/build-safety-poster.py` | 480 × 640 | Same file |
| `missing-poster.webp`, `missing-poster-ru.webp` | `scripts/build-missing-poster.py` from Burst photos [young-woman-portrait](https://burst.shopify.com/stock-photos/photos/young-woman-portrait) by Matthew Henry and [portrait-of-a-young-man-smiling](https://burst.shopify.com/stock-photos/photos/portrait-of-a-young-man-smiling) by Shopify Partners ([Burst license](https://burst.shopify.com/license)) in `artwork-src/level0/missing/` | 768 × 1024 | Same file |

Run the generators with Python 3 and Pillow. The output contains project graphics, including eight hand-lettered wall markings.

The lore atlases contain the M.E.G. notice, the ASYNC field log with its diagram, the wanderer's diary, and two signs. The game loads the atlas for the current language on demand. The service worker caches the requested file for offline use.

## Fonts

| Font | Author | License | Use |
|---|---|---|---|
| Barlow Condensed | The Barlow Project Authors | [SIL Open Font License 1.1](https://github.com/jpt/barlow/blob/main/OFL.txt) | UI, story props, lore prints and safety poster from `@fontsource/barlow-condensed` |
| IBM Plex Mono | IBM Corp. | [SIL Open Font License 1.1](https://github.com/IBM/plex/blob/master/LICENSE.txt) | UI, story props, lore prints and safety poster from `@fontsource/ibm-plex-mono` |
| Aileron Regular 1.102 | Sora Sagano | [CC0 1.0](https://fontsource.org/fonts/aileron/about) | Rasterized device lettering from Pillow 12.3.0's built-in font |

GLBs contain the rendered lettering as pixels. The UI loads the Fontsource webfonts separately. The build copies their license texts and copyright notices to `dist/THIRD-PARTY-FONTS.txt`.

## Commercial release checks

`tools/voice-bank.mjs` generates every greeter line with Edge neural TTS (`uvx edge-tts`), runs it through a band-limited standee-speaker chain and encodes the sprite with FFmpeg. `src/app/audio/greeter.ogg`, `src/app/audio/greeter.json` and `public/mobile/audio/greeter.{ogg,mp3}` are generated by `npm run voices`.

## Splash

| Local file | Role | Notes |
|---|---|---|
| `public/loading/doorway.webp` | Menu poster | Mirrored STOP sign through the north doorway, lit ceiling |
| `public/loading/spawn.webp` | Loading still | Exact Level 0 spawn view facing the STOP doorway; used for Survival halls loading |
| `public/loading/stockroom.webp` | Loading still / loop poster | First stockroom view down the aisle toward the service door |
| `public/loading/armchair.webp` | Loading still | Movie armchair in the parlor cell, three-quarter front |
| `public/loading/depth.webp` | Loading still | Fluorescent colonnade and CRT in the procedural wing |
| `public/loading/loop.mp4` / `.webm` | Prologue loading loop (H.264 / VP9) | 5 s seamless shot on the stockroom first-room preset, 1920×1080, no audio |
| `public/loading/halls-loop.mp4` / `.webm` | Survival halls loading loop | 5 s seamless Level 0 spawn shot, 1920×1080, no audio |
| `public/loading/menu-loop.mp4` / `.webm` | Title menu loop | 5 s seamless doorway preset shot matching the menu poster |
| `public/mobile/loading/*.mp4` / `.webm` | Mobile loops | 20 fps versions of `loop`, `halls-loop` and `menu-loop`, 65-100 KB each |

All loader frames, loops and level posters are rendered in-engine from `?splashShot=1` presets frame by frame, not recorded gameplay. `spawn` matches the first playable Level 0 frame after the prologue, `stockroom` matches the first prologue frame, and `doorway` matches the title menu poster. Loops respect reduced motion, Reduce flashing, Save-Data and offline states. Mobile copies of the posters live in `public/mobile/loading/` at 720×450 and are generated by `python3 scripts/build-mobile.py` along with the mobile loops.

Recapture stills at 2560×1440 WebP ~0.94, supersampled from a 3840×2160 buffer: `npm run splash` (needs `npm run build` first, or a dev server on :5173). Single preset: `node scripts/capture-splash.mjs --spawn-still` or `--doorway-still`. Recapture all loops at 1920×1080: `npm run splash:loop` (or `--halls-loop`, `--menu-loop`). Presets live in `src/level0/main.ts` (`?splashShot=<name>`, capture-only `shotScale`; `stockroom` is the prologue scene). The `spawn` still, `halls-loop` and their mobile copies were recaptured for the 0.9.18 entry hall and furniture pile. In 0.9.18 the desktop `spawn.webp`, `doorway.webp` and `stockroom.webp` were recompressed with Pillow WebP q80 to keep the install precache under 2 MB; mobile copies were left as generated. `halls-loop` adds four brief flickers of the Being stepping out of the dark left doorway into the spawn room (`splashBeingFrames` in `main.ts`); the `spawn` still stays clean so the first playable frame matches it. The `doorway` preset and `menu-loop` were pulled back to show the whole doorway; the STOP room light buzzes twice per loop, and on the bright spikes of the second flicker a faint Being silhouette shows in the dark passage behind the sign (`doorwayFlicker` / `doorwayGhost` in `main.ts`). The `doorway` still stays clean and matches the menu poster.

## Icons

`public/icons/favicon.svg` is the source mark (yellow wall, dark doorway, ceiling lamp, mirrored STOP). `npm run icons` rasterizes it into `favicon-16/32/48.png`, `apple-touch-icon.png`, `icon-192/512.png` and `icon-maskable-512.png` via `scripts/build-icons.mjs`.

## Title music

| Local file | Source | License |
|---|---|---|
| `src/app/audio/title.ogg` | [Creepy (CrEEP)](https://opengameart.org/content/creepy) by TokyoGeisha | CC0 1.0 |

Loops on splash and in the menu. Stops when a level starts, leaving ambience, footsteps, and heartbeat. `tools/sound-bank.mjs` contains an experimental synthesized title loop, but it overwrites `src/app/audio/title.ogg` only when run with `--title`.

## Rejected / do not use without license check

- ShareTextures Wallpaper 29 - marked "Custom CC0", not treated as CC0 1.0 here.
- Poly Haven Decrepit Wallpaper / Mounted Fluorescent Lights - optional later; not in tree yet.

## Sol note (2026-12-18)

Prefer CC0 carpet; characteristic yellow wallpaper and drop ceiling can stay custom/procedural if a perfect CC0 match is missing. Blender only when a repeating prop needs real UVs - not for splash renders.

## Atmosphere slice

- Heartbeat: synthesized in `Mixer.thump` (no bank sample).
- Props: movie armchair, ladderback chair and a sunk movie chair from Sketchfab GLBs, plus beveled procedural crates and project radio and CRT models in `src/level0/game/interact.ts`. The starting room uses outlet and switch plates, and stains come from `src/level0/render/props.ts`. Level 0 lore and the stockroom prologue add textured CC BY props from Oxygen3D and NightmareBunny.
- Reference set pieces: the ladder tunnel, furniture pile with flickering CRT, animated hazmat pair and armchair-room footprints are assembled at runtime in `src/level0/render/set-pieces.ts` from authored GLBs listed under Level 0 set pieces; the footprints stay project geometry.
- Streamed furniture: instanced GLBs from `blender/level0_furniture.py` via `src/level0/render/furniture.ts` (chair, sofa, table, cabinet, dresser, CRT, boxes, carton). The shader adds procedural wood grain, fabric weave, cardboard flutes, CRT scanlines and roughness variation per material family. Far from the core, furniture gradually sinks, tilts and clips into walls.
- Wall plate and decal textures: run `python3 scripts/build-prop-textures.py` to regenerate `outlet-detail.webp`, `switch-detail.webp` and `stain.webp`. Run `python3 scripts/build-level0-surfaces.py` to regenerate the wall, carpet and ceiling maps from `artwork-src/level0/surfaces/`.
- Ceiling lamps: instanced louvered troffers with working, dim and dead tubes via `src/level0/render/lamps.ts`.
- Generated spaces: low crawl corridors requiring crouch, pillar halls, partitioned rooms, office clusters, unlit cells, painted wall marks. Ambient watchers (`src/level0/render/presence-models.ts`: facelings and smilers) clone the preloaded `hazmat.glb` with shared geometry and textures and a dark per-watcher tinted material, while hounds stay procedural and procedural silhouettes remain as a fallback before load or on failure. The raw skin-stealer model is removed. Generated halls also repeat the raised wallpapered vent shaft (`buildVentShellGeometry`, `createVentTunnelMaterials`, `buildVentLadderInstances` in `src/level0/render/set-pieces.ts`) with chunk-owned colliders and ladders.
- Wing + silhouette: `src/level0/world/wing.ts` seed 42, east of noclip exit.
- Guidance: `src/level0/render/standee.ts` greeter standee with multilingual captions and synthesized speaker lines; `Level0Ambience.distant` schedules synthesized far-off cues (`Mixer.distant`), biased toward nearby standees as chimes or whispers.
- Greeter voices: `src/app/audio/greeter.ogg` (sprite) and `src/app/audio/greeter.json` (offsets), generated by `tools/voice-bank.mjs` (`npm run voices`) with Edge neural TTS, then band-limited and coloured as a cheap standee speaker. Text and language list stay in `src/level0/render/standee.ts`.

## Mobile variants

Run `python3 scripts/build-mobile.py` from the repository root. The verified toolchain is Python 3.14, Pillow 12.3 with WebP support, and FFmpeg 9.0.2 with libopus and libmp3lame. The script reads the original files and writes only to `public/mobile/`. The original licenses and attribution above still apply.

- `loading/` contains 1280 × 720 `doorway.webp`, `armchair.webp` and `depth.webp` loading stills.
- `artwork/level0/` contains the three chairs and the 24 extracted pack props with meshopt-compressed geometry and WebP textures capped at 512 px. Material bindings, alpha channels and author metadata are retained; desktop keeps 1024 px textures with PNG converted to near-lossless WebP and existing JPEGs untouched. Rebuild both desktop and mobile props from `artwork-src/level0/` with `python3 scripts/optimize-models.py` (`gltf-transform` via `npx`). The script also optimizes `artwork-src/level0/props/*.glb` after `scripts/build-backrooms-props.py` regenerates them. `scripts/build-mobile.py` calls the same pipeline for mobile models.
- `artwork/level0/furniture/` contains compact copies of the streamed furniture models (boxes, cabinet, carton, chair, crt, dresser, sofa, table) with simplified geometry and quantized attributes. Rebuild them with `sh scripts/build-mobile-models.sh` after changing `public/artwork/level0/furniture/*.glb`. `src/app/assets/assets.ts` selects these copies on mobile; the same source attributions apply.
- `artwork/level0/setpieces/` contains mobile copies of the five Level 0 set-piece GLBs with 256 px or 512 px WebP textures and meshopt geometry. Rebuild them with `python3 scripts/optimize-models.py --setpieces`. `src/app/assets/assets.ts` selects these copies on mobile; the same attributions and `public/artwork/level0/setpieces/ATTRIBUTION.txt` apply.
- Wall maps are capped at 768 px. Ceiling and carpet color, normal and roughness maps are capped at 512 px. Normal vectors are renormalized after resizing. The same batches are encoded as KTX2/Basis files (ETC1S for color/roughness, UASTC for normals) by `python3 scripts/build-ktx2.py`, which needs KTX-Software 4.4+ (`ktx` or `KTX_BIN`).
- `audio/` contains mono tracks encoded from the source banks at 24 kHz with target bitrates of 32 kbit/s for Ogg Opus and 56 kbit/s for MP3. The 53 sounds and 14 greetings retain the cue offsets in `src/app/audio/sounds.json` and `src/app/audio/greeter.json`. The menu uses the first 12 seconds of the title with fades. If Web Audio cannot decode the preferred format, the mixer tries the alternate format once.
- Run `node --import tsx --test tests/mobile-assets.test.ts` to check model data, profile selection and audio fallback. After a codec or source change, decode both banks in a browser and compare each cue at its original offset, including the final cue.