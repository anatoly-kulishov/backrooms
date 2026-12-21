import { campaignLevels, campaignSelection, mergeCampaignState, newSeed, travelToLevel } from './campaign'
import { levelName } from './campaign-view'
import type { CampaignLevel } from '../shared/run-report'

export type DevSpot = {
  id: string
  label: string
  x: number
  z: number
  yaw: number
  pitch: number
}

export type DevSnapshot = {
  levelId: CampaignLevel
  seed: number
  phase: string
  elapsed: number
  started: boolean
  playing: boolean
  over: boolean
  quality: string
  position: { x: number; y: number; z: number; yaw: number; pitch: number }
  being: { x: number; z: number; distance: number; state: string; dormant: boolean }
  performance: { frameMs: number; p95Ms: number; calls: number; triangles: number; chunks: number; contextLost: number; glErrors: number }
  signals?: string[]
  sealed?: boolean
  lore?: string[]
  stage?: { ready: boolean; actions: Array<{ id: string; on: boolean }> }
  god: boolean
  beingOff: boolean
}

export type DevApi = {
  snapshot(): DevSnapshot
  spots(): DevSpot[]
  teleport(id: string): boolean
  teleportTo(x: number, z: number, yaw?: number, pitch?: number): boolean
  setGod(on: boolean): void
  setBeingOff(on: boolean): void
  setStagePower(id: string, on: boolean): void
  setStageReady(): void
  resetStage(): void
  finish(realExit: boolean): void
  caught(): void
  restart(): void
  pause(): void
}

let activeApi: DevApi | undefined

/** Dev tools stay off in normal play; open them with ?dev=1. */
export function devModeEnabled(params: URLSearchParams = new URLSearchParams(location.search)) {
  const value = params.get('dev')
  return value === '1' || value === ''
}

export function registerDevApi(api: DevApi) {
  activeApi = api
  Object.assign(window, { __dev: api })
  window.dispatchEvent(new Event('backrooms:dev-api'))
}

function button(label: string, onClick: () => void) {
  const element = document.createElement('button')
  element.type = 'button'
  element.textContent = label
  element.addEventListener('click', onClick)
  return element
}

function section(title: string) {
  const element = document.createElement('section')
  const heading = document.createElement('h3')
  heading.textContent = title
  element.append(heading)
  return element
}

function field(text: string, control: HTMLElement) {
  const wrapper = document.createElement('div')
  wrapper.className = 'dev-field'
  const span = document.createElement('span')
  span.textContent = text
  wrapper.append(span, control)
  return wrapper
}

