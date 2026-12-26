import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const LEVELS = ['patch', 'minor', 'major']

export function bumpVersion(version, level) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) throw new Error(`Unsupported version: ${version}`)
  if (!LEVELS.includes(level)) throw new Error(`Unknown release level: ${level}`)
  let major = Number(match[1])
  let minor = Number(match[2])
  let patch = Number(match[3])
  if (level === 'major') {
    major += 1
    minor = 0
    patch = 0
  } else if (level === 'minor') {
    minor += 1
    patch = 0
  } else {
    patch += 1
  }
  return `${major}.${minor}.${patch}`
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function read(root, rel) {
  const path = join(root, rel)
  if (!existsSync(path)) throw new Error(`Missing ${rel}`)
  return readFileSync(path, 'utf8')
}

function changelogVersion(root) {
  const text = read(root, 'src/app/content/changelog-latest.ts')
  const match = /export const RECENT_CHANGELOG[\s\S]*?version:\s*'([^']+)'/.exec(text)
  if (!match) throw new Error('Cannot find first RECENT_CHANGELOG entry')
  return match[1]
}

function bumpFiles(root, oldVersion, nextVersion) {
  const pkg = read(root, 'package.json')
  const pkgNext = pkg.replace(
    new RegExp(`("version":\\s*")${escapeRegExp(oldVersion)}(")`),
    `$1${nextVersion}$2`,
  )
  if (pkgNext === pkg) throw new Error('package.json version field not found')

  const lockText = read(root, 'package-lock.json')
  const lock = JSON.parse(lockText)
  if (lock.version !== oldVersion || lock.packages?.['']?.version !== oldVersion) {
    throw new Error('package-lock.json version fields do not match package.json')
  }
  lock.version = nextVersion
  lock.packages[''].version = nextVersion
  const lockNext = `${JSON.stringify(lock, null, 2)}\n`

  const html = read(root, 'index.html')
  const htmlNext = html.replace(
    new RegExp(`(<span data-version-label>)v${escapeRegExp(oldVersion)}(</span>)`),
    `$1v${nextVersion}$2`,
  )
  if (htmlNext === html) throw new Error('index.html [data-version-label] not found')

  writeFileSync(join(root, 'package.json'), pkgNext)
  writeFileSync(join(root, 'package-lock.json'), lockNext)
  writeFileSync(join(root, 'index.html'), htmlNext)
}

function parseArgs(argv) {
  const args = { level: '', root: process.cwd(), dryRun: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') args.dryRun = true
    else if (arg === '--root') args.root = resolve(argv[++i] ?? '')
    else if (!args.level) args.level = arg
    else throw new Error(`Unexpected argument: ${arg}`)
  }
  if (!LEVELS.includes(args.level)) {
    throw new Error('Usage: node scripts/release.mjs <patch|minor|major> [--dry-run] [--root <dir>]')
  }
  return args
}

function main() {
  const { level, root, dryRun } = parseArgs(process.argv.slice(2))
  const pkg = JSON.parse(read(root, 'package.json'))
  const current = String(pkg.version)
  const next = bumpVersion(current, level)
  if (dryRun) {
    console.log(next)
    return
  }
  const logged = changelogVersion(root)
  if (logged !== next) {
    throw new Error(
      `changelog-latest.ts starts with ${logged}, expected ${next}. Add the release entry first.`,
    )
  }
  bumpFiles(root, current, next)
  console.log(`Bumped ${current} -> ${next} (${level})`)
  console.log('Updated package.json, package-lock.json, index.html')
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
