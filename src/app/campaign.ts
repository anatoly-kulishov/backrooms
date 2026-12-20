import { GENERATOR_VERSION, loreEntries, runLogEvents, type CampaignLevel, type LoreEntryId, type RunBadge, type RunLogEntry, type RunLogEvent, type RunResult, type RunSignal } from '../shared/run-report'

export const campaignLevels: readonly CampaignLevel[] = ['level0', 'level1', 'level2', 'poolrooms', 'level3', 'level4']
const ORDER_VERSION = 2
const STORAGE = 'backrooms.campaign.v1'
const collectibleNotes = new Set<RunLogEvent>([
  'signalStop', 'signalVoice', 'signalScreen', 'stainClue', 'voiceReady', 'screenHum',
  'roomChanged', 'stageReady', 'tuneMatched',
  'loreAsync', 'loreMeg', 'loreDiary', 'loreTape', 'loreAlmond',
])
const collectibleBadges: readonly RunBadge[] = ['unseen', 'explorer', 'observer', 'runner', 'returned']

export type CampaignProgress = {
  levelId: CampaignLevel
  /** Client update time used to resolve cloud sync conflicts. */
  updatedAt?: number
  version: number
  seed: number
  checkpoint: string
  elapsed: number
  switches?: string[]
  state?: number[]
  signals?: RunSignal[]
  lore?: LoreEntryId[]
  sealed?: boolean
  radio?: boolean
  crt?: boolean
  captures?: number
  chases?: number
  escapes?: number
  events?: number
  anomalies?: number
  distance?: number
  rooms?: string[]
  log?: RunLogEntry[]
  changes?: [number, number, boolean][]
}

export type CampaignData = {
  version: 1
  order?: number
  unlocked: number
  progress: Partial<Record<CampaignLevel, CampaignProgress>>
  records: Record<string, RunResult>
  collection: Partial<Record<CampaignLevel, { notes: RunLogEvent[]; badges: RunBadge[] }>>
  /** Client reset timestamp; cloud data older than this is ignored. */
  resetAt?: number
}

export type CampaignCloudState = {
  unlocked?: number
  progress?: Partial<Record<CampaignLevel, CampaignProgress>>
  records?: Record<string, RunResult>
  collection?: Partial<Record<CampaignLevel, { notes: RunLogEvent[]; badges: RunBadge[] }>>
  resetAt?: number
}

const blank = (): CampaignData => ({ version: 1, order: ORDER_VERSION, unlocked: 0, progress: {}, records: {}, collection: {} })
const validResetAt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
let memory = blank()

function read(): CampaignData {
  try {
    const storedInHistory = typeof history !== 'undefined' ? history.state?.backroomsCampaign : undefined
    let raw: string | null = null
    if (!storedInHistory) {
      try { raw = localStorage.getItem(STORAGE) } catch { /* The in-memory state is available. */ }
    }
    const data = (storedInHistory ?? (raw ? JSON.parse(raw) : undefined)) as Partial<CampaignData> | undefined
    if (!data) return memory
    if (data.version === 1 && Number.isInteger(data.unlocked) && data.unlocked! >= 0 &&
        data.unlocked! < campaignLevels.length && data.progress && data.records) {
      const order = (data as Partial<CampaignData> & { order?: number }).order
      // Version 1 saves were written before Level 2 existed. Keep the same
      // unlocked levels when the new stage is inserted before Poolrooms.
      const unlocked = order === ORDER_VERSION ? data.unlocked!
        : data.unlocked! <= 1 ? data.unlocked!
          : Math.min(campaignLevels.length - 1, data.unlocked! + 1)
      memory = {
        version: 1, unlocked, order: ORDER_VERSION, progress: data.progress, records: data.records,
        collection: data.collection ?? {},
        ...(validResetAt(data.resetAt) ? { resetAt: data.resetAt } : {}),
      }
    }
  } catch { /* The current session keeps its progress. */ }
  return memory
}

function write(data: CampaignData) {
  memory = data
  let stored = false
  try {
    localStorage.setItem(STORAGE, JSON.stringify(data))
    stored = true
  } catch { /* Try the current history entry. */ }
  try {
    if (!stored) history.replaceState({ ...history.state, backroomsCampaign: data }, '')
    else if (history.state?.backroomsCampaign) {
      const state = { ...history.state }
      delete state.backroomsCampaign
      history.replaceState(state, '')
    }
  } catch { /* Keep in memory. */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('backrooms:campaign'))
}

/** Serializable copy for cloud sync and backups. */
export function readCampaignSnapshot(): CampaignData {
  return JSON.parse(JSON.stringify(read())) as CampaignData
}

export function isLevelUnlocked(levelId: CampaignLevel) {
  return campaignLevels.indexOf(levelId) <= read().unlocked
}

