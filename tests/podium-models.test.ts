import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { scanPodiumModels } from '../src/dev/podium-models'

test('podium lists GLB files in known folders and detects mobile copies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'podium-'))
  try {
    const write = (path: string) => {
      mkdirSync(join(dir, path, '..'), { recursive: true })
      writeFileSync(join(dir, path), '')
    }
    write('artwork/level0/models/armchair.glb')
    write('artwork/level0/models/notes.txt')
    write('artwork/level0/props/boxes.glb')
    write('artwork/level0/decals/ignored.glb')
    write('mobile/artwork/level0/models/armchair.glb')

    const models = scanPodiumModels(dir)
    assert.deepEqual(models, [
      {
        id: 'models/armchair.glb',
        group: 'models',
        url: '/artwork/level0/models/armchair.glb',
        mobileUrl: '/mobile/artwork/level0/models/armchair.glb',
      },
      {
        id: 'props/boxes.glb',
        group: 'props',
        url: '/artwork/level0/props/boxes.glb',
      },
    ])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
