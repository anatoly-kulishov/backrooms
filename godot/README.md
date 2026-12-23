# The Backrooms - Godot port

Godot 4.8 mono (.NET 10) port of the web game. The web version in `../src` stays the source of truth.

Level 0 Survival is the only public mode. **Start run**, **Restart run** and **Try again** all start a survival run. Older campaign saves keep their records and settings. They do not unlock any menu options.

## Run

```sh
godot/tools/run.sh import
godot/tools/run.sh run
```

Use `godot/tools/run.sh survival` to skip the menu. Override the binary with `GODOT=/path/to/Godot`.

From the repo root the same commands are available through npm:

```sh
npm run godot
npm run godot:editor
npm run godot:import
npm run godot:survival
npm run godot:shot -- out.png "5.4,0,-10.8,0,-0.05"
npm run godot:build
```

Raw commands:

```sh
~/Applications/Godot_mono.app/Contents/MacOS/Godot --path godot --headless --import
~/Applications/Godot_mono.app/Contents/MacOS/Godot --path godot
```

## Developer previews

The following overrides select scenes for development and screenshots. The public menu never offers them.

- `BACKROOMS_LEVEL=level1` or `npm run godot:level1` opens the freight depot.
- `BACKROOMS_LEVEL=prologue` or `npm run godot:prologue` opens the stockroom. The fall leads into Level 0 Survival.
- `BACKROOMS_SURVIVAL=0` opens the Level 0 campaign preview with signals and the journal. Press J to open the journal.

For a title screenshot, set `BACKROOMS_MENU=1` and `BACKROOMS_SHOT=/tmp/menu.png`. For a gameplay screenshot, use `godot/tools/run.sh shot <png> [x,y,z,yaw,pitch]`.

## Controls

Use WASD to move, Shift to sprint, Space to jump, Ctrl or C to crouch and E to interact. Esc pauses the game and releases the mouse.

On a touchscreen, drag on the left to move and on the right to look around. Push the stick to its outer rim to sprint. Tap **Run** or **Crouch** to toggle that action. To try the touch controls with a mouse, run `BACKROOMS_TOUCH=1 godot/tools/run.sh run`.

## Ported so far (milestone 1)

- `scripts/World/WorldMath.cs`: `hashInt` with JS Math.imul semantics.
- `scripts/World/CorePlan.cs`: seed-driven door plan and room post obstacles (`src/level0/world/core.ts`).
- `scripts/World/Level0.cs`: core and wing shells, wide openings, gateways, noclip wall (`src/level0/world/plan.ts`, `src/level0/world/wing.ts`).
- `scripts/World/LevelBuilder.cs`: merged wall, floor and ceiling meshes with world-space UV projection plus box collision (`src/level0/render/scene.ts`).
- `scripts/World/CoreLamps.cs`: core lamp offsets, emissive tubes and one practical light per cell (`src/level0/render/scene.ts`, `src/level0/render/lamps.ts`).
- `scripts/Player/PlayerController.cs`: walk, sprint, crouch, jump, eye heights and look sensitivity from `src/engine/physics/character.ts`.
- Textures: wall, carpet and ceiling webp maps copied from `public/artwork/level0/{surfaces,decals,models,devices}`.

## Milestone 2: props and models

- `scripts/World/Props.cs`: crates, armchair, ladderback and sunk chair, wall switches and outlets, damp stain, blue tape door, mirrored STOP, field case, window, pole room with flyers, crossarm and metal bands.
- Prop collision volumes from `level0PropSolids` and `poleRoomSolids` in `src/level0/render/props.ts` and `src/level0/render/pole-room.ts`.
- Model loading: Godot cannot import `EXT_meshopt_compression` or `KHR_mesh_quantization`, so GLBs are re-exported through Blender with `tools/convert_glb.py`. `tools/sync_assets.sh` copies textures and converts models from `public/artwork`.
- Dev view override: `BACKROOMS_VIEW="x,y,z,yaw,pitch"` teleports the camera at start; `BACKROOMS_SHOT=path.png` saves a screenshot and quits.

## Milestone 3: interactions, campaign state, furniture and set pieces

