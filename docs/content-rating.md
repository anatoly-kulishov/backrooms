# Content notes for age rating questionnaires

Facts about the current build for completing platform age and content questionnaires. It is not a rating decision.

## Themes and imagery

- First-person exploration of empty liminal interiors: yellow rooms, fluorescent lights, damp carpet, stockrooms, pools, industrial spaces.
- Horror atmosphere with ambient drones, sudden synthesized noises and distant voices.
- Animated entities and watchers appear in darker areas and can pursue or catch the player. The defeat screen is a dark camera-style overlay with a distorted sound tail. There is no visible blood, gore, dismemberment or body horror close-up in the shipped assets.
- No sexual content, nudity, romantic themes, alcohol, tobacco, drugs, gambling, real-money purchases or loot boxes.
- No chat, user-generated content, external social features or links to third-party sites in platform builds.

## Motion, lights and audio

- The game contains flickering fluorescent lights and camera static overlays.
- **Settings > Gameplay > Reduce flashing** reduces exposure flashes and disables the grain overlay. The setting also defaults to on when the browser reports `prefers-reduced-motion: reduce`.
- Loading videos are skipped for reduced motion, **Reduce flashing** and Save-Data.
- Sound and volume can be changed in **Settings > Audio** or muted in one click with the speaker button or `M`.
- Sound captions are enabled by default and describe nearby threats and events.
- The greeter speaks recorded welcome lines in many languages; captions carry the meaning in English or Russian.
- The intro prologue can be skipped in Pause and disabled in **Settings > Gameplay > Real-world intro**.

## Data and online features

- Standalone website builds can offer optional anonymous cloud saves and a leaderboard with a chosen nickname (see `PRIVACY.md`).
- Platform builds (`VITE_PLATFORM=yandex|vk|crazygames`) set `supportsCloud = false`, hide external links and keep progress in the platform storage or localStorage.
- Platform builds load only the target platform's official SDK script for lifecycle events, language and saves. The platform's own terms and privacy policy govern that SDK; the game itself adds no analytics or ad placements.

## Suggested warnings for store cards

- Horror atmosphere, flashing lights, sudden sounds and pursuit by entities.
- Photosensitivity: mention the Reduce flashing setting.
- No age gate or content warning dialog is shown before the menu; add a platform-level age badge or warning if the store requires one.
