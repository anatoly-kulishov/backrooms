import type { SupabaseClient } from '@supabase/supabase-js'
import { campaignLevels, isCampaignProgress, mergeCampaignState, readCampaignSnapshot, type CampaignCloudState, type CampaignProgress } from './campaign'
import { GENERATOR_VERSION, type CampaignLevel, type RunResult } from '../shared/run-report'

export type CloudStatus = 'disabled' | 'connecting' | 'ready' | 'offline' | 'error'

export type LeaderboardEntry = {
  name: string
  elapsed: number
  seed: number
  createdAt: string
}

const QUEUE_KEY = 'backrooms.cloud.runs.v1'
const STATUS_LABEL = 'cloud'
let client: SupabaseClient | undefined
let clientPromise: Promise<{ client: SupabaseClient; userId: string }> | undefined
let status: CloudStatus = 'disabled'
let statusListeners = new Set<(status: CloudStatus) => void>()
let initPromise: Promise<void> | undefined
let pullStarted = false
let syncing = false
let syncAgain = false
let syncTimer: ReturnType<typeof setTimeout> | undefined
let applyingRemote = false
let bound = false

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
  return cloudConfig() !== undefined
}

export function cloudStatus() {
  return status
}

export function onCloudStatus(listener: (status: CloudStatus) => void) {
  statusListeners.add(listener)
  return () => { statusListeners.delete(listener) }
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
      item.outcome === 'escaped' &&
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

function runKey(run: RunResult) {
  return `${run.version}/${run.levelId}/${run.seed}/${run.elapsed.toFixed(3)}/${run.difficulty}`
}

/** Queue a finished run for the server-side leaderboard submission. */
export function queueRunSubmission(result: RunResult) {
  if (!cloudEnabled() || result.outcome !== 'escaped') return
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
    })
    let { data: { session } } = await supabase.auth.getSession()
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

async function pullCloud(ready: { client: SupabaseClient; userId: string }) {
  const { client: supabase, userId } = ready
  const [stateResult, progressResult, runsResult] = await Promise.all([
    supabase.from('backrooms_campaign_state').select('unlocked, collection').eq('player_id', userId).maybeSingle(),
    supabase.from('backrooms_progress').select('level_id, payload, updated_at').eq('player_id', userId),
    supabase.from('backrooms_runs').select('payload').eq('player_id', userId).eq('outcome', 'escaped').limit(200),
  ])
  if (stateResult.error) throw stateResult.error
  if (progressResult.error) throw progressResult.error
  if (runsResult.error) throw runsResult.error
  const remote: CampaignCloudState = {
    unlocked: stateResult.data?.unlocked,
    collection: stateResult.data?.collection ?? undefined,
    progress: {},
    records: {},
  }
  for (const row of progressResult.data ?? []) {
    const progress = asCloudProgress(row as { level_id: CampaignLevel; payload?: unknown; updated_at?: string })
    if (progress) remote.progress![progress.levelId] = progress
  }
  for (const row of runsResult.data ?? []) {
    const record = asCloudRecord((row as { payload?: unknown }).payload)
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
    display_name: `Guest-${userId.replaceAll('-', '').slice(0, 4)}`,
  }, { onConflict: 'id', ignoreDuplicates: true })
  if (playerResult.error) throw playerResult.error
  const stateResult = await supabase.from('backrooms_campaign_state').upsert({
    player_id: userId,
    unlocked: snapshot.unlocked,
    collection: snapshot.collection,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'player_id' })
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

export async function syncCloud() {
  if (!cloudEnabled()) return false
  if (syncing) {
    syncAgain = true
    return false
  }
  syncing = true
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
    ok = true
  } catch (error) {
    console.warn('Cloud sync unavailable', error)
    setStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error')
  } finally {
    syncing = false
    if (syncAgain) {
      syncAgain = false
      scheduleSync(500)
    }
  }
  return ok
}

export function scheduleSync(delay = 900) {
  if (!cloudEnabled()) return
  if (syncTimer !== undefined) clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    syncTimer = undefined
    void syncCloud()
  }, delay)
}

export function initCloud() {
  if (bound || !cloudEnabled()) return
  bound = true
  if (typeof document !== 'undefined') document.documentElement.dataset[STATUS_LABEL] = status
  window.addEventListener('backrooms:campaign', () => {
    if (!applyingRemote) scheduleSync()
  })
  window.addEventListener('online', () => scheduleSync(400))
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
  if (!pullStarted) await syncCloud()
  const { data, error } = await ready.client
    .from('backrooms_leaderboard_entries')
    .select('display_name, elapsed, seed, created_at')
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
  }))
}
