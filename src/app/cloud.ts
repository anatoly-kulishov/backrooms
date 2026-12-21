import type { SupabaseClient } from '@supabase/supabase-js'
import { campaignLevels, isCampaignProgress, mergeCampaignState, readCampaignSnapshot, type CampaignCloudState, type CampaignProgress } from './campaign'
import { GENERATOR_VERSION, type CampaignLevel, type RunResult } from '../shared/run-report'
import { currentPlatformId, platformSupportsCloud } from './platform-config'

export type CloudStatus = 'disabled' | 'connecting' | 'ready' | 'offline' | 'error'
export type CloudDisplayState = CloudStatus | 'unsaved' | 'pending'

export type LeaderboardEntry = {
  name: string
  elapsed: number
  seed: number
  createdAt: string
  playerId: string
  badges: string[]
  you: boolean
}

export type PlayerStats = {
  runs: number
  wins: number
  best: Partial<Record<CampaignLevel, number>>
}

const OUTCOMES = new Set(['escaped', 'caught', 'abandoned', 'paused'])
const NAME_KEY = 'backrooms.playerName.v1'

const QUEUE_KEY = 'backrooms.cloud.runs.v1'
const STATUS_LABEL = 'cloud'
/** Abort stalled Supabase requests so blocked or slow networks never hold the game. */
export const CLOUD_REQUEST_TIMEOUT_MS = 6000
/** Background retries stop after this many attempts until the network returns or the player retries. */
export const CLOUD_AUTO_RETRIES = 2
const RETRY_BASE_MS = 15_000
const RETRY_MAX_MS = 30_000
let client: SupabaseClient | undefined
let clientPromise: Promise<{ client: SupabaseClient; userId: string }> | undefined
let status: CloudStatus = 'disabled'
let statusListeners = new Set<(status: CloudStatus) => void>()
let pendingListeners = new Set<(pending: boolean) => void>()
let pendingKnown = false
let initPromise: Promise<void> | undefined
let pullStarted = false
let syncing = false
let syncAgain = false
let syncTimer: ReturnType<typeof setTimeout> | undefined
let retryDelay = 0
let retryAt = 0
let autoRetries = 0
let retryStopped = false
let applyingRemote = false
let bound = false

export function cloudAutoRetryDelay(attempt: number) {
  return Math.min(RETRY_BASE_MS * 2 ** Math.max(0, attempt), RETRY_MAX_MS)
}

export function createTimedFetch(baseFetch: typeof fetch, timeoutMs = CLOUD_REQUEST_TIMEOUT_MS): typeof fetch {
  return (input, init) => {
    const controller = new AbortController()
    const external = init?.signal
    let timedOut = false
    const abortFromCaller = () => controller.abort(external?.reason)
    if (external) {
      if (external.aborted) controller.abort(external.reason)
      else external.addEventListener('abort', abortFromCaller, { once: true })
    }
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
    return baseFetch(input, { ...init, signal: controller.signal })
      .catch(error => {
        if (timedOut) throw new Error('Cloud request timed out')
        throw error
      })
      .finally(() => {
        clearTimeout(timer)
        external?.removeEventListener('abort', abortFromCaller)
      })
  }
}

export function parseSupabaseConfig(url?: string, key?: string) {
  const trimmedUrl = (url ?? '').trim().replace(/\/+$/, '')
  const trimmedKey = (key ?? '').trim()
  if (!/^https:\/\/[a-z0-9.-]+\.supabase\.co$/i.test(trimmedUrl) || !trimmedKey) return undefined
  return { url: trimmedUrl, key: trimmedKey }
}

export function cloudConfig() {
  const env = (import.meta.env ?? {}) as Record<string, string | undefined>
  return parseSupabaseConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY)
}

export function cloudEnabled() {
  const platform = currentPlatformId()
  return platformSupportsCloud(platform) && cloudConfig() !== undefined
}

function storedPlayerName() {
  try {
    return (localStorage.getItem(NAME_KEY) ?? '').trim().replace(/\s+/g, ' ').slice(0, 24)
  } catch {
    return ''
  }
}

