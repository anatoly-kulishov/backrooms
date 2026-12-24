import type { LevelMapSnapshot as MapSnapshot } from '../../app/ui/map-view'
import { t, tFormat, type CopyKey } from '../../app/content/i18n'
import { CELL, GATE_WIDTH, cells, coreCell, isLevel0Gateway, level0Links, level0Spawn, wingCells } from '../world/plan'
import { activeWorld } from '../world/world'
import type { SiteId } from '../world/locations'
import { buildWing } from '../world/wing'
import {
  corridorAxis,
  corridorWidth,
  generatedCellKind,
  generatedCellStyle,
  generatedDarkCell,
  generatedOfficeCell,
  generatedRegion,
  isLevel0EdgeOpen,
  level0EdgeOpening,
} from '../world/procedural'

type MapCell = {
  ix: number
  iz: number
  key: string
  authored: boolean
  kind: 'room' | 'hall' | 'corridor' | 'authored'
  fill: string
  style: ReturnType<typeof generatedCellStyle>
  axis?: ReturnType<typeof corridorAxis>
  corridorWidth?: number
}

const GRID = 100
const INSET = 6
const SCALE = GRID / CELL
const PADDING = 64
const CARTOUCHE_SPACE = 92

const AUTH_COLORS: Record<string, string> = {
  '0,0': '#f2c36d',
  '0,1': '#ebd18c',
  '0,2': '#e8cf8e',
  '1,0': '#efd591',
  '1,1': '#e7b6a2',
  '1,2': '#ecd18b',
  '2,0': '#ead08e',
  '2,1': '#ecd18b',
  '3,1': '#e9cf8d',
  '4,0': '#e7c89a',
  '4,1': '#d6d89f',
  '4,2': '#e9d39a',
  '5,0': '#e8d8a8',
  '5,1': '#ead18e',
  '5,2': '#e5b3a5',
}

const REGION_COLORS: Record<string, string> = {
  yellow: '#f1dc9d',
  amber: '#ebcc93',
  olive: '#d9d39f',
  rose: '#e8c7ae',
}

const SITE_COLORS: Record<SiteId, string> = {
  entry: '#f2c36d',
  poles: '#ebd18c',
  stop: '#e8cf8e',
  armchair: '#e7b6a2',
  chute: '#e7c89a',
  hub: '#d6d89f',
  vent: '#e9d39a',
  showroom: '#e8d8a8',
  dinner: '#e5b3a5',
}

const LANDMARKS: ReadonlyArray<{ site: SiteId; key: CopyKey; dx?: number; dy?: number }> = [
  { site: 'entry', key: 'mapLabelEntry', dy: 19 },
  { site: 'poles', key: 'mapLabelPoles' },
  { site: 'stop', key: 'mapLabelStop' },
  { site: 'armchair', key: 'mapLabelArmchair' },
  { site: 'chute', key: 'mapLabelChute' },
  { site: 'hub', key: 'mapLabelHub' },
  { site: 'vent', key: 'mapLabelVent' },
  { site: 'showroom', key: 'mapLabelShowroom' },
  { site: 'dinner', key: 'mapLabelDinner' },
]

function parseCell(key: string): [number, number] | undefined {
  const match = /^(-?\d+),(-?\d+)$/.exec(key)
  if (!match) return undefined
  const ix = Number(match[1])
  const iz = Number(match[2])
  if (!Number.isSafeInteger(ix) || !Number.isSafeInteger(iz)) return undefined
  return [ix, iz]
}

function hexToRgb(hex: string) {
  const value = hex.replace('#', '')
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ]
}

function blend(a: string, b: string) {
  if (a === b) return a
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  const mix = (x: number, y: number) => Math.round((x + y) / 2).toString(16).padStart(2, '0')
  return `#${mix(ar, br)}${mix(ag, bg)}${mix(ab, bb)}`
}

function darken(hex: string, amount: number) {
  const [r, g, b] = hexToRgb(hex)
  const mix = (value: number) => Math.max(0, Math.round(value * (1 - amount))).toString(16).padStart(2, '0')
  return `#${mix(r)}${mix(g)}${mix(b)}`
}

