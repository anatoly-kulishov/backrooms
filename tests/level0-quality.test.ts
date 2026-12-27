import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, BoxGeometry, BufferAttribute, Group, InstancedMesh, Mesh, MeshStandardMaterial, Scene, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { BEING_RADIUS, fitCreature } from '../src/level0/game/being'
import { createFurnitureLayer, loadLevel0Furniture, type FurnitureAssets } from '../src/level0/render/furniture'
import { buildLevel0Interactables } from '../src/level0/game/interact'
import { buildPresenceMesh, poseHoundGait } from '../src/level0/game/presences'
import { crtInteractId } from '../src/level0/game/encounters'
import { CELL, WALL, coreCell } from '../src/level0/world/plan'
import { generatedExtrasInCell } from '../src/level0/render/generated-extras'
import { activeWorld, configureWorld } from '../src/level0/world/world'
import { FURNITURE_HALF, furnitureTypes, generatedStructuralGlitches } from '../src/level0/world/procedural'
import { litByLocalLamps } from '../src/level0/render/scene'
import { level0Switches, wallPlatePoint } from '../src/level0/render/props'
import { MODEL_ANISOTROPY, prepareModel, tuneMaterial, tuneTexture } from '../src/engine/render/materials'

test('surface textures share color space, filtering and anisotropy rules', () => {
  const map = tuneTexture(new Texture(), { srgb: true, anisotropy: 16, repeat: true })
  assert.equal(map.colorSpace, 'srgb')
  assert.equal(map.anisotropy, 16)
  assert.equal(map.wrapS, 1000)
  assert.equal(map.wrapT, 1000)
  assert.ok(map.generateMipmaps)
  const normal = tuneTexture(new Texture(), { srgb: false, anisotropy: 8 })
  assert.equal(normal.colorSpace, '')
  assert.equal(normal.anisotropy, 8)
})

test('material and imported model preparation normalizes PBR settings and shadows', () => {
  const color = new Texture()
  const normal = new Texture()
  const rough = new Texture()
  const emissive = new Texture()
  const material = new MeshStandardMaterial({
    map: color,
    normalMap: normal,
    roughnessMap: rough,
    emissiveMap: emissive,
    roughness: 0.02,
    metalness: 0.98,
  })
  tuneMaterial(material, 8)
  assert.equal(color.colorSpace, 'srgb')
  assert.equal(emissive.colorSpace, 'srgb')
  assert.equal(normal.colorSpace, '')
  assert.equal(rough.colorSpace, '')
  assert.equal(color.anisotropy, 8)
  assert.equal(material.roughness, 0.08)
  assert.equal(material.metalness, 0.85)
  assert.equal(material.dithering, true)

  const shared = new MeshStandardMaterial({ map: new Texture() })
  const root = new Group()
  const inner = new Mesh(new BoxGeometry(1, 1, 1), shared)
  inner.castShadow = false
  inner.receiveShadow = false
  root.add(inner)
  prepareModel(root)
  assert.equal(inner.castShadow, true)
  assert.equal(inner.receiveShadow, true)
  const sharedMap = shared.map!
  assert.equal(sharedMap.anisotropy, MODEL_ANISOTROPY)
  assert.equal(sharedMap.colorSpace, 'srgb')
})

