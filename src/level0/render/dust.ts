import * as T from 'three'

/** Slow dust motes around the camera. Cheap enough for every quality profile. */
export function createDustMotes(count = 220) {
  const positions = new Float32Array(count * 3)
  const baseX = new Float32Array(count)
  const baseY = new Float32Array(count)
  const baseZ = new Float32Array(count)
  const phases = new Float32Array(count)
  let seed = 0x5eed1e55
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const span = 12
  for (let i = 0; i < count; i++) {
    baseX[i] = rand() * span
    baseY[i] = 0.15 + rand() * 2.55
    baseZ[i] = rand() * span
    phases[i] = rand() * Math.PI * 2
    positions[i * 3 + 1] = baseY[i]
  }
  const geometry = new T.BufferGeometry()
  const attribute = new T.BufferAttribute(positions, 3)
  geometry.setAttribute('position', attribute)
  const material = new T.PointsMaterial({
    color: 0xffe3a8,
    size: 0.018,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const points = new T.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 2

  function wrap(value: number, center: number) {
    return ((value - center) % span + span) % span - span / 2 + center
  }

  function update(px: number, pz: number, time: number) {
    for (let i = 0; i < count; i++) {
      const phase = phases[i]
      const x = baseX[i] + Math.sin(time * 0.13 + phase) * 0.35
      const z = baseZ[i] + Math.cos(time * 0.11 + phase * 1.7) * 0.35
      positions[i * 3] = wrap(x, px)
      positions[i * 3 + 1] = baseY[i] + Math.sin(time * 0.09 + phase * 2.3) * 0.18
      positions[i * 3 + 2] = wrap(z, pz)
    }
    attribute.needsUpdate = true
  }

  return { points, update, dispose: () => { geometry.dispose(); material.dispose() } }
}

/** Short-lived floor dust puffs for landings and other physical impacts. */
export function createDustPuffs(count = 32) {
  const positions = new Float32Array(count * 3)
  const velocities = new Float32Array(count * 3)
  const life = new Float32Array(count)
  for (let i = 0; i < count; i++) positions[i * 3 + 1] = -999
  const geometry = new T.BufferGeometry()
  const attribute = new T.BufferAttribute(positions, 3)
  attribute.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', attribute)
  const material = new T.PointsMaterial({
    color: 0xc8bb96,
    size: 0.045,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  })
  const points = new T.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 1
  let cursor = 0

  function burst(x: number, y: number, z: number, amount = 8) {
    const spawn = Math.min(count, Math.max(1, Math.round(amount)))
    for (let n = 0; n < spawn; n++) {
      const i = cursor++ % count
      const angle = Math.random() * Math.PI * 2
      const radius = 0.1 + Math.random() * 0.16
      positions[i * 3] = x + Math.cos(angle) * radius
      positions[i * 3 + 1] = y + 0.03 + Math.random() * 0.08
      positions[i * 3 + 2] = z + Math.sin(angle) * radius
      velocities[i * 3] = Math.cos(angle) * (0.18 + Math.random() * 0.34)
      velocities[i * 3 + 1] = 0.1 + Math.random() * 0.3
      velocities[i * 3 + 2] = Math.sin(angle) * (0.18 + Math.random() * 0.34)
      life[i] = 0.45 + Math.random() * 0.35
    }
    attribute.needsUpdate = true
  }

  function update(dt: number) {
    let dirty = false
    for (let i = 0; i < count; i++) {
      if (life[i] <= 0) continue
      life[i] -= dt
      if (life[i] <= 0) {
        positions[i * 3 + 1] = -999
        dirty = true
        continue
      }
      velocities[i * 3 + 1] -= 0.45 * dt
      positions[i * 3] += velocities[i * 3] * dt
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt
      dirty = true
    }
    if (dirty) attribute.needsUpdate = true
  }

  return { points, burst, update, dispose: () => { geometry.dispose(); material.dispose() } }
}
