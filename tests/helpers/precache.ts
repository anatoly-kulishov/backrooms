import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

export const OPTIONAL_LOADING_LOOP = /^\/loading\/loop\.(?:mp4|webm)$/

export function readCorePublic(): string[] {
  const config = readFileSync('vite.config.ts', 'utf8')
  const block = config.match(/const CORE_PUBLIC = \[([\s\S]*?)\n\]/)
  assert.ok(block, 'CORE_PUBLIC list missing')
  return [...block[1].matchAll(/'([^']+)'/g)].map(match => match[1])
}