test('wall switches toggle shared light circuits and reset reports dark cells', () => {
  const interact = buildLevel0Interactables(new Scene())
  const [south, east, north] = level0Switches
  assert.ok(south && east && north)
  assert.equal(south.cell[0], 0)
  assert.equal(north.cell[1], 1)

  const southPoint = wallPlatePoint(south.x, south.y, south.z, south.axis)
  assert.ok(southPoint.z > south.z, 'south plate sits in front of the wall')
  const eye = new Vector3(southPoint.x, southPoint.y, southPoint.z + 1.2)
  const look = new Vector3(0, 0, -1)
  assert.equal(interact.target(eye, look), south.id)
  assert.equal(interact.hint(south.id), 'useSwitch')
  assert.equal(interact.hint('radio'), 'useRadio')
  assert.equal(interact.isOn(south.id), true)

  const off = interact.use(south.id)
  assert.equal(off.kind, 'switch')
  assert.equal(off.on, false)
  assert.equal(off.message, 'lightOff')
  assert.deepEqual(off.cell, [0, 0])
  assert.equal(interact.isOn(south.id), false)
  // The second start-room switch shares the same circuit.
  const on = interact.use(east.id)
  assert.equal(on.on, true)
  assert.equal(on.message, 'lightOn')
  assert.equal(interact.isOn(east.id), true)
  // Toggle both rooms dark, then verify reset restores them once each.
  interact.use(east.id)
  const northOff = interact.use(north.id)
  assert.deepEqual(northOff.cell, [0, 1])
  const dark = interact.reset()
  assert.deepEqual(
    dark.map(cell => cell.join(',')).sort(),
    ['0,0', '0,1'],
  )
  assert.equal(interact.isOn(south.id), true)
  assert.equal(interact.isOn(north.id), true)
})


test('procedural watchers and stage survivors keep readable proportions and detail budgets', () => {
  const watchers = [
    { kind: 'faceling', height: [1.6, 1.85], triangles: [1800, 8000] },
    { kind: 'smiler', height: [0.3, 0.6], triangles: [400, 2000] },
    { kind: 'hound', height: [1.0, 1.4], triangles: [2500, 9000] },
  ] as const
  for (const spec of watchers) {
    const group = buildPresenceMesh({ kind: spec.kind, x: 0, z: 0, yaw: 0, key: spec.kind })
    group.updateMatrixWorld(true)
    const box = new Box3().setFromObject(group)
    let triangles = 0
    group.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const geometry = obj.geometry
      triangles += Math.floor(
        (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3,
      )
      assert.equal(obj.userData.ownedMaterial, true, `${spec.kind} materials are chunk-owned`)
    })
    assert.ok(group.children.length >= 3, `${spec.kind} keeps its material batches`)
    if (spec.kind === 'smiler') {
      assert.ok(box.min.y > 1.3 && box.min.y < 1.65, `smiler floats at face height ${box.min.y.toFixed(3)}`)
    } else {
      assert.ok(Math.abs(box.min.y) < 0.08, `${spec.kind} floor contact ${box.min.y.toFixed(3)}`)
    }
    const height = box.max.y - box.min.y
    assert.ok(
      height >= spec.height[0] && height <= spec.height[1],
      `${spec.kind} height ${height.toFixed(2)} outside ${spec.height.join('..')}`,
    )
    assert.ok(
      triangles >= spec.triangles[0] && triangles <= spec.triangles[1],
      `${spec.kind} triangles ${triangles} outside budget`,
    )
  }
})

test('hound gait swings diagonal legs and settles back to rest', () => {
  const hound = buildPresenceMesh({ kind: 'hound', x: 0, z: 0, yaw: 0, key: 'hound-gait' })
  const rig = hound.userData.houndRig as {
    body: Group
    frontL: Group
    frontR: Group
    rearL: Group
    rearR: Group
  }
  assert.ok(rig)
  poseHoundGait(hound, Math.PI / 2, 1)
  assert.ok(rig.frontL.rotation.x > 0.2)
  assert.ok(rig.rearR.rotation.x > 0.2)
  assert.ok(rig.frontR.rotation.x < -0.2)
  assert.ok(rig.rearL.rotation.x < -0.2)
  assert.ok(rig.body.position.y > 0.01)
  poseHoundGait(hound, Math.PI / 2, 0)
  assert.equal(rig.frontL.rotation.x, 0)
  assert.equal(rig.body.position.y, 0)
})

