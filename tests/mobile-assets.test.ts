import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { level0Asset, setMobileAssets } from '../src/app/assets'
import { decodeBank } from '../src/app/audio-bank'

function glb(path: string) {
  const bytes = readFileSync(path)
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const end = 20 + bytes.readUInt32LE(12)
  const doc = JSON.parse(bytes.toString('utf8', 20, end))
  const binStart = end + 8
  const binEnd = binStart + bytes.readUInt32LE(end)
  assert.equal(binEnd, bytes.length)
  const body = bytes.subarray(binStart, binEnd)
  return { doc, body, bytes }
}

function imageBytes(model: ReturnType<typeof glb>, viewIndex: number) {
  const view = model.doc.bufferViews[viewIndex]
  assert.equal(view.buffer ?? 0, 0, 'embedded image must live in the JSON binary buffer')
  const start = view.byteOffset ?? 0
  assert.ok(start + view.byteLength <= model.body.length)
  return model.body.subarray(start, start + view.byteLength)
}

function webpSize(bytes: Buffer) {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') return undefined
  const kind = bytes.toString('ascii', 12, 16)
  if (kind === 'VP8X') return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)]
  if (kind === 'VP8L') {
    return [
      1 + (((bytes[22] & 0x3f) << 8) | bytes[21]),
      1 + (((bytes[24] & 0x0f) << 10) | (bytes[23] << 2) | (bytes[22] >> 6)),
    ]
  }
  if (kind === 'VP8 ') return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff]
  return undefined
}

test('optimized GLBs keep desktop and mobile structure, metadata and size', () => {
  const limits = {
    armchair: [700, 220],
    ladderback_chair: [1220, 100],
    sunk_chair: [820, 190],
  } as const
  for (const name of ['armchair', 'sunk_chair', 'ladderback_chair'] as const) {
    const url = '/artwork/level0/' + name + '.glb'
    const sourcePath = 'public' + url
    const mobilePath = 'public' + level0Asset(url, true)
    assert.ok(readFileSync('artwork-src/level0/' + name + '.glb').length > 0, `${name} source original missing`)
    const desktop = glb(sourcePath)
    const mobile = glb(mobilePath)
    assert.ok(statSync(sourcePath).size < limits[name][0] * 1024, `${name} desktop regressed in size`)
    assert.ok(statSync(mobilePath).size < limits[name][1] * 1024, `${name} mobile regressed in size`)
    assert.ok(statSync(mobilePath).size * 2 < statSync(sourcePath).size, `${name} mobile must stay under half of desktop`)
    for (const model of [desktop, mobile]) {
      for (const extension of ['EXT_meshopt_compression', 'KHR_mesh_quantization']) {
        assert.ok(model.doc.extensionsUsed.includes(extension), `${name} missing ${extension}`)
      }
      assert.ok(model.doc.textures.some((texture: { extensions?: { EXT_texture_webp?: unknown } }) =>
        texture.extensions?.EXT_texture_webp), `${name} has no WebP texture`)
      for (const view of model.doc.bufferViews) {
        if (view.extensions?.EXT_meshopt_compression) {
          const ext = view.extensions.EXT_meshopt_compression
          assert.ok(ext.byteLength > 0 && ext.count > 0)
        }
      }
    }
    for (const key of ['asset', 'scenes', 'nodes', 'meshes', 'materials', 'accessors']) {
      assert.deepEqual(mobile.doc[key], desktop.doc[key], `${name} mobile changed ${key}`)
    }
    assert.equal(mobile.doc.images.length, desktop.doc.images.length, `${name} image count`)
    assert.equal(mobile.doc.textures.length, desktop.doc.textures.length, `${name} texture count`)
    for (const [label, model, limit] of [['desktop', desktop, 1024], ['mobile', mobile, 512]] as const) {
      for (const [index, image] of model.doc.images.entries()) {
        assert.ok(['image/jpeg', 'image/webp'].includes(image.mimeType), `${name} ${label} image ${index} format`)
        const raw = imageBytes(model, image.bufferView)
        if (image.mimeType === 'image/webp') {
          const size = webpSize(raw)
          assert.ok(size, `${name} ${label} image ${index} is not a WebP`)
          assert.ok(size[0] <= limit && size[1] <= limit, `${name} ${label} image ${index} is ${size[0]}x${size[1]}`)
        }
      }
    }
  }
  for (const path of [
    'public/artwork/level0/caveman_cutout.glb',
    'public/mobile/artwork/level0/caveman_cutout.glb',
    'artwork-src/level0/caveman_cutout.glb',
  ]) {
    assert.equal(statSync(path, { throwIfNoEntry: false }), undefined, `${path} uses a non-commercial license and must not ship`)
  }
})

test('asset profile only redirects generated variants', () => {
  const normal = '/artwork/level0/carpet011-normal.ktx2'
  assert.equal(level0Asset(normal), normal)
  setMobileAssets(true)
  try {
    assert.equal(level0Asset(normal), '/mobile' + normal)
    assert.equal(level0Asset(normal, false), normal)
    const unchanged = '/artwork/level0/bacteria_lifeform.glb'
    assert.equal(level0Asset(unchanged), unchanged)
    assert.ok(statSync('public' + level0Asset(normal)).size < 300000)
    for (const still of ['spawn', 'doorway', 'stockroom', 'armchair', 'depth']) {
      const loading = '/loading/' + still + '.webp'
      assert.equal(level0Asset(loading, true), '/mobile' + loading)
      assert.ok(statSync('public' + level0Asset(loading)).size < 80000)
    }
    for (const loop of ['loop', 'halls-loop', 'menu-loop']) {
      for (const extension of ['mp4', 'webm']) {
        const path = 'public/mobile/loading/' + loop + '.' + extension
        assert.ok(statSync(path).size < 120000, `${path} is too heavy for mobile`)
      }
    }
  } finally {
    setMobileAssets(false)
  }
})

test('mobile audio falls back after decode failure and never downloads a second working format', async () => {
  for (const name of ['sounds', 'greeter', 'title'] as const) {
    for (const oggSupported of [true, false]) {
      const fetched: string[] = []
      const request: typeof fetch = async input => {
        fetched.push(String(input))
        return new Response(readFileSync('public' + input))
      }
      const result = {} as AudioBuffer
      const decoder = {
        async decodeAudioData(bytes: ArrayBuffer) {
          if (Buffer.from(bytes).toString('ascii', 0, 4) === 'OggS') throw new Error('Unsupported Opus')
          return result
        },
      }
      assert.equal(await decodeBank(decoder, name, '/desktop.ogg', true, oggSupported, request), result)
      const mp3 = '/mobile/audio/' + name + '.mp3'
      assert.deepEqual(fetched, oggSupported ? ['/mobile/audio/' + name + '.ogg', mp3] : [mp3])
    }
  }
})
