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
  const buffer = bytes.subarray(end + 8)
  const views = doc.bufferViews.map((v: { byteOffset?: number; byteLength: number }) => {
    const start = v.byteOffset ?? 0
    assert.ok(start + v.byteLength <= buffer.length)
    return buffer.subarray(start, start + v.byteLength)
  })
  return { doc, views }
}

test('mobile GLBs preserve mesh buffers, materials and author metadata', () => {
  for (const name of ['armchair', 'movie_chair', 'ladderback_chair', 'caveman_cutout']) {
    const url = '/artwork/level0/' + name + '.glb'
    const mobile = 'public' + level0Asset(url, true)
    const source = 'public' + url
    assert.ok(statSync(mobile).size < statSync(source).size / 2)
    const original = glb(source)
    const variant = glb(mobile)
    for (const key of ['asset', 'meshes', 'accessors', 'materials', 'textures', 'nodes']) {
      assert.deepEqual(variant.doc[key], original.doc[key])
    }
    const images = new Set(original.doc.images.map((image: { bufferView: number }) => image.bufferView))
    assert.equal(variant.views.length, original.views.length)
    for (let i = 0; i < original.views.length; i++) {
      if (!images.has(i)) assert.deepEqual(variant.views[i], original.views[i])
    }
  }
})

test('asset profile only redirects generated variants', () => {
  const normal = '/artwork/level0/carpet011-normal.webp'
  assert.equal(level0Asset(normal), normal)
  setMobileAssets(true)
  try {
    assert.equal(level0Asset(normal), '/mobile' + normal)
    assert.equal(level0Asset(normal, false), normal)
    const unchanged = '/artwork/level0/bacteria_lifeform.glb'
    assert.equal(level0Asset(unchanged), unchanged)
    assert.ok(statSync('public' + level0Asset(normal)).size < 160000)
    for (const still of ['doorway', 'armchair', 'depth']) {
      const loading = '/loading/' + still + '.webp'
      assert.equal(level0Asset(loading, true), '/mobile' + loading)
      assert.ok(statSync('public' + level0Asset(loading)).size < 80000)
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
