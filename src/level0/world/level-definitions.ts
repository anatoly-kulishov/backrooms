import type * as T from 'three'
import type { ZodType } from 'zod'
import type { CopyKey } from '../../app/content/i18n'
import type { CampaignLevel } from '../../shared/run-report'
import type { Motion } from '../../engine/physics/character'
import type { LevelAssetManifest } from '../../app/assets/asset-manifest'
import type { FurnitureAssets } from '../render/furniture'
import type { Level0Metrics } from '../game/metrics'
import type { buildLevel0 } from '../render/scene'
import type { buildStage } from '../render/stages'
import { GENERATOR_VERSION } from '../../shared/run-report'
import { LEVEL_REGISTRY, levelMeta } from '../../app/campaign/level-registry'
import { levelAssetManifest } from '../../app/assets/asset-manifest'
import { campaignProgressSchema } from '../../app/campaign/campaign-schema'

export type Level0Built = Awaited<ReturnType<typeof buildLevel0>>
export type StageBuilt = ReturnType<typeof buildStage>
export type LevelBuilt = Level0Built | StageBuilt

export type LevelBuildContext = {
  scene: T.Scene
  sim: Motion
  metrics?: Level0Metrics
  furniture?: FurnitureAssets
  deferChairs?: boolean
  /** Decorative watchers and ambient hounds; off in Survival. */
  ambientPresences?: boolean
}

export type LevelModule = {
  build(context: LevelBuildContext): Promise<LevelBuilt>
}

/**
 * Level contract for the host. Every level keeps its own code behind a lazy
 * module and declares its copy, save schema and asset manifest in data.
 */
export type LevelDefinition = {
  id: CampaignLevel
  title: CopyKey
  kind: 'procedural' | 'stage'
  survival: boolean
  assets: LevelAssetManifest
  saveVersion: number
  saveSchema: ZodType
  load(): Promise<LevelModule>
  build(context: LevelBuildContext): Promise<LevelBuilt>
  update(built: LevelBuilt, time: number, viewer?: { x: number; z: number }): void
  dispose(scene: T.Scene): void
}

function disposeScene(scene: T.Scene) {
  scene.traverse(object => {
    if (!('geometry' in object) || !('material' in object)) return
    const mesh = object as T.Mesh
    mesh.geometry?.dispose()
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials) material?.dispose()
  })
  scene.clear()
}

function makeDefinition(id: CampaignLevel): LevelDefinition {
  const meta = levelMeta(id)
  let loaded: Promise<LevelModule> | undefined
  const load = () => {
    if (loaded) return loaded
    loaded = meta.kind === 'stage'
      ? import('../render/stages').then(module => ({
          build: async (context: LevelBuildContext) =>
            module.buildStage(context.scene, context.sim, context.metrics),
        }))
      : import('../render/scene').then(module => ({
          build: async (context: LevelBuildContext) =>
            module.buildLevel0(
              context.scene,
              context.sim,
              context.furniture,
              context.metrics,
              context.deferChairs,
              context.ambientPresences,
            ),
        }))
    return loaded
  }
  return {
    id,
    title: meta.name,
    kind: meta.kind,
    survival: meta.survival,
    assets: levelAssetManifest(id),
    saveVersion: GENERATOR_VERSION,
    saveSchema: campaignProgressSchema,
    load,
    async build(context) {
      return (await load()).build(context)
    },
    update(built, time, viewer) {
      if (meta.kind === 'stage') (built as StageBuilt).pulse(time)
      else (built as Level0Built).pulse(time, viewer)
    },
    dispose(scene) {
      disposeScene(scene)
    },
  }
}

const definitions = new Map(LEVEL_REGISTRY.map(meta => [meta.id, makeDefinition(meta.id)]))

export function levelDefinition(id: CampaignLevel): LevelDefinition {
  const definition = definitions.get(id)
  if (!definition) throw new RangeError(`Unknown level: ${id}`)
  return definition
}

export function allLevelDefinitions(): readonly LevelDefinition[] {
  return LEVEL_REGISTRY.map(meta => levelDefinition(meta.id))
}