export function campaignSelection(url = new URL(location.href)) {
  const requested = campaignLevels.find(level => level === url.searchParams.get('level'))
  const levelId = requested && isLevelUnlocked(requested) ? requested : 'level0'
  const raw = url.searchParams.get('seed')
  const parsed = Number(raw)
  const seed = raw && Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= 0xffff_ffff ? parsed : undefined
  const progress = url.searchParams.get('resume') === '1' ? readCampaignProgress(levelId) : undefined
  const resume = progress !== undefined && (raw === null || (seed !== undefined && progress.seed === seed))
  return { levelId, seed: resume ? progress.seed : seed, resume }
}

export function isCampaignProgress(progress: CampaignProgress | undefined, levelId?: CampaignLevel) {
  if (!progress || (levelId && progress.levelId !== levelId) || progress.version !== GENERATOR_VERSION ||
      !Number.isSafeInteger(progress.seed) || progress.seed < 0 || progress.seed > 0xffff_ffff ||
      typeof progress.checkpoint !== 'string' || !Number.isFinite(progress.elapsed) || progress.elapsed < 0 ||
      (progress.signals !== undefined && (!Array.isArray(progress.signals) ||
        !progress.signals.every(signal => signal === 'stop' || signal === 'voice' || signal === 'screen'))) ||
      (progress.lore !== undefined && (!Array.isArray(progress.lore) ||
        !progress.lore.every(id => loreEntries.includes(id)))) ||
      (progress.switches !== undefined && (!Array.isArray(progress.switches) ||
        !progress.switches.every(id => typeof id === 'string'))) ||
      (progress.state !== undefined && (!Array.isArray(progress.state) || !progress.state.every(Number.isFinite))) ||
      (progress.rooms !== undefined && (!Array.isArray(progress.rooms) || !progress.rooms.every(id => typeof id === 'string'))) ||
      (progress.log !== undefined && (!Array.isArray(progress.log) || !progress.log.every(entry =>
        entry && Number.isFinite(entry.at) && entry.at >= 0 && runLogEvents.includes(entry.event) &&
        (entry.direction === undefined || ['↑', '→', '↓', '←'].includes(entry.direction)) &&
        (entry.place === undefined || ['start', 'north', 'service', 'wing'].includes(entry.place)),
      ))) ||
      (progress.changes !== undefined && (!Array.isArray(progress.changes) || !progress.changes.every(change =>
        Array.isArray(change) && change.length === 3 && Number.isSafeInteger(change[0]) &&
        Number.isSafeInteger(change[1]) && typeof change[2] === 'boolean',
      ))) ||
      (progress.updatedAt !== undefined && (!Number.isFinite(progress.updatedAt) || progress.updatedAt < 0)) ||
      [progress.captures, progress.chases, progress.escapes, progress.events, progress.anomalies, progress.distance]
        .some(value => value !== undefined && (!Number.isFinite(value) || value < 0))) return false
  return true
}

function validCloudRecord(value: RunResult | undefined): value is RunResult {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<RunResult>
  return record.outcome === 'escaped' &&
    campaignLevels.includes(record.levelId as CampaignLevel) &&
    record.version === GENERATOR_VERSION &&
    record.difficulty === 'normal' &&
    typeof record.seed === 'number' && Number.isSafeInteger(record.seed) &&
    record.seed >= 0 && record.seed <= 0xffff_ffff &&
    typeof record.elapsed === 'number' && Number.isFinite(record.elapsed) && record.elapsed >= 0
}

/** Merge cloud state into local storage, keeping the best progress and records. */
export function mergeCampaignState(remote: CampaignCloudState) {
  let current = read()
  const remoteReset = validResetAt(remote.resetAt) ? remote.resetAt : 0
  const localReset = current.resetAt ?? 0
  if (remoteReset > localReset) current = { ...blank(), resetAt: remoteReset }
  const resetAt = Math.max(current.resetAt ?? 0, remoteReset)
  const remotePredatesReset = remoteReset < (current.resetAt ?? 0)
  const progress = { ...current.progress }
  for (const level of campaignLevels) {
    const candidate = remote.progress?.[level]
    if (!candidate || !isCampaignProgress(candidate, level)) continue
    if (resetAt > 0 && (candidate.updatedAt ?? 0) <= resetAt) continue
    const existing = progress[level]
    if (!existing || (candidate.updatedAt ?? 0) > (existing.updatedAt ?? 0)) progress[level] = candidate
  }
  const records = { ...current.records }
  if (!remotePredatesReset) {
    for (const candidate of Object.values(remote.records ?? {})) {
      if (!validCloudRecord(candidate)) continue
      const key = `${candidate.version}/${candidate.levelId}/${candidate.difficulty}`
      const existing = records[key]
      if (!existing || candidate.elapsed < existing.elapsed) records[key] = candidate
    }
  }
  const collection = { ...current.collection }
  if (!remotePredatesReset) {
    for (const level of campaignLevels) {
      const incoming = remote.collection?.[level]
      if (!incoming) continue
      const notes = (incoming.notes ?? []).filter(note => collectibleNotes.has(note))
        .map(event => ({ at: 0, event }))
      const badges = (incoming.badges ?? []).filter(badge => collectibleBadges.includes(badge))
      const merged = collect(collection, level, notes, badges)
      if (merged !== collection) collection[level] = merged[level]
    }
  }
  const unlocked = remotePredatesReset ? current.unlocked
    : Math.max(current.unlocked, Math.min(campaignLevels.length - 1, Math.max(0, Math.floor(remote.unlocked ?? 0))))
  write({
    version: 1, order: ORDER_VERSION, unlocked, progress, records, collection,
    ...(resetAt > 0 ? { resetAt } : {}),
  })
}