- `scripts/Game/InteractionSystem.cs`: all three signals (electricity via the STOP switch, voice via the greeter, screen via the signal TV), five wall switches with per-room light circuits, radio tuner and CRT toggles, five journal records with texts, crosshair targeting and prompts.
- `scripts/Game/Tuner.cs`: port of `src/level0/world/tuning.ts` (88.3 ○, 96.7 △, 103.1 □, unlocks after three signals).
- `scripts/UI/GameHud.cs`: crosshair, prompt, signal counter, toast messages and journal overlay (`J`).
- `scripts/World/Furniture.cs`: deterministic furniture dressing from the eight furniture GLBs with collision boxes. Two bare north rooms (1,-1) and (2,-1) are added for the furniture and greeter slice.
- `scripts/World/SetPieces.cs`: furniture pile with CRT in the entry room, ladder tunnel mount, hazmat pair with flight case, footprints in the armchair room, laundry chute hatch, skewed corridor portal, dinner room with simulacra and fridge, showroom shelves.
- `scripts/World/CoreLamps.cs`: lamp controller API for switch circuits.
- Dev notes: greeter and signal TV are placed in built rooms because the streamed generated halls are not ported yet. Journal texts are English only in this milestone.

## Milestone 4: campaign loop end to end

- `scripts/Game/CampaignController.cs`: the shifting doorway between (1,0) and (1,1) seals after two signals once the player looks away and clears its footprint. Blue tape door rules match `canExitLevel` and `doorRefusal`: loops back into the east room with a refusal until two signals, sealed passage, radio on and CRT on; then opens the escape ending.
- `scripts/Game/InteractionSystem.cs`: white reality door in wing cell (5,2) checks the three truth records (M.E.G. notice, ASYNC field log, VHS tape) and opens the "THE WAY BACK" ending. Radio tuner and TV symbol display work through three signals.
- `scripts/UI/GameHud.cs`: objective line, ending overlay, prompts, signal counter, toasts and journal.
- `scripts/Player/PlayerController.cs`: `Warp` for the looping tape door.

## Milestone 5: Being, presences and navigation

- `scripts/Game/BeingNav.cs`: cell-and-portal Dijkstra graph over core, wing and north rooms; respects door openings and the sealed passage.
- `scripts/Game/Being.cs`: states Roam, Investigate, Listen, Search and Chase. Vision range 16 m, vision dot 0.2, near sense 4 m, alert delay 0.22 s, lose sight 1.8 s, listen 1.6 s, search 24 s over 8 cells. Hearing follows player noise: sprint 16 m, walk 6 m, crouch 1.5 m. Powered radio and CRT lure it across rooms. Catch radius 0.95 m ends the run.
- `scripts/Game/Presences.cs`: faceling and smiler vanish when approached or stared at; a hound follows loud steps and retreats on a lunge; a skin-stealer repeats the player's voice and vanishes when approached.
- `scripts/Player/PlayerController.cs`: exposes crouch, sprint and speed for AI, plus physics freeze on catch.
- `scripts/Main.cs`: wires AI updates, catch ending and HUD messages.

## Milestone 6: audio and sound captions

- `scripts/Audio/AudioManager.cs`: cue playback from `sounds.mp3` by offsets in `sounds.json`, greeter voice lines from `greeter.mp3` and `greeter.json` with locale detection, ambient hum and lamp buzz loops, carpet footsteps driven by travelled distance, jump and land cues, synthesized heartbeat that rises with Being proximity and chases, Being footsteps during chase, and sound captions.
- Ogg Opus banks from `src/app/audio` are not supported by Godot Ogg Vorbis import, so the port uses the existing MP3 banks from `public/mobile/audio` copied by `godot/tools/sync_assets.sh`.
- `scripts/Game/InteractionSystem.cs` and `CampaignController.cs` emit cue events for clicks, faults, tuning, signals, sealing, doors and the greeter.
- `scripts/UI/GameHud.cs`: caption line separate from toast messages.
- `scripts/Player/PlayerController.cs`: exposes grounded state and vertical velocity for steps, jump and landing.

## Milestone 7: streaming halls, depth stages and survival

- `scripts/World/GeneratedWorld.cs`: streamed generated cells around the player (5x5 radius), deterministic edge percolation with the same edge hash and gateway rules as `procedural.ts`, world-space wall/floor/ceiling materials, per-cell lamps, depth falloff (`depth.ts`: 0..5 stages). Authored core, wing and north rooms stay static.
- `scripts/Game/BeingNav.cs`: rewritten as grid A* over authored and generated cells, honours door openings and the sealed passage.
- `scripts/Game/Being.cs`: survival pressure scales vision, hearing, chase speed; exposes chase start for stats.
- `scripts/Game/CampaignController.cs`: survival skips signals, sealing and exits; the blue tape door always loops into the east room.
- `scripts/Main.cs`: survival timer, visited rooms, chase count, best time saved to `user://backrooms_save.cfg`, survival ending with stats, optional cloud submit.
- Generated cells use simple BoxMesh UVs in this milestone; world-space UVs on streamed halls are a follow-up.