function storePlayerName(name: string) {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 24)
  try {
    if (clean) localStorage.setItem(NAME_KEY, clean)
    else localStorage.removeItem(NAME_KEY)
  } catch { /* Optional storage. */ }
  return clean
}

function guestName(userId: string) {
  return `Guest-${userId.replaceAll('-', '').slice(0, 4)}`
}

export function playerName() {
  return storedPlayerName()
}

export function setPlayerName(name: string) {
  const clean = storePlayerName(name)
  if (cloudEnabled()) scheduleSync(300)
  return clean
}

export function cloudStatus() {
  return status
}

export function onCloudStatus(listener: (status: CloudStatus) => void) {
  statusListeners.add(listener)
  return () => { statusListeners.delete(listener) }
}

/** True while a debounce timer or an active sync still owes the server a write. */
export function cloudPending() {
  return syncTimer !== undefined || syncing || syncAgain
}

export function onCloudPending(listener: (pending: boolean) => void) {
  pendingListeners.add(listener)
  return () => { pendingListeners.delete(listener) }
}

function notifyPending() {
  const pending = cloudPending()
  if (pending === pendingKnown) return
  pendingKnown = pending
  for (const listener of pendingListeners) listener(pending)
}

export function cloudDisplayState(
  state: CloudStatus,
  enabled: boolean,
  dirty: boolean,
  pending: boolean,
): CloudDisplayState {
  if (!enabled || state === 'disabled') return 'disabled'
  if (state === 'connecting' || state === 'offline' || state === 'error') return state
  if (dirty) return 'unsaved'
  if (pending) return 'pending'
  return state
}

function setStatus(next: CloudStatus) {
  if (status === next) return
  status = next
  if (typeof document !== 'undefined') {
    document.documentElement.dataset[STATUS_LABEL] = next
  }
  for (const listener of statusListeners) listener(next)
}

function readQueue(): RunResult[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY)
    const value = raw ? JSON.parse(raw) : []
    if (!Array.isArray(value)) return []
    return value.filter((item): item is RunResult =>
      item && typeof item === 'object' &&
      OUTCOMES.has(item.outcome) &&
      campaignLevels.includes(item.levelId) &&
      item.version === GENERATOR_VERSION &&
      typeof item.elapsed === 'number' && Number.isFinite(item.elapsed) && item.elapsed >= 0)
  } catch {
    return []
  }
}

function writeQueue(queue: RunResult[]) {
  try {
    if (queue.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(queue))
    else localStorage.removeItem(QUEUE_KEY)
  } catch { /* Keep the in-memory flow working without storage. */ }
}

/** Drop pending run uploads that belong to progress the player just reset. */
export function clearCloudQueue() {
  writeQueue([])
}

function runKey(run: RunResult) {
  return `${run.version}/${run.levelId}/${run.seed}/${run.elapsed.toFixed(3)}/${run.difficulty}`
}

/** Queue a finished run for the server-side history and leaderboard. */
export function queueRunSubmission(result: RunResult) {
  if (!cloudEnabled() || !OUTCOMES.has(result.outcome)) return
  const queue = readQueue()
  const key = runKey(result)
  if (queue.some(item => runKey(item) === key) || queue.length >= 32) return
  queue.push(result)
  writeQueue(queue)
  scheduleSync(1200)
}

async function ensureClient() {
  const config = cloudConfig()
  if (!config) return undefined
  if (client && clientPromise) {
    const ready = await clientPromise.catch(() => undefined)
    return ready
  }
  setStatus('connecting')
  clientPromise = (async () => {
    const { createClient } = await import('@supabase/supabase-js')
    const supabase = createClient(config.url, config.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      global: { fetch: createTimedFetch((input, init) => fetch(input, init)) },
    })
    let { data: { session } } = await supabase.auth.getSession()
    if (session) {
      const { data: verified, error: verifyError } = await supabase.auth.getUser()
      if (verifyError || !verified.user) {
        const status = verifyError ? Number((verifyError as { status?: number }).status ?? 0) : 0
        // Network and server failures are not a stale session: keep it and retry later.
        if (verifyError && (!status || status === 429 || status >= 500)) throw verifyError
        try { await supabase.auth.signOut({ scope: 'local' }) } catch { /* Ignore stale local sessions. */ }
        session = null
      }
    }
    if (!session) {
      const { data, error } = await supabase.auth.signInAnonymously()
      if (error || !data.session) throw error ?? new Error('Anonymous sign-in failed')
      session = data.session
    }
    client = supabase
    return { client: supabase, userId: session.user.id }
  })()
  try {
    return await clientPromise
  } catch (error) {
    clientPromise = undefined
    throw error
  }
}

