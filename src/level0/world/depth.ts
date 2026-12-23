import { coreDistance } from '../render/far'

/** Spatial, independent of the player's path and chunk load order. */
export function level0Depth(ix: number, iz: number) {
  return Math.min(1, Math.max(0, (coreDistance(ix, iz) - 2) / 8))
}

export function depthStage(ix: number, iz: number) {
  const depth = level0Depth(ix, iz)
  return depth === 0 ? 0 : 1 + Math.floor(depth * 4)
}
