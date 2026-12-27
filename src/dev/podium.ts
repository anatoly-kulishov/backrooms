import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { gltfLoader } from '../engine/render/gltf'
import { applyEnvironment, prepareModel } from '../engine/render/materials'
import type { PodiumModel } from './podium-models'
import { createSlider, createToggle, type SliderControl } from './podium-ui'
import './podium.css'

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Podium markup is missing #${id}`)
  return node as T
}

const stage = byId<HTMLElement>('stage')
const stats = byId<HTMLElement>('stats')
const status = byId<HTMLElement>('status')
const list = byId<HTMLElement>('model-list')
const search = byId<HTMLInputElement>('search')
const mobileInput = byId<HTMLInputElement>('mobile')
const backgroundSelect = byId<HTMLSelectElement>('background')
const materialSelect = byId<HTMLSelectElement>('material-select')
const copyButton = byId<HTMLButtonElement>('copy-json')

const numberFormat = new Intl.NumberFormat('ru-RU')
const BACKGROUNDS: Record<string, number> = { dark: 0x0b0b0e, mid: 0x3c3c44, light: 0xc8c8cc }
const VIEW_KEY = 'backrooms.podium.view'
const MOBILE_KEY = 'backrooms.podium.mobile'
const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'specularMap',
] as const

type MaterialParams = {
  roughness: number
  metalness: number
  normalScale: number
  emissiveIntensity: number
  envMapIntensity: number
}

type LoadedModel = {
  root: T.Object3D
  materials: T.MeshStandardMaterial[]
  originals: Map<T.MeshStandardMaterial, MaterialParams>
  helper: T.BoxHelper
  size: T.Vector3
}

type SavedView = { id: string; position: number[]; target: number[] }

const renderer = new T.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
stage.append(renderer.domElement)

const scene = new T.Scene()
scene.background = new T.Color(BACKGROUNDS.dark)
const environment = applyEnvironment(renderer, scene, 0.9)

const keyLight = new T.DirectionalLight(0xffffff, 3)
keyLight.position.set(3, 5, 4)
keyLight.castShadow = true
keyLight.shadow.mapSize.set(2048, 2048)
keyLight.shadow.camera.near = 0.5
keyLight.shadow.camera.far = 25
keyLight.shadow.camera.left = -5
keyLight.shadow.camera.right = 5
keyLight.shadow.camera.top = 5
keyLight.shadow.camera.bottom = -5
keyLight.shadow.bias = -0.0005
scene.add(keyLight)

const fillLight = new T.DirectionalLight(0xbcd2ff, 0.7)
fillLight.position.set(-4, 2.5, -1.5)
scene.add(fillLight)

const rimLight = new T.DirectionalLight(0xffffff, 1.2)
rimLight.position.set(0, 3, -5)
scene.add(rimLight)

const pedestal = new T.Mesh(
  new T.CylinderGeometry(1.1, 1.25, 0.3, 48),
  new T.MeshStandardMaterial({ color: 0x1b1b20, roughness: 0.55, metalness: 0.25 }),
)
pedestal.position.y = -0.15
pedestal.receiveShadow = true
scene.add(pedestal)

const floor = new T.Mesh(
  new T.PlaneGeometry(40, 40),
  new T.MeshStandardMaterial({ color: 0x121216, roughness: 1 }),
)
floor.rotation.x = -Math.PI / 2
floor.position.y = -0.3
floor.receiveShadow = true
scene.add(floor)

const grid = new T.GridHelper(16, 16, 0x44444f, 0x26262f)
grid.position.y = -0.298
scene.add(grid)

const spin = new T.Group()
const pivot = new T.Group()
spin.add(pivot)
scene.add(spin)

const camera = new T.PerspectiveCamera(35, 1, 0.005, 200)
camera.position.set(2.6, 1.9, 3.4)
const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.maxPolarAngle = Math.PI * 0.495
controls.target.set(0, 0.5, 0)
controls.update()

const loader = gltfLoader()
let models: PodiumModel[] = []
let selectedId = ''
let mobilePreferred = readMobilePreference()
let current: LoadedModel | undefined
let loadToken = 0
let materialTarget = -1
let spinning = false
let wireframeOn = false
let savedView = readSavedView()
let restoreView = true

function readMobilePreference() {
  try {
    return localStorage.getItem(MOBILE_KEY) === '1'
  } catch {
    return false
  }
}

function readSavedView(): SavedView | undefined {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(VIEW_KEY) ?? 'null') as SavedView | null
    if (parsed && typeof parsed.id === 'string' && parsed.position?.length === 3 && parsed.target?.length === 3) {
      return parsed
    }
  } catch {
    /* Storage is optional. */
  }
  return undefined
}

