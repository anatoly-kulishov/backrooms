import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import test from 'node:test'

const root = join(process.cwd(), 'src')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(?:ts|mts|js)$/.test(name) ? [path] : []
  })
}

function moduleId(file: string) {
  return relative(root, file).replaceAll('\\', '/')
}

function graph() {
  const files = new Map(sourceFiles(root).map(file => [moduleId(file), file]))
  const edges = new Map<string, string[]>()
  const pattern = /(?:from\s*|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g
  for (const [id, file] of files) {
    const text = readFileSync(file, 'utf8')
    const targets: string[] = []
    for (const match of text.matchAll(pattern)) {
      const spec = match[1].replace(/[?#].*$/, '')
      const clean = spec.replace(/\.(?:ts|mts|js)$/, '')
      for (const candidate of [clean + '.ts', clean + '.mts', clean + '.js']) {
        const target = join(file, '..', candidate)
        if (!existsSync(target)) continue
        targets.push(moduleId(target))
        break
      }
    }
    edges.set(id, [...new Set(targets)])
  }
  return edges
}

function layer(id: string) {
  if (id === 'start.ts') return 'entry'
  return id.split('/')[0]
}

test('source dependencies form an acyclic graph', () => {
  const edges = graph()
  const state = new Map<string, 'visiting' | 'done'>()
  const trail: string[] = []
  const visit = (id: string) => {
    const current = state.get(id)
    if (current === 'done') return
    if (current === 'visiting') {
      const start = trail.indexOf(id)
      assert.fail('Import cycle: ' + [...trail.slice(start), id].join(' -> '))
    }
    state.set(id, 'visiting')
    trail.push(id)
    for (const next of edges.get(id) ?? []) visit(next)
    trail.pop()
    state.set(id, 'done')
  }
  for (const id of edges.keys()) visit(id)
})

test('engine, app and shared stay independent of the Level 0 game layer', () => {
  const allowed: Record<string, Set<string>> = {
    entry: new Set(['entry', 'app', 'engine', 'shared', 'level0']),
    shared: new Set(['shared']),
    engine: new Set(['engine', 'shared']),
    app: new Set(['app', 'engine', 'shared']),
    level0: new Set(['level0', 'engine', 'shared', 'app']),
    dev: new Set(['dev', 'app', 'engine', 'shared', 'level0']),
  }
  for (const [from, targets] of graph()) {
    for (const to of targets) {
      const fromLayer = layer(from)
      const toLayer = layer(to)
      assert.ok(
        allowed[fromLayer]?.has(toLayer),
        `${from} (${fromLayer}) must not import ${to} (${toLayer})`,
      )
    }
  }
})
