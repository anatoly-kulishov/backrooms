import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { Box3, Mesh, Texture } from 'three'
import { DEFERRED_ASSETS, levelPublicAssets } from '../src/app/assets/asset-manifest'
import { level0Asset, setMobileAssets } from '../src/app/assets/assets'
import { decodeBank } from '../src/app/audio/audio-bank'
import { createGltfLoader } from '../src/engine/render/gltf'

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
    const url = '/artwork/level0/models/' + name + '.glb'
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

test('Level 0 set-piece models keep desktop and mobile WebP variants', () => {
  const limits = {
    ladder: [160, 90],
    furniture_pile: [450, 240],
    hazmat: [760, 300],
    hazmat_case: [50, 30],
  } as const
  for (const name of Object.keys(limits) as Array<keyof typeof limits>) {
    const url = `/artwork/level0/setpieces/${name}.glb`
    assert.ok(levelPublicAssets('level0').includes(url), `${name} missing from level manifest`)
    assert.ok(DEFERRED_ASSETS.includes(url), `${name} missing from deferred warming`)
    assert.equal(level0Asset(url, true), '/mobile' + url)
    const desktop = glb('public' + url)
    const mobile = glb('public' + level0Asset(url, true))
    assert.ok(statSync('public' + url).size < limits[name][0] * 1024, `${name} desktop budget`)
    assert.ok(statSync('public' + level0Asset(url, true)).size < limits[name][1] * 1024, `${name} mobile budget`)
    assert.ok(mobile.bytes.length < desktop.bytes.length, `${name} mobile larger than desktop`)
    for (const [label, model, limit] of [['desktop', desktop, 1024], ['mobile', mobile, 512]] as const) {
      for (const ext of ['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp']) {
        assert.ok(model.doc.extensionsRequired.includes(ext), `${name} ${label} missing ${ext}`)
      }
      assert.ok(model.doc.images.length > 0)
      for (const image of model.doc.images) {
        const size = webpSize(imageBytes(model, image.bufferView))
        assert.ok(size && Math.max(...size) <= limit, `${name} ${label} invalid or oversized WebP`)
      }
    }
    assert.equal(mobile.doc.images.length, desktop.doc.images.length)
    for (const key of ['scenes', 'nodes', 'meshes', 'materials', 'accessors']) {
      assert.deepEqual(mobile.doc[key], desktop.doc[key], `${name} mobile changed ${key}`)
    }
  }
})

test('story props and devices retain UVs, PBR maps and placement on both profiles', async () => {
  // Node has no image decoder. Check the actual embedded WebP bytes separately.
  const loader = createGltfLoader().register(() => ({
    name: 'EXT_texture_webp',
    loadTexture: async () => new Texture(),
  }))
  const bounds = async (model: ReturnType<typeof glb>) => {
    const { scene } = await loader.parseAsync(Uint8Array.from(model.bytes).buffer, '')
    let triangles = 0
    let printedSurfaces = 0
    scene.traverse(mesh => {
      if (!(mesh instanceof Mesh)) return
      triangles += mesh.geometry.index.count / 3
      if (mesh.material.map) {
        printedSurfaces++
        assert.equal(mesh.material.map.channel, 0)
        assert.ok(mesh.material.roughnessMap)
        assert.ok(mesh.geometry.hasAttribute('uv'))
      }
    })
    assert.ok(printedSurfaces > 0, 'expected a textured surface')
    assert.ok(triangles > 0 && triangles < 10_000)
    return new Box3().setFromObject(scene, true)
  }
  for (const name of [
    'greeter', 'almond', 'devices/radio', 'devices/crt',
    'devices/stockroom_cabinet', 'devices/outlet', 'devices/switch', 'devices/vhs',
  ]) {
    const url = '/artwork/level0/' + (name.startsWith('devices/') ? '' : 'models/') + name + '.glb'
    assert.equal(level0Asset(url, true), '/mobile' + url)
    assert.ok(levelPublicAssets('level0').includes(url))
    assert.ok(DEFERRED_ASSETS.includes(url))
    const source = await bounds(glb('artwork-src/level0/' + name + '.glb'))
    if (name === 'greeter' || name === 'almond') {
      assert.ok(Math.abs(source.min.y) < 0.001)
      assert.ok(Math.abs(source.max.y - (name === 'greeter' ? 2.136 : 0.288)) < 0.005)
    }
    const desktop = glb('public' + url)
    const mobile = glb('public' + level0Asset(url, true))
    assert.ok(desktop.bytes.length < 350 * 1024, `${name} desktop budget`)
    assert.ok(mobile.bytes.length < 155 * 1024 && mobile.bytes.length < desktop.bytes.length, `${name} mobile budget`)
    for (const [model, limit] of [[desktop, name === 'greeter' ? 2048 : 1024], [mobile, 512]] as const) {
      for (const ext of ['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp']) {
        assert.ok(model.doc.extensionsRequired.includes(ext), `${name} missing ${ext}`)
      }
      assert.ok(model.doc.images.length >= 2)
      for (const image of model.doc.images) {
        const size = webpSize(imageBytes(model, image.bufferView))
        assert.ok(size && Math.max(...size) <= limit, `${name} invalid or oversized WebP`)
      }
      const box = await bounds(model)
      assert.ok(box.min.distanceTo(source.min) < 0.001 && box.max.distanceTo(source.max) < 0.001, `${name} bounds`)
    }
  }
})