## Milestone 8: menus, settings, saves and platforms

- `scripts/UI/GameMenus.cs` provides title and pause menus for Survival. Both menus include settings, records, language, captions and quit.
- `scripts/Game/Save.cs` stores personal records, language, captions and other preferences in `user://backrooms_save.cfg`. Local saves work offline.
- `scripts/Game/TelegramBridge.cs`: Telegram WebApp ready/expand/initData helpers through `JavaScriptBridge` for web builds.
- `export_presets.cfg`: Web export preset with PWA options. Export templates are not installed locally; run `Godot --headless --export-release "Web" build/web/index.html` after installing 4.8 export templates.
- Localization covers menus, survival HUD, captions toggle and pause labels; gameplay toast texts remain English in this milestone.
- Run flags: `BACKROOMS_SURVIVAL=1`, `BACKROOMS_SKIP_MENU=1`, `BACKROOMS_VIEW`, `BACKROOMS_SHOT`.

## Milestone 9: localization, world-space UVs and streamed set dressing

- `scripts/World/LevelBuilder.cs`: surface builder and world UV helper are public, so generated cells reuse the authored world-space UV projection and materials.
- `scripts/World/GeneratedWorld.cs`: each streamed cell merges walls, floors and ceilings into world-UV meshes instead of per-solid BoxMesh UVs, and keeps per-solid collision. Exposes loaded cells and passes them to furniture and presences.
- `scripts/World/Furniture.cs`: deterministic sparse furnishing for generated cells (table and chair, sofa and CRT, cabinet and boxes), removal on cell unload, collision shapes tracked per cell.
- `scripts/Game/Presences.cs`: optional ambient presences in streamed generated cells (smiler, faceling, hound, skin-stealer), synced with loaded cells and removed on unload.
- `scripts/Game/InteractionSystem.cs`, `CampaignController.cs`, `Being.cs`, `Presences.cs`, `AudioManager.cs`, `GameHud.cs`, `GameMenus.cs`, `Main.cs`: EN/RU localization of prompts, toasts, objectives, endings, journal records, captions, help line and survival stats. Language toggle refreshes menu, HUD and journal.
- `scripts/UI/GameMenus.cs`: fixed captions label duplicate and language label wording.

## Milestone 10: visual parity pass

- `scripts/Render/PostFx.cs`: fullscreen canvas shader with subtle chromatic aberration, vignette, film grain and short glitch pulses. Tension from Being distance and chase increases aberration, vignette and grain and shortens pulse intervals; port of the film pass in `src/engine/render/post.ts`.
- `scripts/Main.cs`: environment matches Level 0 web setup: background and exponential fog `#16140e` at density 0.038, ambient `#fff2c8` at 0.2, ACES tonemap, glow for lamps and emissive props, SSAO.
- `scripts/World/GeneratedWorld.cs`: depth now uses Chebyshev distance to core and wing cells like `coreDistance` in `far.ts`, so far lamps dim and glitch stages line up with web.
- `scripts/World/GeneratedGlitches.cs`: deterministic structural glitches in generated cells by depth stage: risers, tilting walls, arches, fused furniture piles and mirrored STOP signs, plus ceiling holes, hanging tiles and bare tubes. Collision solids match the web rules in `glitches.ts`.
- `scripts/World/GeneratedWorld.cs` builds glitches per streamed cell.

## Milestone 11: prologue, Level 1 freight depot and settings