/** Floating dev console for level switching, teleports and run debugging. */
export function mountDevPanel() {
  if (document.getElementById('dev-panel')) return () => {}
  const panel = document.createElement('aside')
  panel.id = 'dev-panel'
  panel.className = 'dev-panel'
  panel.setAttribute('aria-label', 'Developer tools')

  const head = document.createElement('header')
  const title = document.createElement('strong')
  title.textContent = 'DEV'
  const stateLabel = document.createElement('span')
  stateLabel.className = 'dev-state'
  const toggle = button('Открыть', () => setOpen(!panel.classList.contains('is-open')))
  toggle.className = 'dev-toggle'
  head.append(title, stateLabel, toggle)
  panel.append(head)

  const body = document.createElement('div')
  body.className = 'dev-body'
  panel.append(body)

  const levelSection = section('Уровень')
  const levelSelect = document.createElement('select')
  levelSelect.id = 'dev-level'
  const seedRow = document.createElement('div')
  seedRow.className = 'dev-row'
  const seedInput = document.createElement('input')
  seedInput.id = 'dev-seed'
  seedInput.type = 'number'
  seedInput.min = '0'
  seedInput.max = '4294967295'
  seedInput.step = '1'
  seedRow.append(
    seedInput,
    button('Случайный', () => { seedInput.value = String(newSeed()) }),
  )
  const actionRow = document.createElement('div')
  actionRow.className = 'dev-row'
  actionRow.append(
    button('Открыть', () => {
      const level = levelSelect.value as CampaignLevel
      const seed = Math.max(0, Math.floor(Number(seedInput.value) || 0))
      const index = campaignLevels.indexOf(level)
      if (index > 0) mergeCampaignState({ unlocked: index })
      travelToLevel(level, seed)
    }),
    button('Открыть и играть', () => {
      const level = levelSelect.value as CampaignLevel
      const seed = Math.max(0, Math.floor(Number(seedInput.value) || 0))
      const index = campaignLevels.indexOf(level)
      if (index > 0) mergeCampaignState({ unlocked: index })
      try { sessionStorage.setItem('backrooms.devPlay', '1') } catch { /* Optional storage. */ }
      travelToLevel(level, seed)
    }),
    button('Все уровни', () => mergeCampaignState({ unlocked: campaignLevels.length - 1 })),
  )
  const playRow = document.createElement('div')
  playRow.className = 'dev-row'
  playRow.append(button('Играть / Продолжить', () => document.querySelector<HTMLButtonElement>('#play')?.click()))
  levelSection.append(field('Уровень', levelSelect), field('Seed', seedRow), actionRow, playRow)

  const statusSection = section('Состояние')
  const status = document.createElement('pre')
  status.className = 'dev-status'
  statusSection.append(status)

  const runSection = section('Забег')
  const godLabel = document.createElement('label')
  godLabel.className = 'dev-check'
  const godInput = document.createElement('input')
  godInput.type = 'checkbox'
  godLabel.append(godInput, ' Бог-режим (не ловят)')
  const beingOffLabel = document.createElement('label')
  beingOffLabel.className = 'dev-check'
  const beingOffInput = document.createElement('input')
  beingOffInput.type = 'checkbox'
  beingOffLabel.append(beingOffInput, ' Существо выключено')
  const runRow = document.createElement('div')
  runRow.className = 'dev-row'
  runRow.append(
    button('Победа', () => activeApi?.finish(false)),
    button('Реальный выход', () => activeApi?.finish(true)),
    button('Пойман', () => activeApi?.caught()),
    button('Заново', () => activeApi?.restart()),
  )
  runSection.append(godLabel, beingOffLabel, runRow)

  const stageSection = section('Этап')
  stageSection.hidden = true
  const stageReadyRow = document.createElement('div')
  stageReadyRow.className = 'dev-row'
  stageReadyRow.append(
    button('Питание вкл', () => activeApi?.setStageReady()),
    button('Сброс этапа', () => activeApi?.resetStage()),
  )
  const stageList = document.createElement('div')
  stageList.className = 'dev-list'
  stageSection.append(stageReadyRow, stageList)

  const teleportSection = section('Телепорт')
  const spotList = document.createElement('div')
  spotList.className = 'dev-list'
  const coordRow = document.createElement('div')
  coordRow.className = 'dev-grid'
  const makeInput = (placeholder: string) => {
    const input = document.createElement('input')
    input.type = 'number'
    input.step = '0.1'
    input.placeholder = placeholder
    return input
  }
  const xInput = makeInput('x')
  const zInput = makeInput('z')
  const yawInput = makeInput('yaw')
  const pitchInput = makeInput('pitch')
  const coordGo = button('Перейти', () => {
    const x = Number(xInput.value)
    const z = Number(zInput.value)
    if (!Number.isFinite(x) || !Number.isFinite(z)) return
    activeApi?.teleportTo(x, z, Number(yawInput.value) || 0, Number.isFinite(Number(pitchInput.value)) ? Number(pitchInput.value) : -0.05)
  })
  coordRow.append(xInput, zInput, yawInput, pitchInput, coordGo)
  teleportSection.append(spotList, coordRow)

  body.append(levelSection, statusSection, runSection, stageSection, teleportSection)
  document.body.append(panel)

  let spotSignature = ''
  let stageSignature = ''

  function setOpen(open: boolean) {
    if (open && activeApi?.snapshot().playing) activeApi.pause()
    panel.classList.toggle('is-open', open)
    toggle.textContent = open ? 'Свернуть' : 'Открыть'
    if (open) refresh()
  }

  function syncLevel() {
    const selection = campaignSelection()
    levelSelect.replaceChildren(...campaignLevels.map(level => {
      const option = document.createElement('option')
      option.value = level
      option.textContent = levelName(level)
      return option
    }))
    levelSelect.value = selection.levelId
    seedInput.value = String(selection.seed ?? 42)
  }

  function renderSpots() {
    const spots = activeApi?.spots() ?? []
    const signature = spots.map(spot => spot.id + ':' + spot.label).join('|')
    if (signature !== spotSignature) {
      spotSignature = signature
      spotList.replaceChildren(...spots.map(spot => button(spot.label, () => activeApi?.teleport(spot.id))))
    }
  }

  function renderStage(snapshot: DevSnapshot) {
    stageSection.hidden = !snapshot.stage
    if (!snapshot.stage) return
    const signature = snapshot.stage.actions.map(action => action.id).join('|')
    if (signature !== stageSignature) {
      stageSignature = signature
      stageList.replaceChildren(...snapshot.stage.actions.map(action => {
        const element = button(action.id, () => {
          const live = activeApi?.snapshot().stage?.actions.find(item => item.id === action.id)
          activeApi?.setStagePower(action.id, !live?.on)
          refresh()
        })
        element.dataset.action = action.id
        return element
      }))
    }
    for (const element of stageList.querySelectorAll<HTMLButtonElement>('button[data-action]')) {
      const action = snapshot.stage.actions.find(item => item.id === element.dataset.action)
      element.textContent = `${action?.id ?? ''}: ${action?.on ? 'ON' : 'OFF'}`
      element.classList.toggle('is-on', action?.on === true)
    }
  }

  function renderStatus(snapshot: DevSnapshot) {
    const lines = [
      `${snapshot.levelId}  seed ${snapshot.seed}  ${snapshot.quality}`,
      `phase ${snapshot.phase}  t ${snapshot.elapsed.toFixed(1)}s  ${snapshot.playing ? 'PLAY' : snapshot.over ? 'OVER' : 'MENU'}`,
      `pos ${snapshot.position.x.toFixed(2)} ${snapshot.position.z.toFixed(2)}  yaw ${snapshot.position.yaw.toFixed(2)}  pitch ${snapshot.position.pitch.toFixed(2)}`,
      `being ${snapshot.being.dormant ? 'off' : snapshot.being.state}  ${snapshot.being.x.toFixed(1)} ${snapshot.being.z.toFixed(1)}  dist ${snapshot.being.distance.toFixed(2)}`,
      `perf ${snapshot.performance.frameMs.toFixed(1)}ms  p95 ${snapshot.performance.p95Ms.toFixed(1)}ms  calls ${snapshot.performance.calls}  tris ${snapshot.performance.triangles}` +
        (snapshot.performance.contextLost || snapshot.performance.glErrors
          ? `  lost ${snapshot.performance.contextLost}  glErr ${snapshot.performance.glErrors}` : ''),
    ]
    if (snapshot.stage) {
      lines.push(`stage ${snapshot.stage.ready ? 'READY' : 'locked'}  ${snapshot.stage.actions.map(a => `${a.id}:${a.on ? '1' : '0'}`).join(' ')}`)
    } else {
      lines.push(`signals ${snapshot.signals?.join(',') || '-'}  sealed ${snapshot.sealed ? 'yes' : 'no'}  lore ${snapshot.lore?.length ?? 0}`)
    }
    status.textContent = lines.join('\n')
    stateLabel.textContent = snapshot.playing ? `${snapshot.levelId} ${snapshot.phase}` : snapshot.started ? snapshot.levelId : 'menu'
    if (document.activeElement !== godInput) godInput.checked = snapshot.god
    if (document.activeElement !== beingOffInput) beingOffInput.checked = snapshot.beingOff
  }

  function refresh() {
    const selection = campaignSelection()
    if (document.activeElement !== levelSelect) {
      if (levelSelect.options.length === 0) syncLevel()
      else if (panel.classList.contains('is-open') && !document.querySelector('dialog[open]')) {
        // Keep the URL selection reflected unless the developer is editing it.
        if (document.activeElement !== seedInput) seedInput.value = String(selection.seed ?? 42)
        levelSelect.value = selection.levelId
      }
    }
    const snapshot = activeApi?.snapshot()
    if (!snapshot) {
      status.textContent = 'Уровень ещё не загружен. Нажмите «Играть».'
      stateLabel.textContent = 'menu'
      stageSection.hidden = true
      spotSignature = ''
      stageSignature = ''
      spotList.replaceChildren()
      return
    }
    renderStatus(snapshot)
    renderStage(snapshot)
    renderSpots()
  }

  godInput.addEventListener('change', () => activeApi?.setGod(godInput.checked))
  beingOffInput.addEventListener('change', () => activeApi?.setBeingOff(beingOffInput.checked))
  head.addEventListener('dblclick', () => setOpen(!panel.classList.contains('is-open')))
  window.addEventListener('backrooms:dev-api', () => { spotSignature = ''; stageSignature = ''; refresh() })
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement && panel.classList.contains('is-open')) setOpen(false)
  })
  document.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.code !== 'Backquote' || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return
    event.preventDefault()
    setOpen(!panel.classList.contains('is-open'))
  })
  const timer = window.setInterval(() => {
    if (!panel.classList.contains('is-open')) return
    if (activeApi?.snapshot().playing) setOpen(false)
    else refresh()
  }, 250)
  syncLevel()
  panel.classList.add('is-open')
  toggle.textContent = 'Свернуть'
  refresh()
  return () => {
    clearInterval(timer)
    panel.remove()
  }
}
