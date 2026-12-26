import { type CampaignLevel, type LoreEntryId, type RunBadge, type RunLogEntry, type RunLogEvent, type RunResult, type RunSignal } from '../../shared/run-report'
import { campaignLevels } from './level-registry'
import { SAVE_SCHEMA_VERSION, campaignDataSchema, campaignProgressSchema, cloudRecordSchema } from './campaign-schema'

export { campaignLevels }
const ORDER_VERSION = 2
const STORAGE = 'backrooms.campaign.v1'
const BACKUP = `${STORAGE}.bak`
const collectibleNotes = new Set<RunLogEvent>([
  'signalStop', 'signalVoice', 'signalScreen', 'stainClue', 'voiceReady', 'screenHum',
  'roomChanged', 'tuneMatched',
  'loreAsync', 'loreMeg', 'loreDiary', 'loreTape', 'loreAlmond',
  'loreVoiceLog', 'loreAsyncMemo', 'loreMegDirective',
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
  /** Stored campaign envelope schema; absent in schema 1 saves. */
  schemaVersion?: number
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

const blank = (): CampaignData => ({
  version: 1, schemaVersion: SAVE_SCHEMA_VERSION, order: ORDER_VERSION,
  unlocked: 0, progress: {}, records: {}, collection: {},
})
const validResetAt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
let memory = blank()

function envelope(raw: string | null): { data: unknown; newer: boolean } | undefined {
  if (!raw) return undefined
  try {
    const data: unknown = JSON.parse(raw)
    const version = (data as { schemaVersion?: unknown } | null)?.schemaVersion
    return { data, newer: typeof version === 'number' && version > SAVE_SCHEMA_VERSION }
  } catch {
    return undefined
  }
}

function parseStored(rawData: unknown): CampaignData | undefined {
  const parsed = campaignDataSchema.safeParse(rawData)
  if (!parsed.success) return undefined
  const data = parsed.data as Partial<CampaignData> & {
    unlocked: number; progress: CampaignData['progress']; records: CampaignData['records']
  }
  const unlocked = Math.min(data.unlocked, campaignLevels.length - 1)
  const known = new Set<string>(campaignLevels)
  const progress = Object.fromEntries(
    Object.entries(data.progress ?? {}).filter(([level]) => known.has(level)),
  ) as CampaignData['progress']
  const records = Object.fromEntries(
    Object.entries(data.records ?? {}).filter(([, record]) =>
      known.has((record as RunResult | undefined)?.levelId ?? '')),
  )
  const collection = Object.fromEntries(
    Object.entries(data.collection ?? {}).filter(([level]) => known.has(level)),
  ) as CampaignData['collection']
  return {
    version: 1, schemaVersion: SAVE_SCHEMA_VERSION, unlocked, order: ORDER_VERSION,
    progress, records, collection,
    ...(validResetAt(data.resetAt) ? { resetAt: data.resetAt } : {}),
  }
}

function readRaw(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

function read(): CampaignData {
  try {
    const storedInHistory = typeof history !== 'undefined' ? history.state?.backroomsCampaign : undefined
    if (storedInHistory) {
      const data = parseStored(storedInHistory)
      if (data) memory = data
      return memory
    }
    for (const key of [STORAGE, BACKUP]) {
      const entry = envelope(readRaw(key))
      if (!entry) continue
      // A save from a newer build is kept intact; the current build works in memory only.
      if (entry.newer) return memory
      const data = parseStored(entry.data)
      if (data) {
        memory = data
        return memory
      }
    }
  } catch { /* The current session keeps its progress. */ }
  return memory
}

function write(data: CampaignData) {
  const next: CampaignData = { ...data, schemaVersion: SAVE_SCHEMA_VERSION }
  memory = next
  let saved = false
  try {
    const previousRaw = readRaw(STORAGE)
    const previous = envelope(previousRaw)
    if (previousRaw && previous && !previous.newer && parseStored(previous.data)) {
      try { localStorage.setItem(BACKUP, previousRaw) } catch { /* The primary entry still gets written. */ }
    }
    if (!previous?.newer) {
      localStorage.setItem(STORAGE, JSON.stringify(next))
      saved = true
    }
  } catch { /* Try the current history entry. */ }
  try {
    if (!saved) history.replaceState({ ...history.state, backroomsCampaign: next }, '')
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

export function isLevelUnlocked(levelId: string) {
  const index = campaignLevels.findIndex(level => level === levelId)
  return index >= 0 && index <= read().unlocked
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
  if (!progress || (levelId && progress.levelId !== levelId)) return false
  return campaignProgressSchema.safeParse(progress).success
}

function validCloudRecord(value: RunResult | undefined): value is RunResult {
  return cloudRecordSchema.safeParse(value).success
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
  if (progress?.levelId !== levelId) return undefined
  const parsed = campaignProgressSchema.safeParse(progress)
  return parsed.success ? { ...progress, log: parsed.data.log } : undefined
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
  const index = campaignLevels.indexOf(levelId)
  return index < 0 ? undefined : campaignLevels[index + 1]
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
  return Object.values(read().records).some(record => record?.outcome === 'escaped' && campaignLevels.includes(record.levelId))
}

export function newSeed() {
  return Math.floor(Math.random() * 0x1_0000_0000)
}

export function selectCampaignRun(levelId: CampaignLevel, seed: number, resume = false) {
  const url = new URL(location.href)
  url.searchParams.set('level', campaignLevels.includes(levelId) ? levelId : 'level0')
  url.searchParams.set('seed', String(seed))
  if (resume) url.searchParams.set('resume', '1')
  else url.searchParams.delete('resume')
  history.replaceState(history.state, '', url.href)
}

export function travelToLevel(levelId: CampaignLevel, seed: number, resume = false) {
  selectCampaignRun(levelId, seed, resume)
  location.reload()
}
