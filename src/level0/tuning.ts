import * as T from 'three'

const stations = [
  { frequency: 88.3, symbol: '○' },
  { frequency: 96.7, symbol: '△' },
  { frequency: 103.1, symbol: '□' },
]

/** The optional recording never changes the two power requirements for the exit. */
export class Tuner {
  private target = -1
  private index = -1

  unlock(seed: number, station = -1) {
    this.target = seed % stations.length
    this.index = Number.isInteger(station) && stations[station] ? station : -1
  }

  reset() {
    this.index = this.target = -1
  }

  get unlocked() { return this.target !== -1 }
  get symbol() { return stations[this.target]?.symbol }
  get station() { return this.index }
  get dial() { return stations[this.index] }
  get matched() { return this.unlocked && this.index === this.target }
  get canTune() { return this.unlocked && this.index < stations.length - 1 }

  /** Radio starts with ordinary static. After the last preset the next press switches it off. */
  press(powered: boolean) {
    if (powered && this.canTune) {
      this.index++
      return true
    }
    this.index = -1
    return !powered
  }
}

/** Fixed in-world labels. They remain legible with motion and flashing disabled. */
export function dialDisplay(parent: T.Group, width: number, height: number, x: number, y: number, z: number) {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.height = 96
  canvas.width = Math.round(canvas.height * width / height)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  )
  mesh.position.set(x, y, z)
  mesh.visible = false
  parent.add(mesh)
  let previous: string | undefined
  return (label?: string) => {
    if (label === previous) return
    previous = label
    mesh.visible = !!label
    if (!label) return
    ctx.fillStyle = '#072219'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#c9ffe1'
    ctx.font = 'bold ' + (label.length === 1 ? 84 : 62) + 'px monospace'
    ctx.fillText(label, canvas.width / 2, canvas.height / 2, canvas.width - 12)
    map.needsUpdate = true
  }
}
