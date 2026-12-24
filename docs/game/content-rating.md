# Content notes for age rating questionnaires

Facts about the current build for completing platform age and content questionnaires. It is not a rating decision.

## Themes and imagery

- First-person exploration of empty liminal interiors: yellow rooms, fluorescent lights, damp carpet, stockrooms and warehouse bays.
- Horror atmosphere with ambient drones, sudden synthesized noises and distant voices.
- Animated entities and watchers appear in darker areas and can pursue or catch the player. The defeat screen is a dark camera-style overlay with a distorted sound tail.
- The dinner room in the east wing includes seated Rocketbox figures at a laid table and an open refrigerator containing a realistic severed head model with a dark neck cross-section. There are no close-up gore scenes, active violence or blood effects in the shipped assets.
- No sexual content, nudity, romantic themes, alcohol, tobacco, drugs, gambling, real-money purchases or loot boxes.
- No chat, user-generated content, external social features or links to third-party sites in platform builds.

## Motion, lights and audio

- The game contains flickering fluorescent lights and camera static overlays.
- **Settings > Gameplay > Reduce flashing** reduces exposure flashes and stops animated grain and tape artifacts. Settings > Graphics > Film grain adjusts grain and tape-noise strength from 0 to 100%. Reduce flashing defaults to on when the browser reports `prefers-reduced-motion: reduce`.
- Loading videos are skipped for reduced motion, **Reduce flashing** and Save-Data.
- The first-launch content warning names flashing lights and explains how to enable **Reduce flashing**.
- Sound, master volume, effects, voice and music levels can be changed in **Settings > Audio**, or muted in one click with the speaker button or `M`. Mono audio and four subtitle sizes (Small, Normal, Large, Extra large) are available there.
- Sound captions are enabled by default and describe nearby threats and events.
- The greeter speaks recorded welcome lines in many languages; captions carry the meaning in English or Russian.
- **Settings > Gameplay** includes camera sway, found footage, Hide HUD, crosshair color with white, amber and cyan dots, field of view, invert vertical look and key rebinding. **Settings > Graphics** includes quality and film grain strength.
- **Practice mode** keeps the Being dormant and marks the run as non-record: checkpoints, records and leaderboards are not changed. It is not a separate difficulty rating.
- The intro prologue can be skipped from Pause and disabled in **Settings > Gameplay > Real-world intro**.

## Data and online features

- Standalone website builds can offer optional anonymous cloud saves and a leaderboard with a chosen nickname (see `docs/privacy.md`).
- Platform builds (`VITE_PLATFORM=yandex|vk|crazygames`) set `supportsCloud = false`, hide external links and keep progress in the platform storage or localStorage.
- Platform builds load only the target platform's official SDK script for lifecycle events, language and saves. The platform's own terms and privacy policy govern that SDK; the game itself adds no analytics or ad placements.

## Suggested warnings for store cards

- Horror atmosphere, flashing lights, sudden sounds, pursuit by entities and a realistic severed head prop in the dinner room.
- Photosensitivity: mention the Reduce flashing setting.
- A practice mode without the Being is available for players who want to explore the levels without pursuit.
- A content warning dialog appears once per device before the menu: horror atmosphere, sudden noises, flashing fluorescent lights and entity pursuit, with a pointer to **Settings > Gameplay > Reduce flashing**. The player confirms it with **I understand** / **Принимаю**; it is stored in `backrooms.safetyNotice` and not shown again. Add a platform-level age badge if the store requires one.
