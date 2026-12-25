import * as T from 'three'

export type WatcherFigure = {
  group: T.Group
  materials: T.MeshStandardMaterial[]
  dispose: () => void
}

/** A dark standing figure for rare distant sightings. Visual only. */
export function createWatcherFigure(): WatcherFigure {
  const material = new T.MeshStandardMaterial({
    color: '#0d0c09',
    roughness: 1,
    metalness: 0,
    transparent: true,
    opacity: 1,
  })
  const geometries: T.BufferGeometry[] = []
  const mesh = (geometry: T.BufferGeometry, x: number, y: number, z: number) => {
    geometries.push(geometry)
    const part = new T.Mesh(geometry, material)
    part.position.set(x, y, z)
    return part
  }
  const group = new T.Group()
  const body = mesh(new T.CapsuleGeometry(0.16, 1.2, 4, 10), 0, 0.82, 0)
  body.scale.set(1, 1.05, 0.72)
  const head = mesh(new T.SphereGeometry(0.13, 10, 8), 0, 1.82, 0)
  head.scale.set(0.9, 1.2, 0.9)
  const armL = mesh(new T.CapsuleGeometry(0.045, 0.95, 4, 8), -0.24, 0.95, 0.02)
  armL.rotation.z = 0.1
  const armR = mesh(new T.CapsuleGeometry(0.045, 0.95, 4, 8), 0.24, 0.95, 0.02)
  armR.rotation.z = -0.1
  group.add(body, head, armL, armR)
  group.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    object.castShadow = false
    object.receiveShadow = false
  })
  return {
    group,
    materials: [material],
    dispose() {
      for (const geometry of geometries) geometry.dispose()
      material.dispose()
    },
  }
}