function saveView() {
  if (!selectedId) return
  try {
    sessionStorage.setItem(
      VIEW_KEY,
      JSON.stringify({ id: selectedId, position: camera.position.toArray(), target: controls.target.toArray() }),
    )
  } catch {
    /* Storage is optional. */
  }
}

function setStatus(message: string) {
  status.hidden = message === ''
  status.textContent = message
}

function paramsOf(material: T.MeshStandardMaterial): MaterialParams {
  return {
    roughness: material.roughness,
    metalness: material.metalness,
    normalScale: material.normalScale.x,
    emissiveIntensity: material.emissiveIntensity,
    envMapIntensity: material.envMapIntensity,
  }
}

function applyMaterial(key: keyof MaterialParams, value: number) {
  if (!current) return
  const targets = materialTarget >= 0
    ? current.materials[materialTarget] ? [current.materials[materialTarget]!] : []
    : current.materials
  for (const material of targets) {
    if (key === 'normalScale') material.normalScale.set(value, value)
    else material[key] = value
  }
}

function collectMaterials(root: T.Object3D) {
  const found = new Set<T.MeshStandardMaterial>()
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    const list = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of list) {
      if (material instanceof T.MeshStandardMaterial) found.add(material)
    }
  })
  return [...found]
}

function collectTextures(materials: T.MeshStandardMaterial[]) {
  const textures = new Set<T.Texture>()
  for (const material of materials) {
    const record = material as unknown as Record<string, unknown>
    for (const key of TEXTURE_KEYS) {
      const value = record[key]
      if (value instanceof T.Texture) textures.add(value)
    }
  }
  return textures
}

function disposeObject(root: T.Object3D) {
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    object.geometry.dispose()
    const list = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of list) {
      if (!material) continue
      materials.add(material)
      const record = material as unknown as Record<string, unknown>
      for (const key of TEXTURE_KEYS) {
        const value = record[key]
        if (value instanceof T.Texture) textures.add(value)
      }
    }
  })
  textures.forEach(texture => texture.dispose())
  materials.forEach(material => material.dispose())
}

function disposeCurrent() {
  if (!current) return
  current.helper.removeFromParent()
  current.helper.geometry.dispose()
  pivot.remove(current.root)
  disposeObject(current.root)
  current = undefined
}

const viewToggles = byId<HTMLElement>('view-toggles')
const viewSliders = byId<HTMLElement>('view-sliders')
const transformSliders = byId<HTMLElement>('transform-sliders')
const materialSliders = byId<HTMLElement>('material-sliders')

createToggle(viewToggles, 'toggle-wireframe', 'Каркас', false, on => {
  wireframeOn = on
  if (!current) return
  for (const material of current.materials) material.wireframe = on
})

const bboxToggle = createToggle(viewToggles, 'toggle-bbox', 'Границы', false, on => {
  if (current) current.helper.visible = on
})

createToggle(viewToggles, 'toggle-grid', 'Сетка', true, on => {
  grid.visible = on
})

createToggle(viewToggles, 'toggle-shadows', 'Тени', true, on => {
  keyLight.castShadow = on
})

createToggle(viewToggles, 'toggle-turntable', 'Вращение', false, on => {
  spinning = on
})

createSlider(viewSliders, 'exposure', 'Экспозиция', 0.2, 3, 0.05, 1, value => {
  renderer.toneMappingExposure = value
})

createSlider(viewSliders, 'environment', 'Окружение', 0, 2, 0.05, 0.9, value => {
  environment.setIntensity(value)
})

backgroundSelect.addEventListener('change', () => {
  scene.background = new T.Color(BACKGROUNDS[backgroundSelect.value] ?? BACKGROUNDS.dark)
})

const transformControls = {
  px: createSlider(transformSliders, 'pos-x', 'X', -5, 5, 0.01, 0, () => updateTransform()),
  py: createSlider(transformSliders, 'pos-y', 'Y', -5, 5, 0.01, 0, () => updateTransform()),
  pz: createSlider(transformSliders, 'pos-z', 'Z', -5, 5, 0.01, 0, () => updateTransform()),
  rx: createSlider(transformSliders, 'rot-x', 'RX', -180, 180, 1, 0, () => updateTransform(), 0),
  ry: createSlider(transformSliders, 'rot-y', 'RY', -180, 180, 1, 0, () => updateTransform(), 0),
  rz: createSlider(transformSliders, 'rot-z', 'RZ', -180, 180, 1, 0, () => updateTransform(), 0),
  scale: createSlider(transformSliders, 'scale', 'Масштаб', 0.05, 5, 0.01, 1, () => updateTransform()),
}