- `scripts/World/PrologueWorld.cs`: playable prologue stockroom before Level 0. Concrete shell, service door that swings open as you approach, yellow room beyond, shelving with cartons, desk with CRT and lamp, wall clock, poster, breaker panel, blinds, torn wallpaper slit and lighting. Falling through the service door fades into Level 0 (`Main.cs` `ProcessPrologue`, `PlayerController.FallPose`).
- `BACKROOMS_SKIP_MENU=1`, `BACKROOMS_VIEW` or `BACKROOMS_SHOT` starts Level 0 Survival directly unless you select a developer preview.
- `scripts/World/StagePlan.cs`: port of `stage-plan.ts` with warehouse cells, enclosed links, open bays, pillars, racks, pallets, walkway waypoints and decor.
- `scripts/World/StageBuilder.cs`: Level 1 freight depot. Procedural concrete finish maps, wall/floor/ceiling meshes, orange edge stripes, door frames, walkway paint and arrows, ceiling lamps and fans, pillars with bay labels, storage racks and pallet stacks, barrels, pallet jack, drains, leak pipes, freight lift and threshold, exit glow, return white door, wall signs and Eli the survivor with a lantern. Loads converted `level1/models/*.glb` assets.
- `scripts/Game/BeingNav.cs`: stage mode with grid A* over stage links; `Being` hunts in the depot, and the catch ending is shared with Level 0.
- In the Level 1 preview, press E near Eli to talk to her. The white door and the freight lift end the preview.
- Settings: `GameMenus` settings panel (Graphics Low/Medium/High, mouse sensitivity, field of view, reduced flashes, volume) saved in `backrooms_save.cfg` and applied to viewport scaling, SSAO/glow, `PlayerController`, `AudioManager` and `PostFx`.
- `tools/sync_assets.sh`: converts and copies `public/artwork/level1/models/*.glb` into `godot/assets/artwork/level1/models/`.
- Localization stays EN/RU because `src/app/content/i18n.ts` in the web source defines only `en` and `ru`.

## Milestone 12: soft walls, generated extras and ambient encounters

- `scripts/World/GeneratedNoclip.cs`: deterministic soft walls in generated rooms beyond the core (same 8% roll and direction ranking as `noclip.ts`). Streamed cells draw the dark peel decal, and walking into the marked face while looking at it warps the player to the neighbouring cell with a cooldown and a fold cue.
- `scripts/World/Furniture.cs`: generated extras from `generated-extras.ts`: armchair, radio and CRT scattered in unfurnished generated rooms with collision and cell cleanup.
- `scripts/World/GeneratedWorld.cs`: survivor warning graffiti on streamed cell walls from `GENERATED_WARNINGS` (12 two-line warnings, darkened paint, deterministic placement), plus per-cell lamp tracking and `SetBlackout` for encounter blackouts.
- `scripts/Game/EncounterSystem.cs`: ambient generated-hall events: distant crash that sends the Being to investigate, local lamp blackout for 4.2 s, shifted room message and distant CRT lure. Event gap shrinks with survival pressure and anomalies are favoured at high pressure.
- `scripts/Game/Being.cs`: public `Investigate` hook for encounters.
- `scripts/Main.cs`: encounter wiring, generated noclip check with forward movement, and blackout control.

## Milestone 13: waypoint, core graffiti, far hunts and records

- `scripts/Game/InteractionSystem.cs` stays the source for spots; `scripts/Main.cs` resolves the next campaign waypoint: voice, signal TV, loop sealing, radio, CRT or blue tape door by progress.
- Waypoint HUD: `GameHud.SetWaypoint` shows an 8-direction arrow, route distance in metres along `BeingNav` path and the target label. Hidden inside 16 m in authored cells and 8 m in generated halls like `waypoint.ts`.
- `scripts/World/GraffitiLayer.cs`: painted wall marks in the authored core from `LEVEL0_GRAFFITI` (M.E.G. rules, day nine tally, blue tape, rooms repeat, stay low, voice copies, white door, no-clip, almond water, M.E.G. says stay calm), single-sided so text does not mirror through walls.
- Far hunts: outside the core, the Being relocates to a nearby unseen hall on a timer (22 s in tier 1, 14 s in tier 2) with a sound caption, matching the far-zone pressure idea from `far.ts` / `farHunt`.
- The **Records** panel shows the best survival time and cloud configuration status. `backrooms_save.cfg` also retains times from the developer previews.
- `scripts/Game/CloudSync.cs` posts survival results to `/functions/v1/submit-run` when all three environment variables are set. Supply `BACKROOMS_SUPABASE_URL`, `BACKROOMS_SUPABASE_ANON_KEY` and a signed-in user’s access token in `BACKROOMS_SUPABASE_ACCESS_TOKEN`. The edge function checks the user token before storing the result.
- Level timers run for campaign Level 0 and Level 1 and feed the records.

## Milestone 14: standee voice, look preferences and key rebinding

