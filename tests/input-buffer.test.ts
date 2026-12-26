import assert from 'node:assert/strict'
import test from 'node:test'
import { ActionBuffer } from '../src/engine/input/buffer'

test('an input press stays active for its short window and fires once', () => {
  const buffer = new ActionBuffer()
  assert.equal(buffer.active(0), false)
  buffer.press(1)
  assert.equal(buffer.active(1), true)
  assert.equal(buffer.active(1.14), true)
  assert.equal(buffer.active(1.16), false)
  buffer.press(2)
  buffer.consume()
  assert.equal(buffer.active(2), false)
  buffer.press(3)
  buffer.clear()
  assert.equal(buffer.active(3), false)
})