test('presence GLB clones get dark tint, shared geometry and fade-owned materials', () => {
  const template = new Group()
  const source = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0.4 })
  template.add(new Mesh(new BoxGeometry(0.4, 1.7, 0.3), source))
  const firstMaterial = (root: Group) => {
    let found: MeshStandardMaterial | undefined
    root.traverse(obj => {
      if (!found && obj instanceof Mesh) found = obj.material as MeshStandardMaterial
    })
    return found!
  }
  const faceling = buildPresenceMesh({ kind: 'faceling', x: 1, z: 2, yaw: 0.3, key: 'faceling:1:2' }, template)
  const smiler = buildPresenceMesh({ kind: 'smiler', x: 1, z: 2, yaw: 0.3, key: 'smiler:1:2' }, template)
  const material = firstMaterial(faceling)
  assert.notEqual(material, source)
  assert.equal(material.transparent, true)
  assert.ok(material.color.r < 0.7, `expected dark tint, got ${material.color.r}`)
  assert.ok(material.roughness >= 0.78)
  assert.equal(source.color.r, 1, 'template material stays untouched')
  assert.notEqual(firstMaterial(smiler), material, 'each watcher owns its fade material')
  const mesh = faceling.getObjectByProperty('isMesh', true) as Mesh
  assert.equal(mesh.userData.sharedGeometry, true)
  assert.equal(mesh.userData.ownedMaterial, true)
  const hound = buildPresenceMesh({ kind: 'hound', x: 0, z: 0, yaw: 0, key: 'hound' }, template)
  let owned = true
  hound.traverse(obj => {
    if (obj instanceof Mesh && obj.userData.ownedMaterial !== true) owned = false
  })
  assert.equal(owned, true, 'hound stays procedural even when a human template is passed')
})

test('Being GLB fits its height, floor contact and navigation radius', async () => {
  const file = readFileSync('public/artwork/level0/models/bacteria_lifeform.glb')
  const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  const gltf = await new Promise<{ scene: Group }>((resolve, reject) => {
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(data as ArrayBuffer, '', resolve, reject)
  })
  const model = prepareModel(gltf.scene)
  const holder = new Group()
  holder.add(model)
  fitCreature(model)
  holder.updateMatrixWorld(true)
  const box = new Box3().setFromObject(holder)
  const size = box.getSize(new Vector3())
  assert.ok(Math.abs(box.min.y) < 0.08, `Being floor contact ${box.min.y.toFixed(3)}`)
  assert.ok(Math.abs(size.y - 2.46) < 0.12, `Being height ${size.y.toFixed(3)}`)
  const maxXZ = Math.max(
    Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z),
  )
  assert.ok(maxXZ < BEING_RADIUS, `Being horizontal extent ${maxXZ.toFixed(3)} exceeds radius ${BEING_RADIUS}`)
  let triangles = 0
  const materials = new Set<unknown>()
  model.traverse(obj => {
    if (!(obj instanceof Mesh)) return
    const geometry = obj.geometry
    triangles += Math.floor(
      (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3,
    )
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      materials.add(material)
    }
  })
  assert.ok(triangles > 1000 && triangles < 20_000, `unexpected Being triangles ${triangles}`)
  assert.ok(materials.size >= 1)
})

test('furniture GLB bounds match their physical footprints', async () => {
  for (const type of furnitureTypes) {
    const file = readFileSync(`public/artwork/level0/furniture/${type}.glb`)
    const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
    const gltf = await new Promise<{ scene: Group }>((resolve, reject) => {
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(data as ArrayBuffer, '', resolve, reject)
    })
    const box = new Box3().setFromObject(gltf.scene)
    const size = box.getSize(new Vector3())
    const [halfX, halfZ] = FURNITURE_HALF[type]
    assert.ok(
      Math.abs(size.x - halfX * 2) < 0.12,
      `${type} width ${size.x.toFixed(2)} vs collider ${(halfX * 2).toFixed(2)}`,
    )
    assert.ok(
      Math.abs(size.z - halfZ * 2) < 0.12,
      `${type} depth ${size.z.toFixed(2)} vs collider ${(halfZ * 2).toFixed(2)}`,
    )
    assert.ok(size.y > 0.4 && size.y < 1.8, `${type} height ${size.y.toFixed(2)}`)
  }
})