function updateTransform() {
  const rad = T.MathUtils.degToRad
  pivot.position.set(
    Number(transformControls.px.input.value),
    Number(transformControls.py.input.value),
    Number(transformControls.pz.input.value),
  )
  pivot.rotation.set(
    rad(Number(transformControls.rx.input.value)),
    rad(Number(transformControls.ry.input.value)),
    rad(Number(transformControls.rz.input.value)),
  )
  pivot.scale.setScalar(Number(transformControls.scale.input.value))
  current?.helper.update()
}

function resetTransform() {
  transformControls.px.set(0)
  transformControls.py.set(0)
  transformControls.pz.set(0)
  transformControls.rx.set(0)
  transformControls.ry.set(0)
  transformControls.rz.set(0)
  transformControls.scale.set(1)
  updateTransform()
}

byId<HTMLButtonElement>('reset-transform').addEventListener('click', () => resetTransform())

const MATERIAL_KEYS: (keyof MaterialParams)[] = [
  'roughness',
  'metalness',
  'normalScale',
  'emissiveIntensity',
  'envMapIntensity',
]

const materialControls: Record<keyof MaterialParams, SliderControl> = {
  roughness: createSlider(materialSliders, 'mat-roughness', 'Шерох.', 0, 1, 0.01, 0.6, value => applyMaterial('roughness', value)),
  metalness: createSlider(materialSliders, 'mat-metalness', 'Металл', 0, 1, 0.01, 0, value => applyMaterial('metalness', value)),
  normalScale: createSlider(materialSliders, 'mat-normal', 'Норм.', 0, 3, 0.05, 1, value => applyMaterial('normalScale', value)),
  emissiveIntensity: createSlider(materialSliders, 'mat-emissive', 'Свечение', 0, 3, 0.05, 1, value => applyMaterial('emissiveIntensity', value)),
  envMapIntensity: createSlider(materialSliders, 'mat-env', 'Отраж.', 0, 3, 0.05, 1, value => applyMaterial('envMapIntensity', value)),
}

function syncMaterialSliders() {
  const source = current && materialTarget >= 0 ? current.materials[materialTarget] : current?.materials[0]
  const params = source ? paramsOf(source) : undefined
  for (const key of MATERIAL_KEYS) {
    materialControls[key].set(params ? params[key] : key === 'roughness' ? 0.6 : key === 'normalScale' || key === 'emissiveIntensity' || key === 'envMapIntensity' ? 1 : 0)
  }
}

function syncMaterialSelect() {
  materialSelect.replaceChildren(new Option('Все материалы', '-1'))
  current?.materials.forEach((material, index) => {
    materialSelect.append(new Option(material.name || `material ${index + 1}`, String(index)))
  })
  materialTarget = -1
  materialSelect.disabled = !current || current.materials.length === 0
  materialSelect.value = '-1'
  syncMaterialSliders()
}

materialSelect.addEventListener('change', () => {
  materialTarget = Number(materialSelect.value)
  syncMaterialSliders()
})

byId<HTMLButtonElement>('reset-material').addEventListener('click', () => {
  if (!current) return
  const targets = materialTarget >= 0
    ? current.materials[materialTarget] ? [current.materials[materialTarget]!] : []
    : current.materials
  for (const material of targets) {
    const original = current.originals.get(material)
    if (!original) continue
    material.roughness = original.roughness
    material.metalness = original.metalness
    material.normalScale.set(original.normalScale, original.normalScale)
    material.emissiveIntensity = original.emissiveIntensity
    material.envMapIntensity = original.envMapIntensity
  }
  syncMaterialSliders()
})

function round(value: number) {
  return Math.round(value * 1000) / 1000
}

copyButton.addEventListener('click', async () => {
  const model = models.find(item => item.id === selectedId)
  const payload = {
    model: selectedId,
    mobile: mobilePreferred && model?.mobileUrl !== undefined,
    transform: {
      position: pivot.position.toArray().map(round),
      rotationDeg: [pivot.rotation.x, pivot.rotation.y, pivot.rotation.z].map(rad => round(T.MathUtils.radToDeg(rad))),
      scale: round(pivot.scale.x),
    },
    materials: current?.materials.map((material, index) => ({
      name: material.name || `material ${index + 1}`,
      ...Object.fromEntries(Object.entries(paramsOf(material)).map(([key, value]) => [key, round(value)])),
    })) ?? [],
  }
  try {
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2))
    copyButton.textContent = 'Скопировано'
    window.setTimeout(() => { copyButton.textContent = 'Скопировать JSON' }, 1200)
  } catch (error) {
    console.warn('Podium clipboard unavailable', error)
    setStatus('Буфер обмена недоступен')
  }
})