function asCloudProgress(row: {
  level_id: CampaignLevel
  payload?: unknown
  updated_at?: string
}): CampaignProgress | undefined {
  if (!row.payload || typeof row.payload !== 'object') return undefined
  const payload = row.payload as CampaignProgress
  if (!isCampaignProgress(payload, row.level_id)) return undefined
  const stamp = row.updated_at ? Date.parse(row.updated_at) : NaN
  return Number.isFinite(stamp) ? { ...payload, updatedAt: Math.max(payload.updatedAt ?? 0, stamp) } : payload
}

function asCloudRecord(payload: unknown): RunResult | undefined {
  if (!payload || typeof payload !== 'object') return undefined
  const value = payload as Partial<RunResult>
  if (value.outcome !== 'escaped' || !campaignLevels.includes(value.levelId as CampaignLevel) ||
      value.version !== GENERATOR_VERSION || value.difficulty !== 'normal' ||
      typeof value.seed !== 'number' || !Number.isSafeInteger(value.seed) ||
      typeof value.elapsed !== 'number' || !Number.isFinite(value.elapsed) || value.elapsed < 0) return undefined
  return value as RunResult
}

/** PostgREST reports an unknown column as 42703 or PGRST204 depending on path. */
export function missingResetColumn(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false
  if (error.code === '42703' || error.code === 'PGRST204') return true
  return Boolean(error.message && /reset_at/i.test(error.message) && /column|schema cache/i.test(error.message))
}

async function pullCloud(ready: { client: SupabaseClient; userId: string }) {
  const { client: supabase, userId } = ready
  const [stateQuery, progressResult, runsResult, playerResult] = await Promise.all([
    supabase.from('backrooms_campaign_state').select('unlocked, collection, reset_at').eq('player_id', userId).maybeSingle(),
    supabase.from('backrooms_progress').select('level_id, payload, updated_at').eq('player_id', userId),
    supabase.from('backrooms_runs').select('payload, created_at').eq('player_id', userId).eq('outcome', 'escaped').limit(200),
    supabase.from('backrooms_players').select('display_name').eq('id', userId).maybeSingle(),
  ])
  let stateResult = stateQuery
  if (missingResetColumn(stateResult.error)) {
    // Older deployments have no reset_at column yet; progress still works without it.
    stateResult = await supabase.from('backrooms_campaign_state')
      .select('unlocked, collection').eq('player_id', userId).maybeSingle()
  }
  if (stateResult.error) throw stateResult.error
  if (progressResult.error) throw progressResult.error
  if (runsResult.error) throw runsResult.error
  if (playerResult.error) throw playerResult.error
  const remoteName = typeof playerResult.data?.display_name === 'string' ? playerResult.data.display_name.trim() : ''
  const localName = storedPlayerName()
  if (remoteName && (!localName || localName.startsWith('Guest-')) && !remoteName.startsWith('Guest-')) {
    storePlayerName(remoteName)
  }
  const state = stateResult.data as {
    unlocked?: number
    collection?: CampaignCloudState['collection']
    reset_at?: string | null
  } | null
  const remoteReset = state?.reset_at ? Date.parse(state.reset_at) : NaN
  const resetAt = Number.isFinite(remoteReset) && remoteReset >= 0 ? remoteReset : undefined
  const remote: CampaignCloudState = {
    unlocked: state?.unlocked,
    collection: state?.collection ?? undefined,
    progress: {},
    records: {},
    ...(resetAt !== undefined ? { resetAt } : {}),
  }
  for (const row of progressResult.data ?? []) {
    const progress = asCloudProgress(row as { level_id: CampaignLevel; payload?: unknown; updated_at?: string })
    if (!progress || (resetAt !== undefined && (progress.updatedAt ?? 0) <= resetAt)) continue
    remote.progress![progress.levelId] = progress
  }
  for (const row of runsResult.data ?? []) {
    const runRow = row as { payload?: unknown; created_at?: string }
    const createdAt = runRow.created_at ? Date.parse(runRow.created_at) : NaN
    if (resetAt !== undefined && Number.isFinite(createdAt) && createdAt <= resetAt) continue
    const record = asCloudRecord(runRow.payload)
    if (!record) continue
    const key = `${record.version}/${record.levelId}/${record.difficulty}`
    const existing = remote.records![key]
    if (!existing || record.elapsed < existing.elapsed) remote.records![key] = record
  }
  applyingRemote = true
  try {
    mergeCampaignState(remote)
  } finally {
    applyingRemote = false
  }
}