test('the start room CRT uses the convex tube without modifying streamed screen attributes', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const assets = await loadLevel0Furniture({
    loadAsync: path => loader.parseAsync(Uint8Array.from(readFileSync(`public${path}`)).buffer, ''),
  })
  const scene = new Scene()
  const source = assets.crt.full
  const interact = buildLevel0Interactables(scene, { crtModel: source })
  const crt = scene.getObjectByName('start-room-crt')
  assert.ok(crt instanceof Mesh && Array.isArray(crt.material))
  assert.equal(source.groups.length, 0)
  assert.equal(source.getAttribute('uv'), undefined)
  const geometry = crt.geometry
  assert.ok(geometry.groups.some((group: { materialIndex: number }) => group.materialIndex === 1))
  assert.equal(geometry.getAttribute('uv').count, source.getAttribute('position').count)
  const screen = crt.material[1]
  assert.equal(screen.emissiveIntensity, 0)
  interact.use('crt')
  interact.update(1)
  assert.ok(screen.emissiveIntensity > 0)
  interact.reset()
  assert.equal(screen.emissiveIntensity, 0)
})

test('baked furniture geometry and its LOD keep the GLB bounds', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const assets = await loadLevel0Furniture({
    loadAsync: path => loader.parseAsync(Uint8Array.from(readFileSync(`public${path}`)).buffer, ''),
  })
  for (const type of furnitureTypes) {
    const fullBox = new Box3().setFromBufferAttribute(
      assets[type].full.getAttribute('position') as BufferAttribute,
    )
    const fullSize = fullBox.getSize(new Vector3())
    const [halfX, halfZ] = FURNITURE_HALF[type]
    assert.ok(
      Math.abs(fullSize.x - halfX * 2) < 0.12,
      `${type} baked width ${fullSize.x.toFixed(2)} vs collider ${(halfX * 2).toFixed(2)}`,
    )
    assert.ok(
      Math.abs(fullSize.z - halfZ * 2) < 0.12,
      `${type} baked depth ${fullSize.z.toFixed(2)} vs collider ${(halfZ * 2).toFixed(2)}`,
    )
    assert.ok(
      fullBox.min.y > -0.08 && fullBox.max.y > 0.4 && fullBox.max.y < 1.8,
      `${type} baked vertical bounds ${fullBox.min.y.toFixed(2)}..${fullBox.max.y.toFixed(2)}`,
    )
    const lodBox = new Box3().setFromBufferAttribute(
      assets[type].lod.getAttribute('position') as BufferAttribute,
    )
    const lodSize = lodBox.getSize(new Vector3())
    assert.ok(
      Math.abs(lodSize.y - fullSize.y) < 0.06,
      `${type} LOD height ${lodSize.y.toFixed(2)} vs full ${fullSize.y.toFixed(2)}`,
    )
    assert.ok(
      lodBox.min.y > fullBox.min.y - 0.08 && lodBox.max.y < fullBox.max.y + 0.08,
      `${type} LOD vertical bounds drifted outside the model`,
    )
    assert.ok(assets[type].lodTriangles < assets[type].fullTriangles)
  }
})

test('generated plain rooms repeat the armchair, radio, CRT and almond water deterministically', () => {
  const previous = activeWorld()
  try {
    configureWorld('level0', 42, previous.version)
    const counts = { armchair: 0, radio: 0, crt: 0, almond: 0 }
    for (let ix = -8; ix <= 8; ix++) {
      for (let iz = -8; iz <= 8; iz++) {
        const extras = generatedExtrasInCell(ix, iz)
        if (generatedStructuralGlitches(ix, iz).length) {
          assert.equal(extras.length, 0, `generated extra shares a glitch cell ${ix},${iz}`)
        }
        if (!extras.length) continue
        assert.ok(!coreCell(ix, iz), `generated extra placed in core cell ${ix},${iz}`)
        const corners = new Set<string>()
        for (const extra of extras) {
          counts[extra.kind]++
          assert.ok(Math.abs(extra.x - ix * CELL) <= CELL / 2 - WALL)
          assert.ok(Math.abs(extra.z - iz * CELL) <= CELL / 2 - WALL)
          const corner = `${extra.sx},${extra.sz}`
          assert.ok(!corners.has(corner), `two generated extras share a corner in ${ix},${iz}`)
          corners.add(corner)
        }
        assert.deepEqual(generatedExtrasInCell(ix, iz), extras)
      }
    }
    assert.ok(counts.armchair > 5, `too few armchairs: ${counts.armchair}`)
    assert.ok(counts.radio > 3, `too few radios: ${counts.radio}`)
    assert.ok(counts.crt > 3, `too few CRTs: ${counts.crt}`)
    assert.ok(counts.almond > 3, `too few almond bottles: ${counts.almond}`)
  } finally {
    configureWorld(previous.levelId, previous.seed, previous.version)
  }
})

