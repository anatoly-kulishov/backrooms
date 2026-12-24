import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createModelBuilder } from './model-builder'
import { applyRoomDarkness } from './room-dark'
import { buildDinnerHeadGroup } from './dinner-figures'

function mat(color: string, roughness: number, metalness = 0, extra: Partial<T.MeshStandardMaterialParameters> = {}) {
  return applyRoomDarkness(new T.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    dithering: true,
    ...extra,
  }))
}

function plateGeometry(radius = 0.17) {
  const scale = radius / 0.17
  const profile = [
    [0, 0.004], [0.06, 0.004], [0.1, 0.009], [0.15, 0.022], [0.17, 0.03],
    [0.176, 0.034], [0.168, 0.037], [0.13, 0.02], [0.085, 0.012], [0, 0.009],
  ].map(([r, y]) => new T.Vector2(r * scale, y))
  return new T.LatheGeometry(profile, 24)
}

/** Cream enamel refrigerator with the upper door ajar around a severed head. */
export function buildDinnerFridge(): T.Group {
  const b = createModelBuilder()
  const shell = mat('#c8c4ad', 0.48, 0.18)
  const shellShade = mat('#a9a590', 0.56, 0.14)
  const liner = mat('#dcdacb', 0.6, 0.04, { emissive: '#aebdb2', emissiveIntensity: 0.1 })
  const linerDark = mat('#b9b7a6', 0.68, 0.04)
  const steel = mat('#90938d', 0.32, 0.82)
  const rubber = mat('#252521', 0.9, 0.02)
  const dark = mat('#1c1b17', 0.86, 0.05)
  const light = mat('#e9fff6', 0.35, 0.0, { emissive: '#c9f3e4', emissiveIntensity: 1.15 })
  const glass = mat('#cfe0dc', 0.06, 0.02, { transparent: true, opacity: 0.3, depthWrite: false, side: T.DoubleSide })
  const water = mat('#93aaa0', 0.06, 0.0, { transparent: true, opacity: 0.32, depthWrite: false })
  const milk = mat('#ded8c4', 0.72, 0.02)
  const milkBand = mat('#5d7591', 0.66, 0.02)
  const jar = mat('#6e6950', 0.55, 0.04)
  const lid = mat('#7e7f75', 0.4, 0.7)
  const ceramic = mat('#d6cfba', 0.42, 0.02)
  const blood = mat('#3b1411', 0.34, 0.04)
  const grime = mat('#6b6350', 0.82, 0.03)

  // Feet, shell panels, back wall and the open upper cavity.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.add(dark, new T.CylinderGeometry(0.032, 0.028, 0.085, 12), { position: [sx * 0.24, 0.043, sz * 0.22] })
    }
  }
  b.add(shell, new RoundedBoxGeometry(0.055, 1.5, 0.6, 3, 0.02), { position: [-0.2925, 0.83, 0] })
  b.add(shell, new RoundedBoxGeometry(0.055, 1.5, 0.6, 3, 0.02), { position: [0.2925, 0.83, 0] })
  b.add(shell, new RoundedBoxGeometry(0.64, 0.065, 0.6, 3, 0.022), { position: [0, 1.5775, 0] })
  b.add(shell, new RoundedBoxGeometry(0.64, 0.1, 0.6, 3, 0.022), { position: [0, 0.13, 0] })
  b.add(shell, new RoundedBoxGeometry(0.6, 1.42, 0.055, 3, 0.015), { position: [0, 0.84, -0.2725] })
  // Divider between the closed freezer and the open upper compartment.
  b.add(shell, new RoundedBoxGeometry(0.6, 0.06, 0.58, 2, 0.01), { position: [0, 0.67, 0] })

  // Interior liner, cool lamp and glass shelf.
  b.add(liner, new T.BoxGeometry(0.535, 0.84, 0.018), { position: [0, 1.13, -0.238] })
  for (const side of [-1, 1]) {
    b.add(liner, new T.BoxGeometry(0.018, 0.84, 0.52), { position: [side * 0.255, 1.13, -0.002] })
  }
  b.add(liner, new T.BoxGeometry(0.535, 0.018, 0.53), { position: [0, 1.542, -0.002] })
  b.add(linerDark, new T.BoxGeometry(0.535, 0.016, 0.53), { position: [0, 0.703, -0.002] })
  b.add(light, new RoundedBoxGeometry(0.34, 0.024, 0.034, 2, 0.009), { position: [0, 1.522, 0.12] })
  b.add(glass, new T.BoxGeometry(0.53, 0.012, 0.5), { position: [0, 1.165, -0.01] })
  b.add(steel, new T.BoxGeometry(0.55, 0.022, 0.02), { position: [0, 1.16, 0.245] })
  for (const side of [-1, 1]) {
    b.add(steel, new T.BoxGeometry(0.018, 0.018, 0.48), { position: [side * 0.248, 1.158, -0.01] })
  }

  // Top shelf groceries: milk carton, pickled jar and a foil-wrapped parcel.
  const topY = 1.172
  b.add(milk, new RoundedBoxGeometry(0.1, 0.19, 0.095, 2, 0.012), { position: [-0.15, topY + 0.095, 0.02] })
  b.add(milkBand, new T.BoxGeometry(0.102, 0.038, 0.097), { position: [-0.15, topY + 0.09, 0.02] })
  b.add(milk, new T.ConeGeometry(0.04, 0.045, 4), { position: [-0.15, topY + 0.213, 0.02], rotation: [0, Math.PI / 4, 0] })
  b.add(jar, new T.CylinderGeometry(0.043, 0.043, 0.14, 14), { position: [0.15, topY + 0.07, -0.03] })
  b.add(glass, new T.CylinderGeometry(0.048, 0.048, 0.145, 14), { position: [0.15, topY + 0.072, -0.03] })
  b.add(lid, new T.CylinderGeometry(0.042, 0.042, 0.018, 14), { position: [0.15, topY + 0.151, -0.03] })
  b.add(lid, new T.BoxGeometry(0.14, 0.075, 0.11), { position: [0.03, topY + 0.04, -0.12], rotation: [0, 0.14, 0] })
  b.add(water, new T.CylinderGeometry(0.036, 0.036, 0.075, 12), { position: [0.03, topY + 0.045, -0.12] })

  // Lower cavity: stained plate, blood pool and severed head under the shelf.
  b.add(ceramic, plateGeometry(0.175), { position: [0.01, 0.704, 0.03] })
  b.sphere(blood, [0.26, 0.014, 0.23], [0.01, 0.712, 0.03], undefined, 18, 6)
  b.sphere(grime, [0.05, 0.03, 0.05], [-0.18, 0.72, -0.08], undefined, 8, 5)
  b.add(jar, new T.CylinderGeometry(0.036, 0.036, 0.105, 12), { position: [-0.195, 0.763, -0.09] })
  b.add(lid, new T.CylinderGeometry(0.034, 0.034, 0.015, 12), { position: [-0.195, 0.825, -0.09] })

  // Closed freezer door, handle and badge.
  b.add(shell, new RoundedBoxGeometry(0.58, 0.45, 0.058, 3, 0.025), { position: [0, 0.405, 0.325] })
  b.add(rubber, new T.BoxGeometry(0.54, 0.4, 0.012), { position: [0, 0.405, 0.348] })
  b.add(shellShade, new RoundedBoxGeometry(0.53, 0.39, 0.055, 3, 0.022), { position: [0, 0.405, 0.332] })
  b.add(steel, new RoundedBoxGeometry(0.4, 0.035, 0.048, 2, 0.012), { position: [0, 0.59, 0.372] })
  for (const side of [-1, 1]) {
    b.add(steel, new T.BoxGeometry(0.035, 0.036, 0.055), { position: [side * 0.17, 0.59, 0.35] })
  }
  b.add(steel, new T.BoxGeometry(0.14, 0.034, 0.012), { position: [-0.13, 0.5, 0.363] })
  for (let i = 0; i < 3; i++) {
    b.add(dark, new T.BoxGeometry(0.5, 0.012, 0.012), { position: [0, 0.15 + i * 0.03, 0.307] })
  }

  // Hinges on the right side and the open upper door.
  for (const y of [0.76, 1.48]) {
    b.add(steel, new T.CylinderGeometry(0.016, 0.016, 0.11, 10), { position: [0.318, y, 0.302] })
  }
  const door = new T.Group()
  door.name = 'film-dinner-fridge-door'
  door.position.set(0.315, 0, 0.312)
  door.rotation.y = 1.0
  const d = createModelBuilder()
  d.add(shell, new RoundedBoxGeometry(0.58, 0.84, 0.058, 3, 0.025), { position: [-0.29, 1.13, 0] })
  d.add(liner, new RoundedBoxGeometry(0.52, 0.77, 0.02, 2, 0.01), { position: [-0.29, 1.13, -0.038] })
  // Rubber gasket frame and outer handle.
  for (const y of [0.727, 1.533]) {
    d.add(rubber, new T.BoxGeometry(0.53, 0.014, 0.014), { position: [-0.29, y, -0.045] })
  }
  for (const x of [-0.0, -0.58]) {
    d.add(rubber, new T.BoxGeometry(0.014, 0.82, 0.014), { position: [x + (x === 0 ? -0.005 : 0.005), 1.13, -0.045] })
  }
  d.add(steel, new T.CylinderGeometry(0.018, 0.018, 0.52, 12), { position: [-0.535, 1.13, 0.062] })
  for (const y of [0.88, 1.38]) {
    d.add(steel, new T.BoxGeometry(0.035, 0.036, 0.055), { position: [-0.522, y, 0.045] })
  }
  // Three door bins with bottles and jars.
  for (const [index, y] of [[0, 0.81], [1, 1.07], [2, 1.33]] as const) {
    d.add(linerDark, new RoundedBoxGeometry(0.46, 0.014, 0.1, 2, 0.004), { position: [-0.29, y - 0.055, -0.095] })
    d.add(liner, new RoundedBoxGeometry(0.46, 0.11, 0.016, 2, 0.006), { position: [-0.29, y, -0.14] })
    for (const side of [-1, 1]) {
      d.add(liner, new T.BoxGeometry(0.016, 0.11, 0.1), { position: [-0.29 + side * 0.23, y, -0.095] })
    }
    const itemX = index === 0 ? [-0.44, -0.16] : index === 1 ? [-0.36, -0.08, -0.2] : [-0.42, -0.14]
    for (let i = 0; i < itemX.length; i++) {
      const x = itemX[i]
      const h = 0.13 + ((index + i) % 2) * 0.045
      d.add(i % 2 ? jar : milk, new T.CylinderGeometry(0.03, 0.032, h, 12), { position: [x, y - 0.045 + h / 2, -0.1] })
      if (i % 2 === 0) d.add(lid, new T.CylinderGeometry(0.027, 0.027, 0.016, 12), { position: [x, y - 0.045 + h + 0.006, -0.1] })
    }
  }
  door.add(d.build({ castShadow: true, receiveShadow: true }))
  const group = new T.Group()
  group.name = 'film-dinner-fridge'
  group.add(b.build({ castShadow: true, receiveShadow: true }), door)
  const head = buildDinnerHeadGroup('fridge', true)
  head.name = 'film-dinner-head-fallback'
  head.scale.setScalar(1.02)
  head.position.set(0.01, 0.782, 0.045)
  group.add(head)
  return group
}