async function pushCloud(ready: { client: SupabaseClient; userId: string }) {
  const { client: supabase, userId } = ready
  const snapshot = readCampaignSnapshot()
  const playerResult = await supabase.from('backrooms_players').upsert({
    id: userId,
    display_name: storedPlayerName() || guestName(userId),
  }, { onConflict: 'id' })
  if (playerResult.error) throw playerResult.error
  const stateRow = {
    player_id: userId,
    unlocked: snapshot.unlocked,
    collection: snapshot.collection,
    updated_at: new Date().toISOString(),
  }
  let stateResult = await supabase.from('backrooms_campaign_state').upsert({
    ...stateRow,
    reset_at: snapshot.resetAt ? new Date(snapshot.resetAt).toISOString() : null,
  }, { onConflict: 'player_id' })
  if (missingResetColumn(stateResult.error)) {
    stateResult = await supabase.from('backrooms_campaign_state').upsert(stateRow, { onConflict: 'player_id' })
  }
  if (stateResult.error) throw stateResult.error

  const levels = campaignLevels.filter(level => snapshot.progress[level])
  const rows = levels.map(level => {
    const progress = snapshot.progress[level]!
    return {
      player_id: userId,
      level_id: level,
      generator_version: progress.version,
      seed: progress.seed,
      checkpoint: progress.checkpoint,
      elapsed: progress.elapsed,
      payload: progress,
      updated_at: new Date(progress.updatedAt ?? Date.now()).toISOString(),
    }
  })
  if (rows.length) {
    const progressResult = await supabase.from('backrooms_progress').upsert(rows, { onConflict: 'player_id,level_id' })
    if (progressResult.error) throw progressResult.error
  }
  let cleanup = supabase.from('backrooms_progress').delete().eq('player_id', userId)
  if (levels.length) cleanup = cleanup.not('level_id', 'in', `(${levels.join(',')})`)
  const cleanupResult = await cleanup
  if (cleanupResult.error) throw cleanupResult.error
}

async function flushQueue(ready: { client: SupabaseClient; userId: string }) {
  const queue = readQueue()
  if (!queue.length) return
  const remaining: RunResult[] = []
  for (let index = 0; index < queue.length; index++) {
    const run = queue[index]
    const { error } = await ready.client.functions.invoke('submit-run', { body: run })
    if (error) {
      remaining.push(...queue.slice(index))
      break
    }
  }
  if (remaining.length !== queue.length) writeQueue(remaining)
}

function resetRetry() {
  retryDelay = 0
  retryAt = 0
  autoRetries = 0
  retryStopped = false
}

