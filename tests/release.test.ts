import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

function fixture(version: string, changelogVersion: string): string {
  const root = mkdtempSync(join(tmpdir(), 'backrooms-release-'))
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'x', version }, null, 2) + '\n')
  writeFileSync(
    join(root, 'package-lock.json'),
    JSON.stringify({ name: 'x', version, packages: { '': { name: 'x', version } } }, null, 2) + '\n',
  )
  writeFileSync(join(root, 'index.html'), `<span data-version-label>v${version}</span>\n`)
  mkdirSync(join(root, 'src/app/content'), { recursive: true })
  writeFileSync(
    join(root, 'src/app/content/changelog-latest.ts'),
    `export const RECENT_CHANGELOG = [\n  { version: '${changelogVersion}', highlights: { ru: ['a'], en: ['b'] } },\n]\n`,
  )
  return root
}

test('release dry-run computes patch, minor and major versions', () => {
  const root = fixture('1.2.3', '1.2.3')
  try {
    for (const [level, expected] of [['patch', '1.2.4'], ['minor', '1.3.0'], ['major', '2.0.0']]) {
      const out = execFileSync(
        process.execPath,
        ['scripts/release.mjs', level, '--dry-run', '--root', root],
        { encoding: 'utf8' },
      )
      assert.equal(out.trim(), expected)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('release bump updates package, lock, label and requires matching changelog', () => {
  const root = fixture('1.2.3', '1.2.4')
  try {
    execFileSync(process.execPath, ['scripts/release.mjs', 'patch', '--root', root], { encoding: 'utf8' })
    assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, '1.2.4')
    const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'))
    assert.equal(lock.version, '1.2.4')
    assert.equal(lock.packages[''].version, '1.2.4')
    assert.match(readFileSync(join(root, 'index.html'), 'utf8'), />v1\.2\.4</)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }

  const stale = fixture('1.2.3', '1.2.3')
  try {
    const result = spawnSync(
      process.execPath,
      ['scripts/release.mjs', 'patch', '--root', stale],
      { encoding: 'utf8' },
    )
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /expected 1\.2\.4/)
    assert.equal(JSON.parse(readFileSync(join(stale, 'package.json'), 'utf8')).version, '1.2.3')
  } finally {
    rmSync(stale, { recursive: true, force: true })
  }
})
