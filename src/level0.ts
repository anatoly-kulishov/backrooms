import * as T from 'three'
import { CELL, CEILING, WALL, cells, dampSpot } from './level0-plan'
import { level0Layout, level0Wing } from './layout'
import { buildLevel0Props } from './level0-props'
import { loadLevel0Models } from './level0-models'
import { buildLevel0Graffiti } from './level0-graffiti'
import { buildEntity } from './level0-wing'

const loader = new T.TextureLoader()

/** Full wallpaper motif size in metres (Sol: UV tied to world scale). */
const WALL_TILE = { u: 0.82, v: 1.15 }
/** Carpet grain tile in metres - finer than the old ~1.6 m repeat. */
const FLOOR_TILE = 0.62
/** Acoustic ceiling tile pitch in metres. */
const CEIL_TILE = 0.61

function loadMap(url: string, srgb: boolean) {
  const tex = loader.load(url)
  if (srgb) tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  // Renderer clamps to capabilities.getMaxAnisotropy() at upload time.
  tex.anisotropy = 16
  return tex
}

/**
 * Bake world-metre tiling into BoxGeometry UVs so shared materials stay at repeat 1,1.
 * Face order matches Three.js BoxGeometry: +X -X +Y -Y +Z -Z.
 */
function boxUvMeters(geo: T.BoxGeometry, sx: number, sy: number, sz: number, tileU: number, tileV: number) {
  const uv = geo.attributes.uv as T.BufferAttribute
  const faces: Array<[number, number]> = [
    [sz, sy],
    [sz, sy],
    [sx, sz],
    [sx, sz],
    [sx, sy],
    [sx, sy],
  ]
  for (let f = 0; f < 6; f++) {
    const ru = faces[f][0] / tileU
    const rv = faces[f][1] / tileV
    const o = f * 4
    for (let i = 0; i < 4; i++) {
      const idx = o + i
      uv.setXY(idx, uv.getX(idx) * ru, uv.getY(idx) * rv)
    }
  }
  uv.needsUpdate = true
}

