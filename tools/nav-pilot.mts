/**
 * Navigation pilot for future levels: builds a Recast NavMesh from the same
 * solids that feed Rapier on a real campaign stage, then queries paths.
 * Run: npm run pilot:nav
 */
import { performance } from 'node:perf_hooks'
import { BoxGeometry, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { init, NavMeshQuery } from '@recast-navigation/core'
import { threeToSoloNavMesh } from '@recast-navigation/three'
import { createStagePlan, type StagePlan } from '../src/level0/stage-plan'
import type { Solid } from '../src/shared/types'

await init()

function solidsToMeshes(solids: readonly Solid[], options: { includeGates: boolean }) {
  const material = new MeshBasicMaterial()
  const meshes: Mesh[] = []
  for (const [x, y, z, w, h, d, finish] of solids) {
    if (finish === 'ceiling') continue
    if (!options.includeGates && finish === 'gate') continue
    const geometry = new BoxGeometry(w, h, d)
    const mesh = new Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.updateMatrixWorld(true)
    meshes.push(mesh)
  }
  return meshes
}

function pathLength(points: Array<{ x: number; y: number; z: number }>) {
  let total = 0
  for (let index = 1; index < points.length; index++) {
    const a = points[index]
    const b = points[index - 1]
    total += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
  }
  return total
}

async function pilot(plan: StagePlan, includeGates: boolean) {
  const started = performance.now()
  const meshes = solidsToMeshes(plan.solids, { includeGates })
  const built = threeToSoloNavMesh(meshes, {
    cs: 0.2,
    ch: 0.2,
    walkableSlopeAngle: 45,
    walkableClimb: 0.4,
    walkableHeight: 2,
    walkableRadius: 0.5,
    maxEdgeLen: 16,
    maxSimplificationError: 1.1,
    minRegionArea: 4,
    mergeRegionArea: 16,
  })
  const buildMs = performance.now() - started
  if (!built.success) {
    console.log(`gates=${includeGates}: navmesh generation failed: ${built.error}`)
    return
  }
  const query = new NavMeshQuery(built.navMesh)
  const start = new Vector3(plan.start.x, 0.1, plan.start.z)
  const exit = new Vector3(plan.exit.x, 0.1, plan.exit.z)
  const queryAt = performance.now()
  const found = query.computePath(start, exit)
  const queryMs = performance.now() - queryAt
  const last = found.path.at(-1)
  const endGap = last ? Math.hypot(last.x - exit.x, last.z - exit.z) : Infinity
  // computePath can report success for a partial corridor when the goal poly is cut off.
  const reachesExit = found.success && found.path.length > 1 && endGap < 1
  console.log(JSON.stringify({
    stage: plan.id,
    gates: includeGates,
    meshes: meshes.length,
    buildMs: Number(buildMs.toFixed(1)),
    queryMs: Number(queryMs.toFixed(2)),
    success: found.success,
    reachesExit,
    endGap: Number.isFinite(endGap) ? Number(endGap.toFixed(2)) : null,
    points: found.path.length,
    length: Number(pathLength(found.path).toFixed(2)),
    error: found.error?.name,
  }))
}

for (const level of ['level1', 'level2', 'poolrooms', 'level3', 'level4'] as const) {
  const plan = createStagePlan(level, 42)
  await pilot(plan, false)
  await pilot(plan, true)
}
