import { DEFERRED_ASSETS, SHELL_ASSETS } from '../../src/app/assets/asset-manifest'

export const OPTIONAL_LOADING_LOOP = /^\/loading\/(?:loop|halls-loop|menu-loop)\.(?:mp4|webm)$/

export function readCorePublic(): string[] {
  return [...SHELL_ASSETS]
}

export function readDeferredPublic(): string[] {
  return [...DEFERRED_ASSETS]
}
