# Assets

Private inventory of third-party art used in The Backrooms. Keep URL, license, and local paths in sync when you swap packs.

## Level 0 textures

| Local file | Source | License |
|---|---|---|
| `public/artwork/level0/backrooms-wall-diffuse.png` | [amini-allight/backrooms-textures](https://github.com/amini-allight/backrooms-textures) | CC0 1.0 |
| `public/artwork/level0/backrooms-wall-normal.png` | same | CC0 1.0 |
| `public/artwork/level0/backrooms-carpet-diffuse.png` | same (spare) | CC0 1.0 |
| `public/artwork/level0/backrooms-carpet-normal.png` | same (spare) | CC0 1.0 |
| `public/artwork/level0/carpet011-color.jpg` | [ambientCG Carpet011](https://ambientcg.com/view?id=Carpet011) 1K | CC0 1.0 |
| `public/artwork/level0/carpet011-normal.jpg` | same (NormalGL) | CC0 1.0 |
| `public/artwork/level0/backrooms-ceiling-tile-diffuse.png` | amini-allight | CC0 1.0 |
| `public/artwork/level0/backrooms-ceiling-light-diffuse.png` | same | CC0 1.0 |
| `public/artwork/level0/mannequiny.glb` | [Mannequiny](https://opengameart.org/content/mannequiny-the-open-3d-mannequin) 0.4.0 (GDQuest / Luciano Muñoz et al.) | CC BY 4.0 |
| `public/artwork/level0/mirrored_stop.glb` | `level0_props.zip` pack (user-supplied) | private project asset |
| `public/artwork/level0/service_ladder.glb` | `level0_props.zip` pack (user-supplied) | private project asset |
| `public/artwork/level0/field_case.glb` | `level0_props.zip` pack (user-supplied) | private project asset |
| `public/media/chair-shot.mp4` | Rendered in-engine via `npm run shot:chair` | project footage |

Full waiver text for amini pack: `public/artwork/level0/LICENSE-textures.txt`.

Mannequiny is the Being base mesh, posed in code with extra growths (no pack animations). Attribution required for CC BY.

## Splash

| Local file | Role | Notes |
|---|---|---|
| `public/loading/room.webp` | Loading crossfade | Empty start cell, eye-height corner |
| `public/loading/corridor.webp` | Loading crossfade | Through doorway into the next cell |
| `public/loading/dim.webp` | Loading crossfade | South wall / taped door route |

Recapture at 1920×1080 WebP ~0.92: with `npm run dev` running, `node scripts/capture-splash.mjs` (`?splashShot=1` presets in `src/level0-main.ts`).

## Title music

| Local file | Source | License |
|---|---|---|
| `src/title.ogg` | [Creepy (CrEEP)](https://opengameart.org/content/creepy) by TokyoGeisha | CC0 1.0 |

Loops on splash/menu. Stops on Enter so Level 0 is only ambience, footsteps, and heartbeat.

## Rejected / do not use without license check

- ShareTextures Wallpaper 29 - marked "Custom CC0", not treated as CC0 1.0 here.
- Poly Haven Decrepit Wallpaper / Mounted Fluorescent Lights - optional later; not in tree yet.

## Sol note (2026-12-18)

Prefer CC0 carpet; characteristic yellow wallpaper and drop ceiling can stay custom/procedural if a perfect CC0 match is missing. Blender only when a repeating prop needs real UVs - not for splash renders.

## Atmosphere slice

- Heartbeat: synthesized in `Mixer.thump` (no bank sample).
- Props: procedural boxes in `level0-props.ts` (chair, crate, outlet, stains).
- Wing + silhouette: `level0-wing.ts` seed 42, east of noclip exit.
