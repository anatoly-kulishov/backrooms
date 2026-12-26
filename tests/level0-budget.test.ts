import assert from 'node:assert/strict'
import test from 'node:test'
import { Texture } from 'three'
import { FrameBudget, FRAME_WINDOW, initialQuality, isSoftwareRenderer, LONG_FRAME_MS, MIN_RESOLUTION_SCALE, parseQuality, pixelRatio, profiles, QUALITY_ORDER, wantsMobileAssets, type Quality } from '../src/engine/render/quality'
import { CELL } from '../src/level0/world/plan'
import { setTextureAnisotropyLimit, tuneTexture, WORLD_ANISOTROPY } from '../src/engine/render/materials'
import { reachableLightCells, sampleLamps } from '../src/level0/render/scene'

test('quality preference overrides mobile defaults while unknown values fall back to auto', () => {
  assert.equal(initialQuality(true, false, 'auto'), 'low')
  assert.equal(initialQuality(false, true, 'auto'), 'low')
  assert.equal(initialQuality(false, false, parseQuality('other')), 'balanced')
  assert.equal(initialQuality(true, true, parseQuality('high')), 'high')
  assert.equal(initialQuality(false, false, parseQuality('minimal')), 'minimal')
  assert.equal(initialQuality(false, false, 'auto', { saveData: true }), 'minimal')
  assert.equal(initialQuality(false, false, 'auto', { memory: 2 }), 'minimal')
  assert.equal(initialQuality(false, false, 'auto', { cores: 4 }), 'low')
  assert.equal(initialQuality(false, false, 'auto', { cores: 8 }), 'balanced')
  assert.equal(initialQuality(false, false, 'auto', { cores: 8, memory: 8 }), 'high')
  assert.equal(initialQuality(false, false, 'auto', { cores: 4, memory: 8 }), 'low')
  assert.equal(initialQuality(false, true, 'auto', { touch: true, cores: 4 }), 'minimal')
  assert.equal(initialQuality(true, false, 'auto', { telegram: true, cores: 8 }), 'low')
})

test('mobile asset tier follows touch, low profiles and weak device hints', () => {
  assert.equal(wantsMobileAssets('high', { touch: false }), false)
  assert.equal(wantsMobileAssets('high', { touch: true }), true)
  assert.equal(wantsMobileAssets('low', {}), true)
  assert.equal(wantsMobileAssets('minimal', {}), true)
  assert.equal(wantsMobileAssets('balanced', {}), false)
  assert.equal(wantsMobileAssets('balanced', { touch: true }), true)
  assert.equal(wantsMobileAssets('high', { memory: 4 }), true)
  assert.equal(wantsMobileAssets('high', { cores: 4 }), true)
  assert.equal(wantsMobileAssets('high', { saveData: true }), true)
  assert.equal(wantsMobileAssets('high', { memory: 8, cores: 8 }), false)
})

test('render and sampler budgets apply in portrait, landscape and on high DPI monitors', () => {
  try {
    for (const profile of QUALITY_ORDER) {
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
  assert.equal(profiles.minimal.shadowSize, 0)
  assert.equal(profiles.minimal.post, false)
  assert.equal(profiles.minimal.normalMaps, false)
  assert.ok(profiles.minimal.lights < profiles.low.lights)
  assert.ok(profiles.low.lights < profiles.balanced.lights)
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

test('frame budget steps down on consecutive slow p95 windows and floors at minimal scale', () => {
  const fast = new FrameBudget()
  let state = { quality: 'high' as Quality, scale: 1 }
  for (let i = 0; i < 300; i++) state = fast.sample(16.7, state.quality, state.scale)
  assert.equal(state.quality, 'high')
  assert.equal(state.scale, 1)

  const budget = new FrameBudget()
  state = { quality: 'high', scale: 1 }
  const run = (windows: number, ms: number) => {
    for (let i = 0; i < windows * FRAME_WINDOW; i++) state = budget.sample(ms, state.quality, state.scale)
    return state
  }
  // 30 fps is below the high profile target and must step down after two windows.
  assert.equal(run(1, 33).quality, 'high')
  assert.equal(run(1, 33).quality, 'balanced')
  assert.equal(run(1, 33).quality, 'balanced')
  assert.equal(run(1, 33).quality, 'low')
  // Low accepts 30 fps.
  assert.equal(run(4, 33).quality, 'low')
  // 24 fps on low drops to minimal, then scales resolution down to the floor.
  assert.equal(run(2, 42).quality, 'minimal')
  assert.equal(run(2, 42).scale, 0.85)
  assert.equal(run(2, 42).scale, 0.7)
  assert.equal(run(2, 42).scale, MIN_RESOLUTION_SCALE)
  assert.equal(run(4, 42).scale, MIN_RESOLUTION_SCALE)
  // Recovery has hysteresis and raises the scale slowly.
  assert.equal(run(7, 16).scale, MIN_RESOLUTION_SCALE)
  assert.equal(run(1, 16).scale, 0.65)

  // A single long frame drops resolution before touching the quality profile.
  const hitch = new FrameBudget()
  const first = hitch.sample(LONG_FRAME_MS + 1, 'high', 1)
  assert.deepEqual(first, { quality: 'high', scale: 0.85, changed: true, reason: 'scale-down' })
  const second = hitch.sample(LONG_FRAME_MS + 1, 'high', first.scale)
  assert.equal(second.quality, 'high')
  assert.equal(second.reason, 'scale-down')
  const floored = hitch.sample(LONG_FRAME_MS + 1, 'high', MIN_RESOLUTION_SCALE)
  assert.deepEqual(floored, { quality: 'balanced', scale: 1, changed: true, reason: 'quality' })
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
