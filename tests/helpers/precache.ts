import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

export const OPTIONAL_LOADING_LOOP = /^\/loading\/loop\.(?:mp4|webm)$/

function readPublicList(name: string): string[] {
  const config = readFileSync('vite.config.ts', 'utf8')
  const block = config.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\n\\]`))
  assert.ok(block, `${name} list missing`)
  return [...block[1].matchAll(/'([^']+)'/g)].map(match => match[1])
}

export function readCorePublic(): string[] {
  return readPublicList('CORE_PUBLIC')
}

export function readDeferredPublic(): string[] {
  return readPublicList('DEFERRED_PUBLIC')
}
