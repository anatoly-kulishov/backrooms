import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { level0Asset, setMobileAssets } from '../src/app/assets'

const PACK_PROPS = {
  boxes: 'Oxygen3D',
  broken_crt_monitor: 'Oxygen3D',
  broken_office_chair_1: 'Oxygen3D',
  computer_case: 'Oxygen3D',
  computer_mouse: 'Oxygen3D',
  damaged_boxes: 'Oxygen3D',
  damaged_cardboard_pile: 'Oxygen3D',
  filing_cabinet: 'Oxygen3D',
  keyboard: 'Oxygen3D',
  office_chair: 'Oxygen3D',
  office_table: 'Oxygen3D',
  on_crt_monitor: 'Oxygen3D',
  printer: 'Oxygen3D',
  recorder: 'Oxygen3D',
  stack_of_paper: 'Oxygen3D',
  standing_mannequin: 'Oxygen3D',
  telephone: 'Oxygen3D',
  trash_can: 'Oxygen3D',
  vhs_tape: 'Oxygen3D',
  wall_cctv_camera: 'Oxygen3D',
  warning_sign_1: 'Oxygen3D',
  warning_sign_2: 'Oxygen3D',
  water_cooler: 'Oxygen3D',
  worm_dossier: 'NightmareBunny',
  kiosk_machine: 'ZwiebelGames',
} as const

type Glb = {
  doc: {
    asset: { extras?: { author?: string; license?: string; source?: string } }
    extensionsUsed?: string[]
    meshes?: Array<{ primitives: Array<{ attributes: { POSITION: number }; indices?: number }> }>
    accessors?: Array<{ min?: number[]; max?: number[]; count: number; type: string }>
    textures?: Array<{ extensions?: { EXT_texture_webp?: unknown } }>
    images?: Array<{ mimeType?: string }>
  }
}

function glb(path: string): Glb & { bytes: Buffer } {
  const bytes = readFileSync(path)
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const end = 20 + bytes.readUInt32LE(12)
  const doc = JSON.parse(bytes.toString('utf8', 20, end))
  return { doc, bytes }
}

test('extracted prop sources are centered, grounded and keep CC BY metadata', () => {
  for (const [name, author] of Object.entries(PACK_PROPS)) {
    const source = glb(`artwork-src/level0/props/${name}.glb`)
    assert.equal(source.doc.asset.extras?.author?.split(' ')[0], author, `${name} author`)
    assert.match(source.doc.asset.extras?.license ?? '', /^CC-BY-4\.0/, `${name} license`)
    assert.match(source.doc.asset.extras?.source ?? '', /^https:\/\/sketchfab\.com\/3d-models\//, `${name} source`)
    assert.ok(source.doc.meshes?.length, `${name} has no meshes`)
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    let minZ = Infinity, maxZ = -Infinity
    for (const mesh of source.doc.meshes) {
      for (const primitive of mesh.primitives) {
        const accessor = source.doc.accessors?.[primitive.attributes.POSITION]
        assert.ok(accessor?.min && accessor.max, `${name} position bounds missing`)
        minX = Math.min(minX, accessor.min[0]); maxX = Math.max(maxX, accessor.max[0])
        minY = Math.min(minY, accessor.min[1]); maxY = Math.max(maxY, accessor.max[1])
        minZ = Math.min(minZ, accessor.min[2]); maxZ = Math.max(maxZ, accessor.max[2])
      }
    }
    assert.ok(Math.abs(minY) < 0.01, `${name} base ${minY.toFixed(3)}`)
    assert.ok(Math.abs(minX + maxX) < 0.02, `${name} X center ${((minX + maxX) / 2).toFixed(3)}`)
    assert.ok(Math.abs(minZ + maxZ) < 0.02, `${name} Z center ${((minZ + maxZ) / 2).toFixed(3)}`)
    const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ)
    assert.ok(span > 0.05 && span < 3, `${name} longest side ${span.toFixed(2)}`)
  }
})

test('shipped pack props are meshopt compressed with desktop and mobile WebP variants', () => {
  for (const name of Object.keys(PACK_PROPS)) {
    const url = `/artwork/level0/props/${name}.glb`
    const desktopPath = 'public' + url
    const mobilePath = 'public' + level0Asset(url, true)
    assert.notEqual(level0Asset(url, true), url, `${name} mobile profile route`)
    assert.ok(statSync(mobilePath).isFile(), `${name} mobile file missing`)
    const desktop = glb(desktopPath)
    const mobile = glb(mobilePath)
    assert.ok(statSync(desktopPath).size < 500 * 1024, `${name} desktop too large`)
    assert.ok(statSync(mobilePath).size < 130 * 1024, `${name} mobile too large`)
    assert.ok(statSync(mobilePath).size <= statSync(desktopPath).size, `${name} mobile larger than desktop`)
    for (const [label, model] of [['desktop', desktop], ['mobile', mobile]] as const) {
      for (const extension of ['EXT_meshopt_compression', 'KHR_mesh_quantization']) {
        assert.ok(model.doc.extensionsUsed?.includes(extension), `${name} ${label} missing ${extension}`)
      }
      assert.ok(model.doc.textures?.some(texture => texture.extensions?.EXT_texture_webp), `${name} ${label} WebP`)
      assert.ok(model.doc.images?.every(image => image.mimeType === 'image/webp'), `${name} ${label} image format`)
      assert.equal(model.doc.asset.extras?.author?.split(' ')[0], PACK_PROPS[name as keyof typeof PACK_PROPS])
    }
  }
})

test('mobile routing covers every new prop and leaves originals reachable', () => {
  setMobileAssets(true)
  try {
    assert.equal(level0Asset('/artwork/level0/props/vhs_tape.glb'), '/mobile/artwork/level0/props/vhs_tape.glb')
    assert.equal(level0Asset('/artwork/level0/props/kiosk_machine.glb', false), '/artwork/level0/props/kiosk_machine.glb')
  } finally {
    setMobileAssets(false)
  }
})
