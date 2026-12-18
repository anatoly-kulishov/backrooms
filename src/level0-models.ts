import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CELL, CEILING, WALL } from './level0-plan'

const loader = new GLTFLoader()

/** Small authored GLB props: no collisions, all bases sit at y = 0. */
export async function loadLevel0Models(scene: T.Scene) {
  const [stop, ladder, fieldCase] = await Promise.all([
    loader.loadAsync('/artwork/level0/mirrored_stop.glb'),
    loader.loadAsync('/artwork/level0/service_ladder.glb'),
    loader.loadAsync('/artwork/level0/field_case.glb'),
  ])

  // Mirrored STOP in the dim north room, ~2.5 m beyond the south doorway.
  // Model faces +Z, rotate to face the doorway (toward -Z).
  stop.scene.position.set(0.25, 0, CELL * 2 - 0.18)
  stop.scene.rotation.y = Math.PI
  scene.add(stop.scene)

  // Dark field case left at the lower-right end of the blue tape door frame.
  const wallFace = -CELL / 2 + WALL
  fieldCase.scene.position.set(0.72, 0, wallFace + 0.3)
  fieldCase.scene.rotation.y = -0.42
  scene.add(fieldCase.scene)

  // Service ladder on the south wall of cell (2,0), brackets against the wall.
  const ladderX = CELL * 2
  ladder.scene.position.set(ladderX, 0.02, wallFace + 0.2)
  scene.add(ladder.scene)
  addHighNiche(scene, ladderX, wallFace)
}

/** Dark recessed-looking opening above the ladder: ladder stops at its lip. */
function addHighNiche(scene: T.Scene, x: number, wallFace: number) {
  const height = 0.56
  const width = 0.94
  const y = CEILING - 0.32
  const back = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshStandardMaterial({ color: '#14120c', roughness: 1, metalness: 0 }),
  )
  back.position.set(x, y, wallFace + 0.006)
  const ledge = new T.Mesh(
    new T.BoxGeometry(width + 0.06, 0.035, 0.06),
    new T.MeshStandardMaterial({ color: '#8f845e', roughness: 0.9, metalness: 0 }),
  )
  ledge.position.set(x, y - height / 2, wallFace + 0.03)
  const jambMat = new T.MeshStandardMaterial({ color: '#6f6649', roughness: 0.92, metalness: 0 })
  const jambs = [-1, 1].map(side => {
    const jamb = new T.Mesh(new T.BoxGeometry(0.035, height, 0.05), jambMat)
    jamb.position.set(x + side * (width / 2), y, wallFace + 0.025)
    return jamb
  })
  scene.add(back, ledge, ...jambs)
}