function escapeXml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function authoredLinks() {
  const links = new Set<string>()
  const key = (ax: number, az: number, bx: number, bz: number) =>
    ax < bx || (ax === bx && az < bz) ? `${ax},${az}-${bx},${bz}` : `${bx},${bz}-${ax},${az}`
  for (const [ax, az, bx, bz] of level0Links) links.add(key(ax, az, bx, bz))
  for (const [ax, az, bx, bz] of buildWing(activeWorld().seed).links) links.add(key(ax, az, bx, bz))
  return links
}

function connection(ax: number, az: number, bx: number, bz: number, links: Set<string>) {
  const world = activeWorld()
  const aCore = coreCell(ax, az)
  const bCore = coreCell(bx, bz)
  if (isLevel0Gateway(ax, az, bx, bz)) return { width: GATE_WIDTH, offset: 0 }
  if (aCore && bCore) {
    const forward = ax < bx || (ax === bx && az < bz)
    const key = forward ? `${ax},${az}-${bx},${bz}` : `${bx},${bz}-${ax},${az}`
    if (!links.has(key)) return undefined
    const opening = world.core.opening(ax, az, bx, bz)
    return opening.width > 0 ? opening : undefined
  }
  if (!isLevel0EdgeOpen(ax, az, bx, bz)) return undefined
  return level0EdgeOpening(ax, az, bx, bz)
}

function cellColor(ix: number, iz: number, authored: boolean) {
  const key = `${ix},${iz}`
  if (authored) {
    const site = activeWorld().locations.at(ix, iz)
    return site ? SITE_COLORS[site.id] : AUTH_COLORS[key] ?? '#ecd18b'
  }
  if (generatedOfficeCell(ix, iz)) return '#b9c7d2'
  if (generatedDarkCell(ix, iz)) return '#b9b08f'
  const region = generatedRegion(ix, iz).id
  const base = REGION_COLORS[region] ?? REGION_COLORS.yellow
  return generatedCellKind(ix, iz) === 'corridor' ? darken(base, 0.08) : base
}

const STOCK_PANEL = { x: 14, y: 18, w: 276, h: 432 } as const
const STOCK_SCALE = 20
const STOCK_X0 = -4.1
const STOCK_X1 = 4.1
const STOCK_Z0 = -8.95
const STOCK_Z1 = 5.05
const STOCK_YELLOW_Z0 = -12.6