export async function syncCloud(force = false) {
  if (!cloudEnabled()) return false
  if (force) resetRetry()
  if (!force && (retryStopped || Date.now() < retryAt)) return false
  if (syncing) {
    syncAgain = true
    return false
  }
  syncing = true
  notifyPending()
  let ok = false
  try {
    const ready = await ensureClient()
    if (!ready) return false
    if (!pullStarted) {
      await pullCloud(ready)
      pullStarted = true
    }
    await pushCloud(ready)
    await flushQueue(ready)
    setStatus('ready')
    resetRetry()
    ok = true
  } catch (error) {
    console.warn('Cloud sync unavailable', error)
    setStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error')
    if (autoRetries < CLOUD_AUTO_RETRIES) {
      retryDelay = cloudAutoRetryDelay(autoRetries)
      autoRetries++
      retryAt = Date.now() + retryDelay
      scheduleSync(retryDelay)
    } else {
      retryStopped = true
      retryAt = 0
      if (syncTimer !== undefined) {
        clearTimeout(syncTimer)
        syncTimer = undefined
      }
    }
  } finally {
    syncing = false
    if (syncAgain) {
      syncAgain = false
      if (!retryStopped) scheduleSync(500)
    }
    notifyPending()
  }
  return ok
}

export function scheduleSync(delay = 900) {
  if (!cloudEnabled() || retryStopped) return
  if (retryAt > Date.now()) delay = Math.max(delay, retryAt - Date.now() + 25)
  if (syncTimer !== undefined) clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    syncTimer = undefined
    void syncCloud()
  }, delay)
  notifyPending()
}

export function initCloud() {
  if (bound || !cloudEnabled()) return
  bound = true
  if (typeof document !== 'undefined') document.documentElement.dataset[STATUS_LABEL] = status
  window.addEventListener('backrooms:campaign', () => {
    if (!applyingRemote) scheduleSync()
  })
  window.addEventListener('online', () => {
    resetRetry()
    scheduleSync(400)
  })
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setStatus('offline')
    return
  }
  initPromise = syncCloud().then(() => undefined)
}

export function cloudInit() {
  return initPromise
}

export async function fetchLeaderboard(levelId: CampaignLevel): Promise<LeaderboardEntry[]> {
  if (!cloudEnabled()) throw new Error('Cloud is not configured')
  const ready = await ensureClient()
  if (!ready) throw new Error('Cloud is not configured')
  const { data, error } = await ready.client
    .from('backrooms_leaderboard_entries')
    .select('player_id, display_name, elapsed, seed, created_at, badges')
    .eq('level_id', levelId)
    .eq('generator_version', GENERATOR_VERSION)
    .eq('difficulty', 'normal')
    .order('elapsed', { ascending: true })
    .limit(10)
  if (error) throw error
  setStatus('ready')
  return (data ?? []).map(row => ({
    name: typeof row.display_name === 'string' && row.display_name.trim() ? row.display_name.trim() : 'Anonymous',
    elapsed: Number(row.elapsed),
    seed: Number(row.seed),
    createdAt: String(row.created_at ?? ''),
    playerId: String(row.player_id ?? ''),
    badges: Array.isArray(row.badges) ? row.badges.filter((badge): badge is string => typeof badge === 'string') : [],
    you: row.player_id === ready.userId,
  }))
}

export async function fetchPlayerStats(): Promise<PlayerStats> {
  if (!cloudEnabled()) return { runs: 0, wins: 0, best: {} }
  const ready = await ensureClient()
  if (!ready) return { runs: 0, wins: 0, best: {} }
  const { data, error } = await ready.client
    .from('backrooms_runs')
    .select('level_id, outcome, elapsed')
    .eq('player_id', ready.userId)
    .limit(1000)
  if (error) throw error
  const best: Partial<Record<CampaignLevel, number>> = {}
  let runs = 0
  let wins = 0
  for (const row of data ?? []) {
    runs++
    if (row.outcome !== 'escaped') continue
    wins++
    if (!campaignLevels.includes(row.level_id as CampaignLevel)) continue
    const level = row.level_id as CampaignLevel
    const elapsed = Number(row.elapsed)
    if (Number.isFinite(elapsed) && (best[level] === undefined || elapsed < best[level]!)) best[level] = elapsed
  }
  setStatus('ready')
  return { runs, wins, best }
}