test('every wall switch sits inside the room whose circuit it toggles', () => {
  for (const item of level0Switches) {
    const point = wallPlatePoint(item.x, item.y, item.z, item.axis)
    const cx = item.cell[0] * CELL
    const cz = item.cell[1] * CELL
    assert.ok(Math.abs(point.x - cx) <= CELL / 2 - WALL, `${item.id} x is outside its cell`)
    assert.ok(Math.abs(point.z - cz) <= CELL / 2 - WALL, `${item.id} z is outside its cell`)
  }
})

test('faulty switch refuses to change the light circuit', () => {
  const interact = buildLevel0Interactables(new Scene())
  const faulty = level0Switches.find(item => item.faulty)
  assert.ok(faulty)
  const result = interact.use(faulty.id)
  assert.equal(result.kind, 'device')
  assert.equal(result.on, false)
  assert.equal(result.cue, 'fault')
  assert.equal(result.message, 'deviceFault')
  assert.equal(interact.isOn(faulty.cell[0] === 0 && faulty.cell[1] === 0 ? 'switch-start-south' : ''), true)
})

test('interactive props report specific prompts for feedback', () => {
  const interact = buildLevel0Interactables(new Scene())
  assert.equal(interact.hint('radio'), 'useRadio')
  assert.equal(interact.hint('crt'), 'useCrt')
  assert.ok(interact.position('radio'))
  const radioEye = new Vector3(-0.6, 1.65, -0.9)
  const radioLook = new Vector3(-1.3, -1.03, -1.05).normalize()
  assert.equal(interact.target(radioEye, radioLook, () => false), undefined)
  assert.equal(interact.target(radioEye, radioLook, () => true), 'radio')
  const result = interact.use('radio')
  assert.equal(result.kind, 'radio')
  assert.equal(result.message, 'radioOn')
  interact.reset()
})


test('inactive CRT screen emission is gated per instance and survives chunk reload', () => {
  const assets = {} as FurnitureAssets
  for (const type of furnitureTypes) {
    assets[type] = {
      full: new BoxGeometry(1, 1, 1),
      lod: new BoxGeometry(1, 1, 1),
      fullTriangles: 12,
      lodTriangles: 4,
    }
  }
  const scene = new Scene()
  const layer = createFurnitureLayer(scene, assets)
  layer.setView(0, 0)
  const crt = { type: 'crt' as const, x: 2, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0 }
  layer.setChunk('a', [crt])
  const mesh = scene.children.find(
    (obj): obj is InstancedMesh => obj instanceof InstancedMesh && obj.count > 0,
  )
  assert.ok(mesh)
  const attribute = mesh.geometry.getAttribute('aPowered')
  assert.ok(attribute, 'furniture geometry carries aPowered')
  assert.equal(attribute.getX(0), 1)
  assert.equal(layer.setCrtPower(2, 0, false), true)
  assert.equal(layer.crtPower(2, 0), false)
  assert.equal(attribute.getX(0), 0)
  layer.removeChunk('a')
  layer.setChunk('a', [crt])
  const rebuilt = scene.children.find(
    (obj): obj is InstancedMesh => obj instanceof InstancedMesh && obj.count > 0,
  )
  assert.ok(rebuilt)
  assert.equal(
    rebuilt.geometry.getAttribute('aPowered').getX(0),
    0,
    'power override must survive chunk unload and return',
  )
  layer.resetCrtPower()
  assert.equal(layer.crtPower(2, 0), true)
  assert.equal(rebuilt.geometry.getAttribute('aPowered').getX(0), 1)

  const material = mesh.material as MeshStandardMaterial & {
    onBeforeCompile: (shader: Record<string, unknown>) => void
  }
  const shader: Record<string, unknown> = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <emissivemap_fragment>',
  }
  material.onBeforeCompile(shader)
  assert.match(String(shader.fragmentShader), /vGlow \* vPowered \* uFurnitureGlow/)
  assert.match(String(shader.fragmentShader), /furnNoise/)
  assert.match(String(shader.vertexShader), /vSurface = aSurface/)
})

