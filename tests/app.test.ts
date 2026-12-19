import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { CHANGELOG, localizedChangelog } from '../src/app/changelog'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

test('changelog starts with the current package version', () => {
  assert.equal(CHANGELOG[0].version, pkg.version)
})

test('every changelog release has Russian and English highlights', () => {
  for (const entry of CHANGELOG) {
    assert.ok(entry.highlights.en.length > 0, `${entry.version} en`)
    assert.ok(entry.highlights.ru.length > 0, `${entry.version} ru`)
    for (const text of [...entry.highlights.en, ...entry.highlights.ru]) {
      assert.ok(text.trim().length > 0)
      assert.doesNotMatch(text, /[\u2013\u2014]/, 'no en or em dash')
    }
    assert.deepEqual(
      localizedChangelog('en').find(release => release.version === entry.version)?.highlights,
      [...entry.highlights.en],
    )
  }
})
