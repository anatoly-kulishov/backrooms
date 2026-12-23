import type { CampaignLevel } from '../../shared/run-report'

/** Shell and first-screen files installed synchronously with the service worker. */
export const SHELL_ASSETS = [
  '/manifest.webmanifest',
  '/icons/favicon.svg',
  '/icons/favicon-16.png',
  '/icons/favicon-32.png',
  '/icons/favicon-48.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/loading/spawn.webp',
  '/loading/doorway.webp',
  '/loading/stockroom.webp',
] as const

/** Sound banks shared by the menu and every level; listed for future lazy loading. */
export const SHARED_AUDIO = ['sounds.ogg', 'title.ogg', 'greeter.ogg'] as const

const LEVEL0_TEXTURES = [
  '/artwork/level0/surfaces/backrooms-wall-diffuse.ktx2',
  '/artwork/level0/surfaces/backrooms-wall-normal.ktx2',
  '/artwork/level0/surfaces/backrooms-wall-roughness.ktx2',
  '/artwork/level0/surfaces/carpet011-color.ktx2',
  '/artwork/level0/surfaces/carpet011-normal.ktx2',
  '/artwork/level0/surfaces/carpet011-roughness.ktx2',
  '/artwork/level0/surfaces/backrooms-ceiling-tile-diffuse.ktx2',
  '/artwork/level0/surfaces/backrooms-ceiling-tile-normal.ktx2',
  '/artwork/level0/surfaces/backrooms-ceiling-tile-roughness.ktx2',
  '/artwork/level0/decals/outlet-detail.webp',
  '/artwork/level0/decals/switch-detail.webp',
  '/artwork/level0/decals/stain.webp',
  '/artwork/level0/decals/wall-marks.webp',
  '/artwork/level0/decals/safety-poster.webp',
  '/artwork/level0/decals/safety-poster-ru.webp',
  '/artwork/level0/decals/missing-poster.webp',
  '/artwork/level0/decals/missing-poster-ru.webp',
] as const

/** KTX2 transcoder files loaded before the first compressed surface decode. */
export const COMPRESSION_ASSETS = [
  '/basis/basis_transcoder.js',
  '/basis/basis_transcoder.wasm',
] as const

const LEVEL0_MODELS = [
  '/artwork/level0/models/greeter.glb',
  '/artwork/level0/models/almond.glb',
  '/artwork/level0/devices/radio.glb',
  '/artwork/level0/devices/crt.glb',
  '/artwork/level0/devices/stockroom_cabinet.glb',
  '/artwork/level0/devices/outlet.glb',
  '/artwork/level0/devices/switch.glb',
  '/artwork/level0/devices/vhs.glb',
  '/artwork/level0/models/bacteria_lifeform.glb',
  '/artwork/level0/furniture/boxes.glb',
  '/artwork/level0/furniture/cabinet.glb',
  '/artwork/level0/furniture/carton.glb',
  '/artwork/level0/furniture/chair.glb',
  '/artwork/level0/furniture/crt.glb',
  '/artwork/level0/furniture/dresser.glb',
  '/artwork/level0/furniture/sofa.glb',
  '/artwork/level0/furniture/table.glb',
  '/artwork/level0/models/field_case.glb',
  '/artwork/level0/models/mirrored_stop.glb',
  '/artwork/level0/models/window.glb',
  '/artwork/level0/setpieces/ladder.glb',
  '/artwork/level0/setpieces/furniture_pile.glb',
  '/artwork/level0/setpieces/hazmat.glb',
  '/artwork/level0/setpieces/hazmat_case.glb',
] as const

const LEVEL0_PROPS = [
  '/artwork/level0/props/boxes.glb',
  '/artwork/level0/props/broken_crt_monitor.glb',
  '/artwork/level0/props/broken_office_chair_1.glb',
  '/artwork/level0/props/computer_case.glb',
  '/artwork/level0/props/computer_mouse.glb',
  '/artwork/level0/props/damaged_boxes.glb',
  '/artwork/level0/props/damaged_cardboard_pile.glb',
  '/artwork/level0/props/filing_cabinet.glb',
  '/artwork/level0/props/keyboard.glb',
  '/artwork/level0/props/office_chair.glb',
  '/artwork/level0/props/office_table.glb',
  '/artwork/level0/props/on_crt_monitor.glb',
  '/artwork/level0/props/printer.glb',
  '/artwork/level0/props/recorder.glb',
  '/artwork/level0/props/stack_of_paper.glb',
  '/artwork/level0/props/telephone.glb',
  '/artwork/level0/props/trash_can.glb',
  '/artwork/level0/props/vhs_tape.glb',
  '/artwork/level0/props/wall_cctv_camera.glb',
  '/artwork/level0/props/warning_sign_1.glb',
  '/artwork/level0/props/warning_sign_2.glb',
  '/artwork/level0/props/water_cooler.glb',
  '/artwork/level0/props/worm_dossier.glb',
] as const

const LEVEL1_ASSETS = [
  '/artwork/level1/models/barrel.glb',
  '/artwork/level1/models/breaker_box.glb',
  '/artwork/level1/models/drain.glb',
  '/artwork/level1/models/freight_lift.glb',
  '/artwork/level1/models/leak_pipe.glb',
  '/artwork/level1/models/pallet_jack.glb',
  '/artwork/level1/models/pallet_stack.glb',
  '/artwork/level1/models/storage_rack.glb',
] as const

export type LevelAssetManifest = {
  textures: readonly string[]
  models: readonly string[]
  props: readonly string[]
  stills: readonly string[]
  audio: readonly string[]
}

export const LEVEL_ASSET_MANIFEST: Partial<Record<CampaignLevel, LevelAssetManifest>> = {
  level0: {
    textures: LEVEL0_TEXTURES,
    models: [...LEVEL0_MODELS, '/loading/armchair.webp', '/loading/depth.webp'],
    props: LEVEL0_PROPS,
    stills: ['/loading/spawn.webp', '/loading/doorway.webp', '/loading/stockroom.webp', '/loading/armchair.webp', '/loading/depth.webp'],
    audio: SHARED_AUDIO,
  },
  level1: {
    textures: [], models: LEVEL1_ASSETS,
    props: [], stills: ['/loading/freight.webp'], audio: SHARED_AUDIO,
  },
}

/** Every public file warmed in the background after the menu is ready. */
export const DEFERRED_ASSETS = [...new Set([
  ...COMPRESSION_ASSETS,
  ...Object.values(LEVEL_ASSET_MANIFEST).flatMap(manifest => [
    ...manifest.textures,
    ...manifest.models,
    ...manifest.props,
    ...manifest.stills.filter(url => !SHELL_ASSETS.includes(url as typeof SHELL_ASSETS[number])),
  ]),
])]

export function levelAssetManifest(levelId: CampaignLevel): LevelAssetManifest {
  const manifest = LEVEL_ASSET_MANIFEST[levelId]
  if (!manifest) throw new RangeError(`Unknown level assets: ${levelId}`)
  return manifest
}

export function levelPublicAssets(levelId: CampaignLevel): string[] {
  const manifest = levelAssetManifest(levelId)
  return [...new Set([...manifest.textures, ...manifest.models, ...manifest.props, ...manifest.stills])]
}