/** Build Level 0 visuals with CC0 Backrooms textures + Carpet011 floor. */
export function buildLevel0(scene: T.Scene) {
  const wallMap = loadMap('/artwork/level0/backrooms-wall-diffuse.png', true)
  const wallNorm = loadMap('/artwork/level0/backrooms-wall-normal.png', false)
  // ambientCG Carpet011 (CC0) - Sol A/B winner candidate vs amini carpet.
  const floorMap = loadMap('/artwork/level0/carpet011-color.jpg', true)
  const floorNorm = loadMap('/artwork/level0/carpet011-normal.jpg', false)
  const ceilMap = loadMap('/artwork/level0/backrooms-ceiling-tile-diffuse.png', true)

  const wallMat = new T.MeshStandardMaterial({
    map: wallMap,
    normalMap: wallNorm,
    normalScale: new T.Vector2(0.45, 0.45),
    roughness: 0.88,
    metalness: 0,
  })
  const floorMat = new T.MeshStandardMaterial({
    map: floorMap,
    normalMap: floorNorm,
    normalScale: new T.Vector2(0.55, 0.55),
    // Slight ochre so Carpet011 sits in the yellow Backrooms grade.
    color: '#e8d9a8',
    roughness: 0.96,
    metalness: 0,
  })
  const ceilMat = new T.MeshStandardMaterial({
    map: ceilMap,
    roughness: 0.86,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  const lampMat = new T.MeshStandardMaterial({
    color: '#f4ffe8',
    emissive: '#f4ffe8',
    emissiveIntensity: 0.85,
    roughness: 1,
    metalness: 0,
  })
  const mountMat = new T.MeshStandardMaterial({ color: '#9aa090', roughness: 0.7, metalness: 0.1 })
  const darkPanelMat = new T.MeshStandardMaterial({
    color: '#9a9688',
    emissive: '#2a2818',
    emissiveIntensity: 0.08,
    roughness: 0.9,
    metalness: 0,
  })

  // Landmark damp patch floating just above the carpet in the start room.
  const stain = new T.Mesh(
    new T.CircleGeometry(dampSpot.radius, 28),
    new T.MeshStandardMaterial({
      color: '#5a4828',
      transparent: true,
      opacity: 0.42,
      roughness: 1,
      metalness: 0,
      depthWrite: false,
    }),
  )
  stain.rotation.x = -Math.PI / 2
  stain.position.set(dampSpot.x, 0.01, dampSpot.z)
  scene.add(stain)

  scene.background = new T.Color('#16140e')
  scene.fog = new T.FogExp2(0x16140e, 0.038)
  scene.add(new T.AmbientLight(0xfff2c8, 0.28))

  const shiftMeshes: T.Mesh[] = []

  for (const solid of level0Layout) {
    const [x, y, z, w, h, d, finish] = solid
    if (finish === 'prop') continue
    const mat =
      finish === 'floor' ? floorMat : finish === 'ceiling' ? ceilMat : wallMat
    const geo = new T.BoxGeometry(w, h, d)
    if (finish === 'floor') boxUvMeters(geo, w, h, d, FLOOR_TILE, FLOOR_TILE)
    else if (finish === 'ceiling') boxUvMeters(geo, w, h, d, CEIL_TILE, CEIL_TILE)
    else boxUvMeters(geo, w, h, d, WALL_TILE.u, WALL_TILE.v)
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.receiveShadow = finish === 'floor' || finish === 'wall' || finish === 'shift' || finish === 'noclip'
    mesh.castShadow = finish === 'wall' || finish === 'shift' || finish === 'noclip'
    if (finish === 'shift') {
      mesh.visible = false
      shiftMeshes.push(mesh)
    }
    scene.add(mesh)
  }

  const tapeMat = buildNoclipTape(scene)
  buildLevel0Props(scene)
  buildLevel0Graffiti(scene)
  void loadLevel0Models(scene).catch(err => console.warn('Level 0 prop models unavailable', err))
  const entity = buildEntity(scene, level0Wing)

  const litCells = [...cells, ...level0Wing.cells]
  const panelGeo = new T.BoxGeometry(1.05, 0.025, 0.42)
  for (const [ix, iz] of litCells) {
    const cx = ix * CELL
    const cz = iz * CELL
    const dimCell = (ix === 0 && iz === 2) || ix >= 4
    const offsets: Array<[number, number, boolean]> = [
      [-1.05, -0.85, true],
      [1.05, -0.85, !dimCell],
      [-1.05, 0.85, !dimCell],
      [1.05, 0.85, dimCell ? false : (ix + iz) % 2 === 0],
    ]
    for (const [ox, oz, lit] of offsets) {
      const panel = new T.Mesh(panelGeo, lit ? lampMat : darkPanelMat)
      panel.position.set(cx + ox, CEILING - 0.12, cz + oz)
      scene.add(panel)
      for (const side of [-0.48, 0.48] as const) {
        const mount = new T.Mesh(new T.BoxGeometry(0.06, 0.03, 0.12), mountMat)
        mount.position.set(cx + ox + side, CEILING - 0.12, cz + oz)
        scene.add(mount)
      }
    }
    const lamp = new T.PointLight(dimCell ? 0xc4b48a : 0xfff3d0, dimCell ? 0.38 : 1.05, dimCell ? 7 : 9.5, 1.55)
    lamp.position.set(cx, CEILING - 0.35, cz)
    scene.add(lamp)
  }

  function pulse(time: number) {
    tapeMat.emissiveIntensity = 0.04 + 0.05 * (0.5 + 0.5 * Math.sin(time * 1.4))
  }

  return { rooms: cells.length + level0Wing.cells.length, shiftMeshes, pulse, entity }
}

/**
 * Kane Pixels cue: blue painter's tape door on ordinary wallpaper.
 * Strips cross past the corners so the outline reads as tape, not a frame.
 */
function buildNoclipTape(scene: T.Scene) {
  const tapeMat = new T.MeshStandardMaterial({
    color: '#2f62c4',
    emissive: '#1a3f8a',
    emissiveIntensity: 0.06,
    roughness: 0.9,
    metalness: 0.02,
  })
  const wallZ = -CELL / 2 + WALL / 2
  const faceZ = wallZ + WALL / 2 + 0.014
  const doorW = 1.02
  const doorH = 2.12
  const doorY = 0.06 + doorH / 2
  const strip = 0.048
  const over = 0.085
  const depth = 0.01

  const add = (w: number, h: number, x: number, y: number) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, depth), tapeMat)
    mesh.position.set(x, y, faceZ)
    scene.add(mesh)
  }
  add(doorW + 2 * over, strip, 0, doorY + doorH / 2)
  add(doorW + 2 * over, strip, 0, doorY - doorH / 2)
  add(strip, doorH + 2 * over, -doorW / 2, doorY)
  add(strip, doorH + 2 * over, doorW / 2, doorY)
  return tapeMat
}
