import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Vec3 = readonly [number, number, number]

export type PartPlacement = {
  position?: Vec3
  rotation?: Vec3
  quaternion?: T.Quaternion
  scale?: Vec3 | number
}

export type ModelBuildOptions = {
  castShadow?: boolean
  receiveShadow?: boolean
  ownedMaterial?: boolean
}

const UP = new T.Vector3(0, 1, 0)

/**
 * Accumulate simple geometry parts per material and merge them into a few
 * draw calls. All parts are converted to non-indexed geometry so rounded boxes
 * and standard primitives can share one material batch.
 */
export function createModelBuilder() {
  const groups = new Map<T.Material, T.BufferGeometry[]>()
  const position = new T.Vector3()
  const scale = new T.Vector3()
  const euler = new T.Euler()

  function add(material: T.Material, geometry: T.BufferGeometry, placement: PartPlacement = {}) {
    const source = geometry.index ? geometry.toNonIndexed() : geometry
    if (source !== geometry) geometry.dispose()
    const [px, py, pz] = placement.position ?? [0, 0, 0]
    position.set(px, py, pz)
    if (typeof placement.scale === 'number') scale.setScalar(placement.scale)
    else {
      const [sx, sy, sz] = placement.scale ?? [1, 1, 1]
      scale.set(sx, sy, sz)
    }
    const quaternion = placement.quaternion ?? new T.Quaternion().setFromEuler(
      euler.set(
        placement.rotation?.[0] ?? 0,
        placement.rotation?.[1] ?? 0,
        placement.rotation?.[2] ?? 0,
      ),
    )
    const matrix = new T.Matrix4().compose(position, quaternion, scale)
    source.applyMatrix4(matrix)
    let batch = groups.get(material)
    if (!batch) {
      batch = []
      groups.set(material, batch)
    }
    batch.push(source)
    return source
  }

  function box(material: T.Material, size: Vec3, at: Vec3 = [0, 0, 0], rotation?: Vec3) {
    return add(material, new T.BoxGeometry(size[0], size[1], size[2]), { position: at, rotation })
  }

  function sphere(
    material: T.Material,
    size: Vec3,
    at: Vec3,
    rotation?: Vec3,
    segments = 12,
    rings = 8,
  ) {
    return add(material, new T.SphereGeometry(0.5, segments, rings), {
      position: at,
      rotation,
      scale: size,
    })
  }

  function cylinder(
    material: T.Material,
    radiusTop: number,
    radiusBottom: number,
    height: number,
    at: Vec3,
    rotation?: Vec3,
    radial = 10,
  ) {
    return add(material, new T.CylinderGeometry(radiusTop, radiusBottom, height, radial), {
      position: at,
      rotation,
    })
  }

  function cone(
    material: T.Material,
    radius: number,
    height: number,
    at: Vec3,
    rotation?: Vec3,
    radial = 8,
  ) {
    return add(material, new T.ConeGeometry(radius, height, radial), { position: at, rotation })
  }

  function torus(
    material: T.Material,
    radius: number,
    tube: number,
    at: Vec3,
    rotation?: Vec3,
    radial = 8,
    tubular = 16,
    arc = Math.PI * 2,
  ) {
    return add(material, new T.TorusGeometry(radius, tube, radial, tubular, arc), {
      position: at,
      rotation,
    })
  }

  function directionQuaternion(a: Vec3, b: Vec3) {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const dz = b[2] - a[2]
    const length = Math.hypot(dx, dy, dz)
    if (length < 1e-6) return new T.Quaternion()
    return new T.Quaternion().setFromUnitVectors(UP, new T.Vector3(dx / length, dy / length, dz / length))
  }

  /** Rounded capsule between two points, total length matching the endpoints. */
  function segment(
    material: T.Material,
    a: Vec3,
    b: Vec3,
    radius: number,
    radial = 8,
    capSegments = 3,
  ) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const middle: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    const geometry = new T.CapsuleGeometry(
      radius,
      Math.max(0.001, length - radius * 2),
      capSegments,
      radial,
    )
    return add(material, geometry, { position: middle, quaternion: directionQuaternion(a, b) })
  }

  /** Tapered limb between two points without rounded caps. */
  function tapered(
    material: T.Material,
    a: Vec3,
    b: Vec3,
    radiusA: number,
    radiusB: number,
    radial = 8,
  ) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const middle: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    const geometry = new T.CylinderGeometry(radiusB, radiusA, Math.max(0.001, length), radial)
    return add(material, geometry, { position: middle, quaternion: directionQuaternion(a, b) })
  }

  function build(options: ModelBuildOptions = {}) {
    const group = new T.Group()
    for (const [material, geometries] of groups) {
      const merged = mergeGeometries(geometries, false)
      geometries.forEach(geometry => geometry.dispose())
      if (!merged) throw new Error('Cannot merge model parts')
      const mesh = new T.Mesh(merged, material)
      mesh.castShadow = options.castShadow ?? false
      mesh.receiveShadow = options.receiveShadow ?? false
      if (options.ownedMaterial) mesh.userData.ownedMaterial = true
      group.add(mesh)
    }
    groups.clear()
    return group
  }

  return { add, box, sphere, cylinder, cone, torus, segment, tapered, build }
}

export type ModelBuilder = ReturnType<typeof createModelBuilder>
