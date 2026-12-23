import assert from 'node:assert/strict'
import test from 'node:test'
import { Texture } from 'three'
import { FrameBudget, initialQuality, isSoftwareRenderer, parseQuality, pixelRatio, profiles, type Quality } from '../src/engine/render/quality'
import { CELL } from '../src/level0/world/plan'
import { setTextureAnisotropyLimit, tuneTexture, WORLD_ANISOTROPY } from '../src/engine/render/materials'
import { reachableLightCells, sampleLamps } from '../src/level0/render/scene'

test('quality preference overrides mobile defaults while unknown values fall back to auto', () => {
  assert.equal(initialQuality(true, false, 'auto'), 'balanced')
  assert.equal(initialQuality(false, true, 'auto'), 'balanced')
  assert.equal(initialQuality(false, false, parseQuality('other')), 'high')
  assert.equal(initialQuality(true, true, parseQuality('high')), 'high')
  assert.equal(initialQuality(false, false, parseQuality('low')), 'low')
})

test('render and sampler budgets apply in portrait, landscape and on high DPI monitors', () => {
  try {
    for (const profile of ['low', 'balanced', 'high'] as const) {
      const limits = profiles[profile]
      for (const [w, h] of [[393, 852], [852, 393], [3840, 2160]]) {
        const ratio = pixelRatio(profile, w, h, 3, 0)
        assert.ok(ratio > 0 && ratio <= limits.dpr)
        assert.ok(Math.floor(w * ratio) * Math.floor(h * ratio) <= limits.pixels)
        assert.ok(pixelRatio(profile, w, h, 3, 0.5) <= ratio)
      }
      setTextureAnisotropyLimit(limits.anisotropy)
      assert.equal(tuneTexture(new Texture(), { anisotropy: 16 }).anisotropy, limits.anisotropy)
    }
  } finally {
    setTextureAnisotropyLimit(WORLD_ANISOTROPY)
  }
  assert.equal(profiles.low.shadowSize, 0)
})

test('software WebGL renderers are detected from the debug renderer string', () => {
  const fake = (renderer: string) => ({
    RENDERER: 0x1f01,
    getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 0x9246 }),
    getParameter: () => renderer,
  }) as unknown as WebGL2RenderingContext
  assert.equal(isSoftwareRenderer(fake('Google SwiftShader')), true)
  assert.equal(isSoftwareRenderer(fake('llvmpipe (LLVM 15.0)')), true)
  assert.equal(isSoftwareRenderer(fake('ANGLE (Apple, Apple M3 Pro, OpenGL 4.1)')), false)
})

test('automatic quality only steps down after consecutive slow windows and stops at low', () => {
  const steady = new FrameBudget()
  let steady30: Quality = 'high'
  for (let i = 0; i < 300; i++) steady30 = steady.sample(33, steady30)
  assert.equal(steady30, 'high', '30 fps stays playable without downgrading')
  const budget = new FrameBudget()
  let current: Quality = 'high'
  const run = (frames: number, ms: number) => {
    for (let i = 0; i < frames; i++) current = budget.sample(ms, current)
    return current
  }
  assert.equal(run(60, 50), 'high')
  assert.equal(run(60, 16), 'high')
  assert.equal(run(119, 50), 'high')
  assert.equal(run(1, 50), 'balanced')
  assert.equal(run(120, 50), 'low')
  assert.equal(run(120, 50), 'low')
  assert.equal(run(240, 50), 'low')
})

test('sealed gate blocks light even with a route around the wall', () => {
  assert.ok(reachableLightCells(1, 0, false).has('1,1'))
  assert.ok(!reachableLightCells(1, 0, true).has('1,1'))
  assert.ok(!reachableLightCells(1, 1, true).has('1,0'))
})

test('sound and exposure share at most twelve sight checks, including during blackouts', () => {
  const lamps = Array.from({ length: 60 }, (_, i) => ({
    x: CELL + i / 10, z: 0, y: 2.8, state: 'lit' as const,
  })).reverse()
  let calls = 0
  const blocked = sampleLamps(lamps, 0, 0, () => { calls++; return false })
  assert.equal(calls, 12)
  assert.equal(blocked.locallyLit, false)
  assert.equal(blocked.lamps.length, 4)
  assert.ok(blocked.lamps.every(lamp => lamp.occluded))
  const visible = sampleLamps(lamps, 0, 0, (_x, _z, lx) => lx > CELL + 0.8)
  assert.equal(visible.locallyLit, true)
  assert.equal(visible.lamps[0].x, CELL + 0.9)
  assert.equal(sampleLamps(lamps, CELL, 0, () => false).locallyLit, true)
  assert.deepEqual(sampleLamps([{ ...lamps[0], state: 'dead' }], 0, 0, () => assert.fail()), {
    locallyLit: false, lamps: [],
  })
})
