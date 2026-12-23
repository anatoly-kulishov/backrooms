import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { level0Asset, setMobileAssets } from '../src/app/assets/assets'
import { basisTranscoderPath } from '../src/engine/render/textures'

const SURFACE_MAPS = [
  'backrooms-wall-diffuse.ktx2',
  'backrooms-wall-normal.ktx2',
  'backrooms-wall-roughness.ktx2',
  'carpet011-color.ktx2',
  'carpet011-normal.ktx2',
  'carpet011-roughness.ktx2',
  'backrooms-ceiling-tile-diffuse.ktx2',
  'backrooms-ceiling-tile-normal.ktx2',
  'backrooms-ceiling-tile-roughness.ktx2',
] as const
const KTX2_MAGIC = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a])

test('Level 0 wall, carpet and ceiling maps keep desktop and mobile variants', () => {
  setMobileAssets(true)
  try {
    for (const name of SURFACE_MAPS) {
      const url = '/artwork/level0/surfaces/' + name
      const desktop = statSync('public' + url)
      const mobileUrl = level0Asset(url)
      assert.equal(mobileUrl, '/mobile' + url)
      const mobile = statSync('public' + mobileUrl)
      assert.ok(desktop.size > 4 * 1024, `${name} desktop map is empty`)
      assert.ok(mobile.size > 1024, `${name} mobile map is empty`)
      assert.ok(mobile.size < desktop.size, `${name} mobile map should be smaller`)
      for (const path of ['public' + url, 'public' + mobileUrl]) {
        assert.deepEqual(readFileSync(path).subarray(0, 12), KTX2_MAGIC, `${path} is not KTX2`)
      }
    }
  } finally {
    setMobileAssets(false)
  }
})

test('Basis transcoder paths resolve for root and relative builds', () => {
  assert.equal(basisTranscoderPath('/'), '/basis/')
  assert.equal(basisTranscoderPath('/sub/'), '/sub/basis/')
  assert.equal(basisTranscoderPath('./'), './basis/')
  assert.ok(statSync('public/basis/basis_transcoder.js').size > 10_000)
  assert.ok(statSync('public/basis/basis_transcoder.wasm').size > 100_000)
})