- `scripts/Audio/AudioManager.cs`: greeter standee voice routine from `standee.ts` / `StandeeVoice`. Within 7.2 m of the greeter in cell (2,-1) it plays a sequence of four greetings from the 14-language MP3 bank (`greeter.json`: en-US, es-ES, fr-FR, de-DE, ru-RU, pt-BR, it-IT, pl-PL, tr-TR, ja-JP, zh-CN, ko-KR, hi-IN, ar-SA), repeats after a 6 s gap and stops beyond 11 m. Captions show original and EN/RU translation when they differ. Disabled in prologue and Level 1.
- Look preferences: `SaveData.InvertY` toggles inverted mouse Y in `PlayerController`; settings panel has `Invert look Y`.
- Key rebinding from `keybindings.ts`: `SaveData` stores Forward, Back, Left, Right, Sprint, Jump, Crouch and Use keys with conflict swap, defaults and reset. `PlayerController`, `CampaignController`, `Main` read the bindings at runtime. `GameMenus` has a Controls panel opened from Settings: click an action, press a key, Escape cancels; conflicts swap keys and are saved.
- Key labels (`KeyW` -> `W`, `Space`, `Shift`, arrows) match the web labels.

## Milestone 15: built-in Godot practices

- Grid navigation now runs on Godot's built-in `AStarGrid2D` in `scripts/Game/BeingNav.cs`: rooms map to even lattice nodes, door portals to odd nodes, and closed edges become solid points. The duplicated region grows on demand around distant load calls and rebuilds when the sealed passage changes. Same paths as the old hand-written A*.
- Input uses Godot's `InputMap`: `SaveData.ApplyInputMap` registers `move_forward`, `move_back`, `move_left`, `move_right`, `sprint`, `jump`, `crouch`, `use`, `journal` and `pause` from saved bindings, with arrows and Ctrl as secondary defaults. Explicit bindings take priority. J and Escape stay reserved. Rebinding and reset refresh the map and HUD prompts. `PlayerController`, `CampaignController` and `Main` poll actions instead of raw keys.
- Localization runs through `TranslationServer`: `tools/extract_translations.py` builds `assets/i18n/translations.csv` from literal EN/RU pairs, Godot imports `translations.en.translation` and `translations.ru.translation`, and `Loc.T` translates keys with a fallback for interpolated strings. `Loc.Ru` switches the server locale; `project.godot` sets `en` as the fallback.
- `Main.BuildPlayerAndUi` sets up the player, HUD, menus and audio for every level. `Main.UpdateInputState` disables movement and look in menus, during the prologue fall and after a run ends.
- `scripts/UI/TouchControls.cs` handles `InputEventScreenTouch` and `InputEventScreenDrag` in the HUD. Each finger controls one gesture. The HUD releases its `Input.ActionPress` actions when it disappears or loses focus. `PlayerController.MovingForward` checks keyboard and joystick movement for the tape door and soft walls.

## Generated room connectivity

Each generated room has at least two exits. One leads through a gateway or reduces the Manhattan distance to the western gateway at (-1, 1). The web version uses the greeter as its reference point. In Godot the greeter stands in an authored room accessible only from the core. `GeneratedWorld.EdgeOpen` keeps existing openings, adds missing exits by edge hash and supplies the same decisions to walls, navigation and soft walls. Some doorways and soft wall locations differ from earlier builds. Saves contain progress, settings and records, so they need no migration.

## Milestone 16: model parity with the web pipeline

- `tools/sync_assets.sh` now converts every GLB under `public/artwork/level0/{models,devices,furniture,setpieces,props}` and `public/artwork/level1/models` through Blender: adds the 22 stockroom/office props, `almond`, `bacteria_lifeform`, `stockroom_cabinet`, `vhs` and `freight_lift`.
- `scripts/World/ModelPipeline.cs`: post-import tuning for GLB models (roughness/metalness clamp, anisotropic texture filtering) and a Godot spatial shader that reproduces the web `level0-furniture-pbr` surface treatment: procedural wood grain, fabric weave, cardboard flute, CRT scanline emission and roughness noise. Applied to generated furniture; `Tune` applied to props, setpieces, devices and Level 1 models.
- `scripts/World/PrologueWorld.cs`: stockroom cabinet, CRT monitor, keyboard, mouse, tower, dossier, telephone, desk chair, trash can, water cooler, printer, filing cabinet, damaged cardboard pile and warning signs now use the converted GLB props at the web coordinates instead of primitive boxes.
- `scripts/World/Props.cs`: almond bottle and VHS tape models placed on their crates in Level 0.
- `scripts/Game/Being.cs`: loads `bacteria_lifeform.glb`, fits it to the web height and horizontal ratio, and falls back to the procedural silhouette if the model is missing.
- `scripts/Main.cs`: `ProceduralSkyMaterial` sky drives `Environment.ReflectedLightSource` for PBR reflections, disabled on Low quality, matching the web RoomEnvironment role.

