import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const PODIUM_FOLDERS = ['models', 'devices', 'props', 'furniture', 'setpieces'] as const

export type PodiumModel = {
  id: string
  group: string
  url: string
  mobileUrl?: string
}

/** GLB models for the dev podium, with mobile copies discovered on disk. */
export function scanPodiumModels(publicDir = 'public', root = '/artwork/level0'): PodiumModel[] {
  const base = join(publicDir, ...root.split('/').filter(Boolean))
  const models: PodiumModel[] = []
  for (const folder of PODIUM_FOLDERS) {
    const dir = join(base, folder)
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir).sort()) {
      if (!name.toLowerCase().endsWith('.glb')) continue
      const file = join(dir, name)
      if (!statSync(file).isFile()) continue
      const url = `${root}/${folder}/${name}`
      const mobile = join(publicDir, 'mobile', ...url.split('/').filter(Boolean))
      models.push({
        id: `${folder}/${name}`,
        group: folder,
        url,
        ...(existsSync(mobile) ? { mobileUrl: `/mobile${url}` } : {}),
      })
    }
  }
  return models
}