function renderStats(name: string, size: T.Vector3, triangles: number, meshes: number, materials: number, textures: Set<T.Texture>) {
  const sizes = new Set<string>()
  for (const texture of textures) {
    const image = texture.image as { width?: number; height?: number } | undefined
    if (!image?.width || !image.height) continue
    sizes.add(`${image.width}x${image.height}`)
  }
  const sizeList = [...sizes].sort((a, b) => {
    const area = (value: string) => value.split('x').reduce((product, part) => product * Number(part), 1)
    return area(b) - area(a)
  })
  stats.replaceChildren()
  const heading = document.createElement('strong')
  heading.textContent = name
  const add = (text: string) => {
    const line = document.createElement('span')
    line.textContent = text
    stats.append(line)
  }
  stats.append(heading)
  add(`${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)} м`)
  add(`Треугольники: ${numberFormat.format(triangles)}`)
  add(`Меши: ${meshes}, материалы: ${materials}, текстуры: ${textures.size}`)
  if (sizeList.length) add(`Текстуры: ${sizeList.join(', ')}`)
}

function frameModel(size: T.Vector3) {
  const radius = Math.max(size.x, size.y, size.z, 0.1)
  const halfFov = T.MathUtils.degToRad(camera.fov) / 2
  const fit = Math.max(radius / (2 * Math.tan(halfFov)), radius / (2 * Math.tan(halfFov) * camera.aspect))
  const distance = fit * 1.6
  const target = new T.Vector3(0, size.y * 0.5, 0)
  const offset = new T.Vector3().setFromSphericalCoords(distance, T.MathUtils.degToRad(68), T.MathUtils.degToRad(35))
  camera.position.copy(target).add(offset)
  controls.target.copy(target)
  controls.minDistance = Math.max(radius * 0.12, 0.02)
  controls.maxDistance = Math.max(distance * 6, 2)
  controls.update()
  saveView()
}

byId<HTMLButtonElement>('reset-camera').addEventListener('click', () => {
  if (current) frameModel(current.size)
})

async function loadModel(id: string, preserveCamera = false) {
  const model = models.find(item => item.id === id)
  if (!model) return
  const token = ++loadToken
  const useMobile = mobilePreferred && model.mobileUrl !== undefined
  const url = useMobile ? model.mobileUrl! : model.url
  setStatus('Загрузка...')
  let gltf: Awaited<ReturnType<ReturnType<typeof gltfLoader>['loadAsync']>>
  try {
    gltf = await loader.loadAsync(url)
  } catch (error) {
    if (token !== loadToken) return
    console.warn('Podium model failed', url, error)
    setStatus(`Не загрузилось: ${url}`)
    return
  }
  if (token !== loadToken) {
    disposeObject(gltf.scene)
    return
  }
  setStatus('')
  disposeCurrent()

  const root = gltf.scene
  prepareModel(root)
  root.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(root)
  const size = box.getSize(new T.Vector3())
  const center = box.getCenter(new T.Vector3())
  root.position.set(-center.x, -box.min.y, -center.z)
  root.updateMatrixWorld(true)
  pivot.add(root)
  resetTransform()

  const materials = collectMaterials(root)
  const originals = new Map<T.MeshStandardMaterial, MaterialParams>()
  for (const material of materials) {
    originals.set(material, paramsOf(material))
    if (wireframeOn) material.wireframe = true
  }
  const helper = new T.BoxHelper(root, 0x6ee7a8)
  helper.visible = bboxToggle.checked
  scene.add(helper)

  let triangles = 0
  let meshes = 0
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    meshes++
    const geometry = object.geometry
    const count = geometry.index ? geometry.index.count : geometry.attributes.position?.count ?? 0
    triangles += Math.floor(count / 3)
  })
  const textures = collectTextures(materials)

  current = { root, materials, originals, helper, size }
  spin.rotation.y = 0
  renderStats(id, size, triangles, meshes, materials.length, textures)
  syncMaterialSelect()

  if (!preserveCamera) {
    if (restoreView && savedView?.id === id) {
      camera.position.fromArray(savedView.position)
      controls.target.fromArray(savedView.target)
      controls.update()
    } else {
      frameModel(size)
    }
  }
  restoreView = false
}