## Milestone 17: wall-mounted signage

- `scripts/World/GraffitiLayer.cs` rewritten to the current `LEVEL0_GRAFFITI` set from `graffiti.ts`: 8 marks (`M.E.G. RULE / DO NOT RUN`, `ASYNC / THRESHOLD 04`, `DAY 9`, `IT HEARS / YOUR STEPS`, `STAY LOW`, `ROOMS / REPEAT`, `BLUE TAPE / IS A DOOR`, `WHITE DOOR / THREE TRUTHS`), each placed 12 mm off the interior wall face with the matching yaw and no autowrap or double-sided rendering.
- `scripts/World/StageBuilder.cs`: Level 1 signs moved from loose coordinates onto closed wall faces like `stages.ts`: `FREIGHT ONLY` on the east wall of cell (0,0), `BAY 02` on the west wall of (2,0), `NO SMOKING` on the west wall of (0,2), `MAINTENANCE` on the west wall of (0,1) with facing into the room, and `STORAGE ↓` on the east wall of (3,0). Added `DoubleSided = false` to stage and prologue labels.
- `scripts/World/PrologueWorld.cs`: wall labels are single-sided so they do not show through surfaces from behind.
- Regenerated `assets/i18n/translations.csv` with the new sign strings.

## Milestone 18: hound presence model

- `scripts/Game/Presences.cs`: `BuildHound` replaced the capsule placeholder with a full port of `buildHound` from `src/level0/render/presence-models.ts`: ellipsoid torso, chest and haunches, side wounds, seven spine cones and rib pairs, front and rear legs with joint spheres, paws and bone-tipped toes, neck, skull, jaw, teeth, ears, unshaded ember eyes and three-segment tail. Uses the same five materials and XYZ Euler rotations as the web builder.

## Milestone 19: generated hall view distance and light fade

- `scripts/World/GeneratedWorld.cs`: streamed hall load radius raised from 2 to 4 cells (matches the web chunk `LOAD_RADIUS = 4`, 9x9 cells around the player instead of 5x5), with unload after radius + 1. Distant rooms and their lamps now exist before the player walks up to them.
- New generated lamps inside the streaming ring fade in over 0.45 s from zero instead of snapping on; the initial batch at scene start is already lit. Lamp range and attenuation match the web point light (`9.5 m`, `1.55`).
- `RampLights` runs every frame even when the player stays in the same cell; `Main.cs` passes frame delta into `GeneratedWorld.Update`.
- Blackout dimming now respects the per-lamp fade value.

## Milestone 20: heartbeat, collisions and title music

- `scripts/Audio/AudioManager.cs`: heartbeat stress now follows the web formula in `main.ts` and `ambience.ts`: sealed loop, nearby noclip trigger, wing entity home, Being chase/investigate/search/near proximity and player sprinting. The thump is a 0.46 s lub-dub WAV with two pitched sine beats and triangle clicks so it reads on laptop speakers. `UpdateHeartbeat` no longer depends on Being distance alone.
- Title music: `AudioManager.SetMenuMusic` loads looping `assets/audio/title.mp3` at 0.4 gain, starts it while the main menu is open and stops it on run start or pause. `Main.UpdateInputState` toggles it with menu state; `Volume` and `Quit` handle it too.
- Collision probes: new `scripts/World/MoveProbe.cs` checks a capsule shape against the physics world. `Being.FollowPath` steers around walls, pillars, furniture and props with angle probing, drops a blocked room-centre waypoint after 0.5 s and never moves into solid geometry. `Presences.UpdateHound` now routes through `BeingNav` and probes movement the same way instead of walking straight through walls.
- `Main.UpdateAmbience` passes sealed state, nearest noclip distance and wing home distance into the audio manager.
- `Presences` accepts the shared `BeingNav` in `Main`.

- Generated glitch STOP signs now use the same octagon texture as the web build (`decals/stop-sign.png`): red fill, cream border and text, alpha cutout and double-sided material, instead of a white box with a red Label3D.

## Next milestones

1. Full encounter behaviour: interactive encounter CRT, changed-room geometry, survival low-duct hound and survival noclip door loop.
2. Full run-report/campaign cloud sync and leaderboard UI.
3. Web/Telegram export verification with installed 4.8 templates.
