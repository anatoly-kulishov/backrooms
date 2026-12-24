import * as T from 'three'

export const MAX_DARK_CELLS = 4
export const ROOM_DARKNESS = 0.1
/** Rooms farther than this stay dark until the player approaches. */
const VIEW_REVEAL_START = 6.5
const VIEW_REVEAL_END = 12.5

const darkCellsUniform = {
  value: Array.from({ length: MAX_DARK_CELLS }, () => new T.Vector2(-9999, -9999)),
}
const viewerUniform = { value: new T.Vector2() }
const patched = new WeakSet<T.Material>()

/** Switch circuits and distance both suppress room surfaces in the same pass. */
export function applyRoomDarkness<T extends T.Material>(material: T): T {
  if (patched.has(material)) return material
  patched.add(material)
  const previousCompile = material.onBeforeCompile?.bind(material)
  const previousKey = material.customProgramCacheKey?.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile?.(shader, renderer)
    shader.uniforms.uDarkCells = darkCellsUniform
    shader.uniforms.uRoomViewer = viewerUniform
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoomWorldPos;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n  vec4 roomLocal = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n  roomLocal = instanceMatrix * roomLocal;\n#endif\n  vRoomWorldPos = (modelMatrix * roomLocal).xyz;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vRoomWorldPos;\nuniform vec2 uDarkCells[${MAX_DARK_CELLS}];\nuniform vec2 uRoomViewer;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>\n  {\n    vec2 roomCell = floor((vRoomWorldPos.xz + vec2(2.705)) / 5.4);\n    float roomDark = 0.0;\n    for (int i = 0; i < ${MAX_DARK_CELLS}; i++) {\n      if (all(equal(roomCell, uDarkCells[i]))) roomDark = 1.0;\n    }\n    vec2 roomDelta = vRoomWorldPos.xz - uRoomViewer;\n    roomDark = max(roomDark, smoothstep(${(VIEW_REVEAL_START ** 2).toFixed(2)}, ${(VIEW_REVEAL_END ** 2).toFixed(2)}, dot(roomDelta, roomDelta)));\n    gl_FragColor.rgb *= mix(1.0, ${ROOM_DARKNESS.toFixed(2)}, roomDark);\n  }`,
      )
  }
  material.customProgramCacheKey = () => {
    const base = previousKey ? previousKey() : ''
    return `room-dark-${ROOM_DARKNESS}:${base}`
  }
  material.needsUpdate = true
  return material
}

export function setRoomDarkCells(keys: Iterable<string>) {
  let index = 0
  for (const key of keys) {
    if (index >= MAX_DARK_CELLS) break
    const [ix, iz] = key.split(',').map(Number)
    darkCellsUniform.value[index++].set(ix, iz)
  }
  for (; index < MAX_DARK_CELLS; index++) darkCellsUniform.value[index].set(-9999, -9999)
}

export function setRoomDarkViewer(x: number, z: number) {
  viewerUniform.value.set(x, z)
}