function updateActiveItem() {
  for (const button of list.querySelectorAll<HTMLButtonElement>('.podium-item')) {
    const active = button.dataset.id === selectedId
    button.classList.toggle('is-active', active)
    button.setAttribute('aria-selected', String(active))
  }
}

function syncMobileInput() {
  const model = models.find(item => item.id === selectedId)
  const available = model?.mobileUrl !== undefined
  mobileInput.disabled = !available
  mobileInput.checked = available && mobilePreferred
}

function activateModel(id: string, preserveCamera = false) {
  selectedId = id
  updateActiveItem()
  syncMobileInput()
  void loadModel(id, preserveCamera)
}

function selectModel(id: string) {
  if (id === selectedId) return
  location.hash = id
}

function modelIdFromHash() {
  const raw = location.hash.slice(1)
  if (!raw) return ''
  let id = raw
  try {
    id = decodeURIComponent(raw)
  } catch {
    /* Keep raw hash. */
  }
  return models.some(model => model.id === id) ? id : ''
}

function buildList() {
  list.replaceChildren()
  const groups = new Map<string, HTMLDivElement>()
  for (const model of models) {
    let group = groups.get(model.group)
    if (!group) {
      group = document.createElement('div')
      group.className = 'podium-group'
      group.dataset.group = model.group
      const heading = document.createElement('h3')
      heading.textContent = model.group
      group.append(heading)
      groups.set(model.group, group)
      list.append(group)
    }
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'podium-item'
    button.dataset.id = model.id
    button.setAttribute('role', 'option')
    button.textContent = model.id.slice(model.group.length + 1)
    button.addEventListener('click', () => selectModel(model.id))
    group.append(button)
  }
  filterList()
}

function filterList() {
  const query = search.value.trim().toLowerCase()
  for (const group of list.querySelectorAll<HTMLDivElement>('.podium-group')) {
    let visible = 0
    for (const button of group.querySelectorAll<HTMLButtonElement>('.podium-item')) {
      const match = !query || (button.dataset.id ?? '').toLowerCase().includes(query)
      button.hidden = !match
      if (match) visible++
    }
    group.hidden = visible === 0
  }
}

search.addEventListener('input', filterList)
window.addEventListener('hashchange', () => {
  const id = modelIdFromHash()
  if (id && id !== selectedId) activateModel(id)
})

mobileInput.addEventListener('change', () => {
  mobilePreferred = mobileInput.checked
  try {
    localStorage.setItem(MOBILE_KEY, mobilePreferred ? '1' : '0')
  } catch {
    /* Storage is optional. */
  }
  if (selectedId) void loadModel(selectedId, true)
})

window.addEventListener('keydown', event => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  const target = event.target
  if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) return
  if (!models.length) return
  event.preventDefault()
  const index = models.findIndex(model => model.id === selectedId)
  const step = event.key === 'ArrowDown' ? 1 : -1
  const next = models[(index + step + models.length) % models.length]
  if (next) selectModel(next.id)
})

controls.addEventListener('end', saveView)
window.addEventListener('pagehide', saveView)

function resize() {
  const width = stage.clientWidth
  const height = stage.clientHeight
  if (!width || !height) return
  renderer.setSize(width, height)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
}

new ResizeObserver(resize).observe(stage)
resize()

let lastFrame = performance.now()
function render(time: number) {
  const dt = Math.min(0.05, (time - lastFrame) / 1000)
  lastFrame = time
  if (spinning) spin.rotation.y += dt * 0.6
  controls.update()
  if (current?.helper.visible) current.helper.update()
  renderer.render(scene, camera)
  requestAnimationFrame(render)
}
requestAnimationFrame(render)

if (import.meta.hot) {
  import.meta.hot.on('podium-reload', (payload: { url: string }) => {
    const model = models.find(item => item.id === selectedId)
    if (!model) return
    const useMobile = mobilePreferred && model.mobileUrl !== undefined
    const active = useMobile ? model.mobileUrl : model.url
    if (payload.url === active || payload.url === model.url || payload.url === model.mobileUrl) {
      void loadModel(model.id, true)
    }
  })
}

async function boot() {
  try {
    const response = await fetch('/__podium/models')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    models = await response.json() as PodiumModel[]
  } catch (error) {
    console.warn('Podium model list unavailable', error)
    setStatus('Список моделей недоступен. Запустите npm run dev.')
    return
  }
  if (!models.length) {
    setStatus('Модели не найдены')
    return
  }
  buildList()
  const initial = modelIdFromHash() || models[0]!.id
  history.replaceState(null, '', `#${initial}`)
  activateModel(initial)
}

void boot()