test('far CRT power callback follows activation, toggles and cleanup', () => {
  const events: Array<[number, boolean]> = []
  const interact = buildLevel0Interactables(new Scene(), {
    setCrtPower: (x, _y, _z, on) => events.push([x, on]),
  })
  const id = crtInteractId(9)
  interact.activateFarCrt({ id, x: 30, y: 0, z: 30, yaw: 0 })
  assert.deepEqual(events.at(-1), [30, true])
  interact.use(id)
  assert.deepEqual(events.at(-1), [30, false])
  interact.use(id)
  assert.deepEqual(events.at(-1), [30, true])
  interact.deactivateFarCrt(id)
  assert.deepEqual(events.at(-1), [30, false])
})

test('dark room ignores lamps hidden behind closed walls', () => {
  const dark = { x: 10 * CELL, z: 10 * CELL }
  const neighborLamp = {
    x: 11 * CELL + 1.05,
    y: 2.8,
    z: 10 * CELL - 0.85,
    state: 'lit' as const,
  }
  assert.equal(litByLocalLamps([neighborLamp], dark.x, dark.z, () => false), false)
  assert.equal(litByLocalLamps([neighborLamp], dark.x, dark.z, () => true), true)
  assert.equal(
    litByLocalLamps(
      [{ ...neighborLamp, x: dark.x + 1.05, z: dark.z - 0.85 }],
      dark.x,
      dark.z,
      () => false,
    ),
    true,
    'a working lamp in the current cell still lights the room',
  )
  assert.equal(
    litByLocalLamps([{ ...neighborLamp, state: 'dead' }], dark.x, dark.z, () => true),
    false,
  )
})

test('post-processing keeps MSAA only when the WebGL context asked for it', async () => {
  const { postSamples } = await import('../src/engine/render/post')
  const fake = (antialias: boolean, maxSamples: number) => ({
    getContext: () => ({ getContextAttributes: () => ({ antialias }) }),
    capabilities: { maxSamples },
  }) as unknown as Parameters<typeof postSamples>[0]
  assert.equal(postSamples(fake(true, 4)), 2)
  assert.equal(postSamples(fake(true, 1)), 1)
  assert.equal(postSamples(fake(false, 4)), 0)
})

test('model call sites share one GLTF loader and decoder', async () => {
  const { gltfLoader } = await import('../src/engine/render/gltf')
  assert.equal(gltfLoader(), gltfLoader())
})

test('environment quality step-down unbinds the PMREM map instead of only zeroing intensity', async () => {
  const { readFileSync } = await import('node:fs')
  const materials = readFileSync('src/engine/render/materials.ts', 'utf8')
  assert.match(materials, /setEnabled\(on: boolean\) \{\s+scene\.environment = on \? target\.texture : null/)
  const main = readFileSync('src/level0/main.ts', 'utf8')
  assert.match(main, /environment\?\.setEnabled\(profiles\[next\]\.environment\)/)
})

test('normal maps toggle off and back on for materials already built', async () => {
  const { setNormalMapsEnabled } = await import('../src/engine/render/materials')
  const normal = new Texture()
  const material = new MeshStandardMaterial({ map: new Texture(), normalMap: normal })
  tuneMaterial(material, 8)
  setNormalMapsEnabled(false)
  assert.equal(material.normalMap, null)
  setNormalMapsEnabled(true)
  assert.equal(material.normalMap, normal)
})
