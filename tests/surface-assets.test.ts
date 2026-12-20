import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import test from 'node:test'
import { level0Asset, setMobileAssets } from '../src/app/assets'

const SURFACE_MAPS = [
  'backrooms-wall-diffuse.webp',
  'backrooms-wall-normal.webp',
  'backrooms-wall-roughness.webp',
  'carpet011-color.webp',
  'carpet011-normal.webp',
  'carpet011-roughness.webp',
  'backrooms-ceiling-tile-diffuse.webp',
  'backrooms-ceiling-tile-normal.webp',
  'backrooms-ceiling-tile-roughness.webp',
] as const

test('Level 0 wall, carpet and ceiling maps keep desktop and mobile variants', () => {
  setMobileAssets(true)
  try {
    for (const name of SURFACE_MAPS) {
      const url = '/artwork/level0/' + name
      const desktop = statSync('public' + url)
      const mobileUrl = level0Asset(url)
      assert.equal(mobileUrl, '/mobile' + url)
      const mobile = statSync('public' + mobileUrl)
      assert.ok(desktop.size > 4 * 1024, `${name} desktop map is empty`)
      assert.ok(mobile.size > 1024, `${name} mobile map is empty`)
      assert.ok(mobile.size < desktop.size, `${name} mobile map should be smaller`)
    }
  } finally {
    setMobileAssets(false)
  }
})