/** Wipe campaign progress, records and collection while keeping settings and the profile name. */
export function resetCampaignProgress(now = Date.now()) {
  write({ ...blank(), resetAt: now })
}

export function readCampaignProgress(levelId: CampaignLevel) {
  const progress = read().progress[levelId]
  return isCampaignProgress(progress, levelId) ? progress : undefined
}

export function rememberCampaignProgress(progress: CampaignProgress) {
  const current = read()
  const updated = { ...progress, updatedAt: Date.now() }
  const collection = collect(current.collection, progress.levelId, progress.log)
  write({ ...current, collection, progress: { ...current.progress, [updated.levelId]: updated } })
}

export function clearCampaignProgress(levelId: CampaignLevel) {
  const current = read()
  const progress = { ...current.progress }
  delete progress[levelId]
  write({ ...current, progress })
}

export function nextCampaignLevel(levelId: CampaignLevel) {
  return campaignLevels[campaignLevels.indexOf(levelId) + 1]
}

export function unlockNextLevel(levelId: CampaignLevel) {
  const current = read()
  const index = campaignLevels.indexOf(levelId)
  if (index !== current.unlocked || !nextCampaignLevel(levelId)) return
  write({ ...current, unlocked: index + 1 })
}

export function rememberCampaignRecord(result: RunResult) {
  const key = `${result.version}/${result.levelId}/${result.difficulty}`
  const current = read()
  const previous = current.records[key]
  const valid = previous?.outcome === 'escaped' && Number.isFinite(previous.elapsed) && previous.elapsed >= 0
  const isRecord = result.outcome === 'escaped' && (!valid || result.elapsed < previous.elapsed)
  const collection = collect(current.collection, result.levelId, result.log, result.badges)
  if (isRecord || collection !== current.collection) {
    const records = isRecord ? { ...current.records, [key]: result } : current.records
    write({ ...current, collection, records })
  }
  return { best: isRecord ? result : valid ? previous : undefined, isRecord }
}

export function readCampaignCollection(levelId: CampaignLevel) {
  return collectionAt(read().collection, levelId)
}

function collectionAt(collection: CampaignData['collection'], levelId: CampaignLevel) {
  const saved = collection[levelId]
  return {
    notes: Array.isArray(saved?.notes) ? saved.notes.filter(note => collectibleNotes.has(note)) : [],
    badges: Array.isArray(saved?.badges) ? saved.badges.filter(badge => collectibleBadges.includes(badge)) : [],
  }
}

function collect(collection: CampaignData['collection'], levelId: CampaignLevel, log?: RunLogEntry[], earned?: RunBadge[]) {
  const current = collectionAt(collection, levelId)
  const notes = [...new Set([...current.notes, ...(log ?? []).map(entry => entry.event).filter(event => collectibleNotes.has(event))])]
  const badges = [...new Set([...current.badges, ...(earned ?? [])])]
  if (notes.length === current.notes.length && badges.length === current.badges.length) return collection
  return { ...collection, [levelId]: { notes, badges } }
}

export function hasCampaignWin() {
  return Object.values(read().records).some(record => record?.outcome === 'escaped')
}

export function newSeed() {
  return Math.floor(Math.random() * 0x1_0000_0000)
}

/** Stable seed for the UTC calendar day. */
export function dailySeed(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000)
  let x = (day ^ 0x9e3779b9) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0
  return (x ^ (x >>> 16)) >>> 0
}

export function selectCampaignRun(levelId: CampaignLevel, seed: number, resume = false) {
  const url = new URL(location.href)
  url.searchParams.set('level', levelId)
  url.searchParams.set('seed', String(seed))
  if (resume) url.searchParams.set('resume', '1')
  else url.searchParams.delete('resume')
  history.replaceState(history.state, '', url.href)
}

export function travelToLevel(levelId: CampaignLevel, seed: number, resume = false) {
  selectCampaignRun(levelId, seed, resume)
  location.reload()
}