function buildProloguePanel(snapshot: MapSnapshot) {
  const { x: panelX, y: panelY, w: panelW, h: panelH } = STOCK_PANEL
  const centerX = panelX + panelW / 2
  const mapTop = panelY + 60
  const sx = (value: number) => centerX + value * STOCK_SCALE
  const sz = (value: number) => mapTop + (value - STOCK_YELLOW_Z0) * STOCK_SCALE
  const box = (
    x1: number, z1: number, x2: number, z2: number,
    fill: string, stroke: string, rx = 1, strokeWidth = 0.8,
  ) => {
    const x = sx(Math.min(x1, x2))
    const y = sz(Math.min(z1, z2))
    const w = Math.abs(sx(x2) - sx(x1))
    const h = Math.abs(sz(z2) - sz(z1))
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ` +
      `rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`
  }
  const circle = (x: number, z: number, r: number, fill: string, stroke: string) =>
    `<circle cx="${sx(x).toFixed(1)}" cy="${sz(z).toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="0.7"/>`
  const parts: string[] = []
  parts.push(
    `<rect x="${panelX}" y="${panelY}" width="${panelW}" height="${panelH}" rx="3" ` +
    `fill="#22282a" stroke="#465155" stroke-width="1"/>`,
  )
  parts.push(
    `<text x="${panelX + 16}" y="${panelY + 20}" font-size="9" letter-spacing="0.16em" ` +
    `font-family="'IBM Plex Mono',monospace" fill="#9fb1b3">${escapeXml(t('mapPrologueKicker').toUpperCase())}</text>`,
  )
  parts.push(
    `<text x="${panelX + 16}" y="${panelY + 43}" font-size="21" font-weight="700" ` +
    `font-family="'Barlow Condensed','Arial Narrow',sans-serif" fill="#e9e4d4">${escapeXml(t('mapPrologueTitle'))}</text>`,
  )

  // Yellow room beyond the service wall, then the real-world stockroom.
  parts.push(box(STOCK_X0, STOCK_YELLOW_Z0, STOCK_X1, STOCK_Z0, '#e3cd8a', '#ae9554', 1, 1))
  parts.push(box(STOCK_X0, STOCK_Z0, STOCK_X1, STOCK_Z1, '#c2cbc7', '#6d7a77', 1, 1.4))
  const yellowLines = t('mapPrologueYellow').split('\n')
  yellowLines.forEach((line, index) => {
    parts.push(
      `<text x="${sx(0).toFixed(1)}" y="${(sz(-11.05) + index * 11).toFixed(1)}" text-anchor="middle" ` +
      `font-size="9" font-weight="600" letter-spacing="0.08em" font-family="'IBM Plex Mono',monospace" ` +
      `fill="#5e5336">${escapeXml(line)}</text>`,
    )
  })

  // Service wall with its open door and hazard threshold.
  const doorHalf = 0.86
  parts.push(
    `<line x1="${sx(STOCK_X0).toFixed(1)}" y1="${sz(STOCK_Z0).toFixed(1)}" x2="${sx(-doorHalf).toFixed(1)}" y2="${sz(STOCK_Z0).toFixed(1)}" stroke="#4b5659" stroke-width="3"/>`,
  )
  parts.push(
    `<line x1="${sx(doorHalf).toFixed(1)}" y1="${sz(STOCK_Z0).toFixed(1)}" x2="${sx(STOCK_X1).toFixed(1)}" y2="${sz(STOCK_Z0).toFixed(1)}" stroke="#4b5659" stroke-width="3"/>`,
  )
  parts.push(box(-0.9, -8.62, 0.9, -8.28, '#d2a53a', '#8e6c20', 0, 0.5))

  // Metal shelving with cartons.
  const shelf = (x1: number, z1: number, x2: number, z2: number, cartons: readonly number[]) => {
    parts.push(box(x1, z1, x2, z2, '#758387', '#505c5f', 1, 0.8))
    for (let z = z1 + 0.95; z < z2 - 0.4; z += 0.95) {
      parts.push(
        `<line x1="${sx(x1 + 0.1).toFixed(1)}" y1="${sz(z).toFixed(1)}" x2="${sx(x2 - 0.1).toFixed(1)}" y2="${sz(z).toFixed(1)}" stroke="#526064" stroke-width="0.6" opacity="0.75"/>`,
      )
    }
    for (const z of cartons) {
      parts.push(box(x1 + 0.16, z - 0.25, x2 - 0.16, z + 0.25, '#c3a675', '#917953', 0.5, 0.5))
    }
  }
  shelf(-3.56, -6.6, -2.74, -1.9, [-6.2, -5.1, -4.0, -2.9])
  shelf(2.74, -7.1, 3.56, -3.2, [-6.5, -5.3, -4.1, -3.8])

  // Desk, cabinet, cooler and the window on the east wall.
  parts.push(box(1.74, 2.55, 3.46, 3.45, '#b08e66', '#7d6548', 0.8, 0.7))
  parts.push(box(2.08, 2.72, 2.55, 3.08, '#3b4244', '#252b2d', 0.4, 0.4))
  parts.push(box(3.38, -0.27, 3.98, 1.37, '#7c8a8c', '#586568', 0.5, 0.6))
  parts.push(circle(3.38, 1.85, 3.4, '#a8c0cc', '#6e8790'))
  parts.push(box(3.15, -2.95, 3.55, -2.45, '#7a8789', '#566264', 0.4, 0.5))
  parts.push(
    `<line x1="${sx(STOCK_X1).toFixed(1)}" y1="${sz(-0.23).toFixed(1)}" x2="${sx(STOCK_X1).toFixed(1)}" y2="${sz(1.33).toFixed(1)}" ` +
    `stroke="#9dc6e2" stroke-width="3" stroke-linecap="round"/>`,
  )

  // Pallets by the service door and loose cartons in the aisle.
  for (const [x, z] of [[1.45, -7.45], [-1.35, -7.75], [2.02, -8.0], [-2.65, -8.12]] as const) {
    parts.push(box(x - 0.32, z - 0.3, x + 0.32, z + 0.3, '#c9ac78', '#97815a', 0.5, 0.5))
  }
  for (const [x, z] of [[-2.75, 2.45], [1.05, 4.55], [-2.9, -1.35]] as const) {
    parts.push(box(x - 0.25, z - 0.25, x + 0.25, z + 0.25, '#cbb07c', '#97815a', 0.5, 0.4))
  }

  // Spawn point and the live player marker while the prologue is running.
  const spawnX = sx(0)
  const spawnY = sz(3.85)
  parts.push(
    `<g class="map-start" transform="translate(${spawnX.toFixed(1)} ${spawnY.toFixed(1)})">` +
    `<circle r="5.2" fill="#22282a" stroke="#f5e6b4" stroke-width="1.4"/>` +
    `<circle r="1.8" fill="#f5e6b4"/></g>`,
  )
  parts.push(
    `<text class="map-room-label" x="${spawnX.toFixed(1)}" y="${sz(4.62).toFixed(1)}" text-anchor="middle" ` +
    `font-size="8.5" font-family="'IBM Plex Mono',monospace" fill="#334044" letter-spacing="0.08em">` +
    `${escapeXml(t('mapLegendStart').toUpperCase())}</text>`,
  )

  let playerPoint: { x: number; y: number } | undefined
  if (snapshot.prologue) {
    const px = Math.min(sx(STOCK_X1) - 9, Math.max(sx(STOCK_X0) + 9, sx(snapshot.prologue.x)))
    const py = Math.min(sz(STOCK_Z1) - 9, Math.max(sz(STOCK_Z0) + 9, sz(snapshot.prologue.z)))
    const angle = -snapshot.prologue.yaw * 180 / Math.PI
    playerPoint = { x: px, y: py }
    parts.push(
      `<g class="map-player map-player-prologue" transform="translate(${px.toFixed(1)} ${py.toFixed(1)})">` +
      `<circle r="9" fill="#1d1c18" opacity="0.55"/>` +
      `<path d="M0 -8 L5.2 5.6 L0 2.4 L-5.2 5.6 Z" fill="#e23b2e" stroke="#fff4d6" stroke-width="1.3" ` +
      `transform="rotate(${angle.toFixed(1)})"/></g>`,
    )
  }
  return { markup: parts.join(''), playerPoint }
}

/** Build the SVG floor plan of Level 0 with the authored rooms and every mapped cell. */
export function buildLevelMapSvg(snapshot: MapSnapshot = {}) {
  const world = activeWorld()
  const links = authoredLinks()
  const authored = new Set<string>()
  for (const [ix, iz] of [...cells, ...wingCells]) authored.add(`${ix},${iz}`)

  const base = new Set<string>(authored)
  for (const key of snapshot.explored ?? []) {
    const parsed = parseCell(key)
    if (!parsed) continue
    if (Math.abs(parsed[0]) > 40 || Math.abs(parsed[1]) > 40) continue
    base.add(key)
  }

  // One ring around mapped cells reveals the rooms behind open doors.
  const visible = new Set<string>(base)
  for (const key of base) {
    const parsed = parseCell(key)
    if (!parsed) continue
    const [ix, iz] = parsed
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = ix + dx
      const nz = iz + dz
      if (Math.abs(nx) > 42 || Math.abs(nz) > 42) continue
      if (!connection(ix, iz, nx, nz, links)) continue
      visible.add(`${nx},${nz}`)
    }
  }

  const map = new Map<string, MapCell>()
  for (const key of visible) {
    const parsed = parseCell(key)
    if (!parsed) continue
    const [ix, iz] = parsed
    const isAuth = authored.has(key)
    const kind = isAuth ? 'authored' : generatedCellKind(ix, iz)
    map.set(key, {
      ix,
      iz,
      key,
      authored: isAuth,
      kind,
      fill: cellColor(ix, iz, isAuth),
      style: isAuth ? 'plain' : generatedCellStyle(ix, iz),
      axis: !isAuth && kind === 'corridor' ? corridorAxis(ix, iz) : undefined,
      corridorWidth: !isAuth && kind === 'corridor' ? corridorWidth(ix, iz) : undefined,
    })
  }

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (const cell of map.values()) {
    minX = Math.min(minX, cell.ix)
    maxX = Math.max(maxX, cell.ix)
    minZ = Math.min(minZ, cell.iz)
    maxZ = Math.max(maxZ, cell.iz)
  }
  if (!Number.isFinite(minX)) {
    minX = 0; maxX = 5; minZ = 0; maxZ = 2
  }
  const gridWidth = (maxX - minX) * GRID + PADDING * 2 + GRID
  const gridHeight = (maxZ - minZ) * GRID + PADDING * 2 + GRID + CARTOUCHE_SPACE
  const mapShiftX = STOCK_PANEL.x + STOCK_PANEL.w + 44
  const width = mapShiftX + gridWidth
  const height = Math.max(gridHeight, STOCK_PANEL.y + STOCK_PANEL.h + 22)
  const originX = PADDING + GRID / 2 - minX * GRID
  const originY = PADDING + GRID / 2 - minZ * GRID
  const px = (ix: number) => originX + ix * GRID
  const py = (iz: number) => originY + iz * GRID

  const linkMarkup: string[] = []
  const drawnEdges = new Set<string>()
  for (const cell of map.values()) {
    for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
      const nx = cell.ix + dx
      const nz = cell.iz + dz
      const neighbor = map.get(`${nx},${nz}`)
      if (!neighbor) continue
      const edge = `${cell.ix},${cell.iz}-${nx},${nz}`
      if (drawnEdges.has(edge)) continue
      drawnEdges.add(edge)
      const opening = connection(cell.ix, cell.iz, nx, nz, links)
      if (!opening) continue
      const bridgeWidth = Math.max(8, Math.min(GRID - INSET * 2, opening.width * SCALE))
      const shift = opening.offset * SCALE
      const fill = blend(cell.fill, neighbor.fill)
      if (dx === 1) {
        const x1 = px(cell.ix) + GRID / 2 - INSET
        const x2 = px(nx) - GRID / 2 + INSET
        linkMarkup.push(
          `<rect x="${(x1 - 1.5).toFixed(1)}" y="${(py(cell.iz) + shift - bridgeWidth / 2).toFixed(1)}" ` +
          `width="${(x2 - x1 + 3).toFixed(1)}" height="${bridgeWidth.toFixed(1)}" rx="1.5" fill="${fill}"/>`,
        )
      } else {
        const y1 = py(cell.iz) + GRID / 2 - INSET
        const y2 = py(nz) - GRID / 2 + INSET
        linkMarkup.push(
          `<rect x="${(px(cell.ix) + shift - bridgeWidth / 2).toFixed(1)}" y="${(y1 - 1.5).toFixed(1)}" ` +
          `width="${bridgeWidth.toFixed(1)}" height="${(y2 - y1 + 3).toFixed(1)}" rx="1.5" fill="${fill}"/>`,
        )
      }
    }
  }

  const cellMarkup: string[] = []
  for (const cell of map.values()) {
    const cx = px(cell.ix)
    const cy = py(cell.iz)
    const stroke = darken(cell.fill, 0.12)
    if (cell.kind === 'corridor') {
      const strip = Math.max(10, Math.min(GRID - INSET * 2, (cell.corridorWidth ?? 1) * SCALE))
      if (cell.axis === 'h') {
        cellMarkup.push(
          `<rect class="map-cell" data-room="${cell.key}" x="${(cx - GRID / 2).toFixed(1)}" y="${(cy - strip / 2).toFixed(1)}" ` +
          `width="${GRID}" height="${strip.toFixed(1)}" fill="${cell.fill}" stroke="${stroke}" stroke-width="0.7"/>`,
        )
      } else if (cell.axis === 'v') {
        cellMarkup.push(
          `<rect class="map-cell" data-room="${cell.key}" x="${(cx - strip / 2).toFixed(1)}" y="${(cy - GRID / 2).toFixed(1)}" ` +
          `width="${strip.toFixed(1)}" height="${GRID}" fill="${cell.fill}" stroke="${stroke}" stroke-width="0.7"/>`,
        )
      } else {
        const size = Math.min(GRID - INSET * 2, Math.max(30, strip + 14))
        cellMarkup.push(
          `<rect class="map-cell" data-room="${cell.key}" x="${(cx - size / 2).toFixed(1)}" y="${(cy - size / 2).toFixed(1)}" ` +
          `width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="2" fill="${cell.fill}" stroke="${stroke}" stroke-width="0.7"/>`,
        )
      }
      continue
    }
    const x = cx - GRID / 2 + INSET
    const y = cy - GRID / 2 + INSET
    const size = GRID - INSET * 2
    cellMarkup.push(
      `<rect class="map-cell" data-room="${cell.key}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" ` +
      `width="${size}" height="${size}" rx="1.5" fill="${cell.fill}" stroke="${darken(cell.fill, 0.16)}" stroke-width="0.6"/>`,
    )
    if (cell.style === 'pillars' || cell.style === 'frames') {
      const dots = cell.style === 'pillars'
        ? [[-16, -16], [16, -16], [-16, 16], [16, 16]]
        : [[0, -18], [0, 18], [-20, 0], [20, 0]]
      for (const [dx, dy] of dots) {
        cellMarkup.push(
          `<rect x="${(cx + dx - 2.5).toFixed(1)}" y="${(cy + dy - 2.5).toFixed(1)}" ` +
          `width="5" height="5" fill="${darken(cell.fill, 0.2)}" opacity="0.65"/>`,
        )
      }
    }
  }

  // Small authored markers: the spawn point, blue tape on the start room and the white exit.
  const markers: string[] = []
  const start = map.get('0,0')
  if (start) {
    markers.push(
      `<rect x="${(px(0) - 13).toFixed(1)}" y="${(py(0) + GRID / 2 - INSET - 2).toFixed(1)}" ` +
      `width="26" height="4" rx="1" fill="#63b9d8" stroke="#2d7e99" stroke-width="0.6"/>`,
    )
    const spawnX = originX + (level0Spawn.x / CELL) * GRID
    const spawnY = originY + (level0Spawn.z / CELL) * GRID
    markers.push(
      `<g class="map-start" transform="translate(${spawnX.toFixed(1)} ${spawnY.toFixed(1)})">` +
      `<circle r="6.5" fill="#2b2b2b" stroke="#f5e6b4" stroke-width="1.4"/>` +
      `<circle r="2.2" fill="#f5e6b4"/></g>`,
    )
  }
  const exitSite = world.locations.site('dinner')
  const exit = map.get(`${exitSite.cell[0]},${exitSite.cell[1]}`)
  if (exit) {
    markers.push(
      `<rect x="${(px(exitSite.cell[0]) + 15).toFixed(1)}" y="${(py(exitSite.cell[1]) + GRID / 2 - INSET - 3).toFixed(1)}" ` +
      `width="11" height="5" rx="0.8" fill="#fff6dc" stroke="#8d846b" stroke-width="0.7"/>`,
    )
  }

  const labelMarkup: string[] = []
  const seenLabels = new Set<string>()
  for (const item of LANDMARKS) {
    const site = world.locations.site(item.site)
    const cellKey = `${site.cell[0]},${site.cell[1]}`
    const cell = map.get(cellKey)
    if (!cell) continue
    const text = t(item.key)
    if (!text) continue
    const lines = text.split('\n')
    const cx = px(cell.ix) + (item.dx ?? 0)
    const cy = py(cell.iz) + (item.dy ?? 0)
    const anchorY = cy - (lines.length - 1) * 5.5
    lines.forEach((line, index) => {
      const signature = `${cellKey}:${index}`
      if (seenLabels.has(signature)) return
      seenLabels.add(signature)
      labelMarkup.push(
        `<text class="map-room-label" x="${cx.toFixed(1)}" y="${(anchorY + index * 11).toFixed(1)}" ` +
        `text-anchor="middle" font-size="9.5" font-family="'IBM Plex Mono',monospace" ` +
        `fill="#4b4432" transform="rotate(-2 ${cx.toFixed(1)} ${cy.toFixed(1)})">${escapeXml(line)}</text>`,
      )
    })
  }

  let playerMarkup = ''
  if (snapshot.player) {
    const mx = originX + (snapshot.player.x / CELL) * GRID
    const my = originY + (snapshot.player.z / CELL) * GRID
    const angle = -snapshot.player.yaw * 180 / Math.PI
    playerMarkup =
      `<g class="map-player" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)})">` +
      `<circle r="13" fill="#1d1c18" opacity="0.55"/>` +
      `<path d="M0 -10 L6.5 7 L0 3 L-6.5 7 Z" fill="#e23b2e" stroke="#fff4d6" stroke-width="1.4" ` +
      `transform="rotate(${angle.toFixed(1)})"/>` +
      `</g>`
  }

  const mappedCount = visible.size
  const seed = world.seed
  const cartouche = t('mapCartouche')
  const subline = tFormat('mapSeedCells', { seed: String(seed), count: String(mappedCount) })
  const elapsed = snapshot.elapsed !== undefined
    ? `${String(Math.floor(snapshot.elapsed / 60)).padStart(2, '0')}:${String(Math.floor(snapshot.elapsed % 60)).padStart(2, '0')}`
    : undefined
  const cartoucheX = width - 34
  const cartoucheY = height - 46
  const subtitleFill = '#b6b1a2'
  const titleFill = '#ded8c6'

  const prologuePanel = buildProloguePanel(snapshot)
  const mapPlayerPoint = snapshot.player
    ? {
        x: mapShiftX + originX + (snapshot.player.x / CELL) * GRID,
        y: originY + (snapshot.player.z / CELL) * GRID,
      }
    : undefined
  const playerPoint = prologuePanel.playerPoint ?? mapPlayerPoint
  const playerAttrs = playerPoint
    ? ` data-player-x="${playerPoint.x.toFixed(1)}" data-player-y="${playerPoint.y.toFixed(1)}"`
    : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(0)} ${height.toFixed(0)}" ` +
    `data-origin-x="${(mapShiftX + originX).toFixed(1)}" data-origin-y="${originY.toFixed(1)}" ` +
    `data-grid="${GRID}" data-cell="${CELL}"${playerAttrs} ` +
    `role="img" aria-label="${escapeXml(t('mapTitle'))}" preserveAspectRatio="xMidYMid meet">` +
    `<rect width="100%" height="100%" fill="#2b2b2b"/>` +
    prologuePanel.markup +
    `<g class="map-world" transform="translate(${mapShiftX} 0)">` +
    `<g class="map-links">${linkMarkup.join('')}</g>` +
    `<g class="map-cells">${cellMarkup.join('')}</g>` +
    `<g class="map-markers">${markers.join('')}</g>` +
    `<g class="map-labels">${labelMarkup.join('')}</g>` +
    playerMarkup +
    `</g>` +
    `<g class="map-cartouche">` +
    `<text x="${cartoucheX}" y="${cartoucheY - 22}" text-anchor="end" font-size="20" font-weight="700" ` +
    `letter-spacing="0.04em" font-family="'Barlow Condensed','Arial Narrow',sans-serif" fill="${titleFill}">${escapeXml(cartouche)}</text>` +
    `<text x="${cartoucheX}" y="${cartoucheY - 4}" text-anchor="end" font-size="10.5" ` +
    `font-family="'IBM Plex Mono',monospace" fill="${subtitleFill}">${escapeXml(subline)}${elapsed ? ` · ${elapsed}` : ''}</text>` +
    `</g>` +
    `</svg>`
  )
}

