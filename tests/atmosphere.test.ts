import test from 'node:test'
import assert from 'node:assert/strict'
import { CELL, coreCell } from '../src/level0/world/plan'
import { configureWorld } from '../src/level0/world/world'
import {
  corridorLow,
  generatedCellKind,
  generatedCellStyle,
  generatedClaustrophobia,
  generatedCeilingProfile,
} from '../src/level0/world/procedural'
import {
  fogDensity,
  INVERTED_FOG_DENSITY,
  LEVEL0_FOG_DENSITY,
  localTightness,
  TIGHT_FOG_PUSH,
} from '../src/level0/game/atmosphere'

test('fog closes in with claustrophobia and in inverted space', () => {
  assert.equal(fogDensity(0), LEVEL0_FOG_DENSITY)
  assert.ok(fogDensity(1) > fogDensity(0))
  assert.equal(fogDensity(1), LEVEL0_FOG_DENSITY + TIGHT_FOG_PUSH)
  assert.ok(fogDensity(1, true) > fogDensity(1))
  assert.equal(fogDensity(0, true), INVERTED_FOG_DENSITY)
})

test('generated crawl passages and narrow corridors box the player in more than plain rooms', () => {
  configureWorld('level0', 42)
  let lowMin = 1
  let plainMax = 0
  let narrowMin = 1
  let sawLow = false
  let sawPlain = false
  let sawNarrow = false
  for (let ix = -24; ix <= 24; ix++) {
    for (let iz = -24; iz <= 24; iz++) {
      if (coreCell(ix, iz)) continue
      const value = generatedClaustrophobia(ix, iz)
      assert.ok(value >= 0 && value <= 1)
      const kind = generatedCellKind(ix, iz)
      if (corridorLow(ix, iz)) {
        sawLow = true
        lowMin = Math.min(lowMin, value)
      } else if (kind === 'corridor') {
        sawNarrow = true
        narrowMin = Math.min(narrowMin, value)
      } else if (kind === 'room' && generatedCellStyle(ix, iz) === 'plain' && generatedCeilingProfile(ix, iz) === 'flat') {
        sawPlain = true
        plainMax = Math.max(plainMax, value)
      }
    }
  }
  assert.ok(sawLow && sawPlain && sawNarrow)
  assert.equal(lowMin, 1)
  assert.ok(narrowMin > plainMax, `narrow ${narrowMin} vs plain ${plainMax}`)
  assert.ok(plainMax <= 0.16)
})

test('local tightness adds crouch pressure and stays bounded', () => {
  configureWorld('level0', 42)
  for (let ix = -24; ix <= 24; ix++) {
    for (let iz = -24; iz <= 24; iz++) {
      if (coreCell(ix, iz) || !corridorLow(ix, iz)) continue
      const x = ix * CELL
      const z = iz * CELL
      assert.equal(localTightness(x, z, false), 1)
      assert.equal(localTightness(x, z, true), 1)
      return
    }
  }
  assert.fail('missing low corridor')
})