test('Level 0 decal atlases have desktop and compact mobile variants', () => {
  const url = '/artwork/level0/decals/wall-marks.webp'
  assert.ok(levelPublicAssets('level0').includes(url))
  assert.ok(DEFERRED_ASSETS.includes(url))
  assert.equal(level0Asset(url, true), '/mobile' + url)
  const desktop = readFileSync('public' + url)
  const mobile = readFileSync('public' + level0Asset(url, true))
  assert.deepEqual(webpSize(desktop), [2048, 2048])
  assert.deepEqual(webpSize(mobile), [1024, 1024])
  assert.ok(mobile.length < desktop.length)
})

test('lore atlas locales stay out of deferred warming and have compact variants', () => {
  for (const language of ['en', 'ru']) {
    const url = `/artwork/level0/decals/lore-${language}.webp`
    assert.ok(!DEFERRED_ASSETS.includes(url), 'lore locale must load on demand')
    assert.equal(level0Asset(url, true), '/mobile' + url)
    const desktop = readFileSync('public' + url)
    const mobile = readFileSync('public' + level0Asset(url, true))
    assert.deepEqual(webpSize(desktop), [1536, 896])
    assert.deepEqual(webpSize(mobile), [768, 448])
    assert.ok(mobile.length < desktop.length)
  }
})

test('stockroom safety poster ships compact English and Russian textures on both profiles', () => {
  for (const url of [
    '/artwork/level0/decals/safety-poster.webp',
    '/artwork/level0/decals/safety-poster-ru.webp',
  ]) {
    assert.ok(DEFERRED_ASSETS.includes(url), url)
    assert.equal(level0Asset(url, true), url)
    const poster = readFileSync('public' + url)
    assert.deepEqual(webpSize(poster), [480, 640], url)
    assert.ok(poster.length < 48 * 1024, url)
  }
})

test('missing-person flyer ships English and Russian printed photo textures on both profiles', () => {
  for (const url of [
    '/artwork/level0/decals/missing-poster.webp',
    '/artwork/level0/decals/missing-poster-ru.webp',
  ]) {
    assert.ok(DEFERRED_ASSETS.includes(url), url)
    assert.equal(level0Asset(url, true), url)
    const poster = readFileSync('public' + url)
    assert.deepEqual(webpSize(poster), [768, 1024], url)
    assert.ok(poster.length < 96 * 1024, url)
  }
})

test('asset profile only redirects generated variants', () => {
  const normal = '/artwork/level0/surfaces/carpet011-normal.ktx2'
  assert.equal(level0Asset(normal), normal)
  setMobileAssets(true)
  try {
    assert.equal(level0Asset(normal), '/mobile' + normal)
    assert.equal(level0Asset(normal, false), normal)
    const unchanged = '/artwork/level0/models/bacteria_lifeform.glb'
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
    for (const extension of ['mp4', 'webm']) {
      const path = 'public/mobile/loading/menu-loop-portrait.' + extension
      assert.ok(statSync(path).size < 400000, `${path} is too heavy for the portrait title loop`)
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
