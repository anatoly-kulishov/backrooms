// Supabase Edge Function: validates and stores a finished run.
// Deploy with: supabase functions deploy submit-run

import { createClient } from 'npm:@supabase/supabase-js@2.58.0'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const LEVELS = new Set(['level0', 'level1', 'poolrooms', 'level3'])
const OUTCOMES = new Set(['escaped', 'caught', 'abandoned', 'paused'])
const BADGES = new Set(['unseen', 'explorer', 'observer', 'runner'])
const SIGNALS = new Set(['stop', 'voice', 'screen'])
const EVENTS = new Set([
  'signalStop', 'signalVoice', 'signalScreen',
  'guideStop', 'guideVoice', 'guideScreen', 'guideReturn', 'guidePower',
  'stainClue', 'voiceReady', 'screenHum', 'chaseLost', 'firstCaught',
  'soundAlert', 'soundAttack', 'loopSeal', 'exitReady', 'roomChanged',
  'stageLight', 'stageGate', 'stageLift', 'stageDrain', 'stagePump', 'stageFan',
  'stageLevel1', 'stagePool', 'stageLevel3', 'stageTimeout', 'stageBlocked', 'stageReady',
  'stageCapacity', 'stageSwitchAway',
  'tuneMatched', 'tuneHint',
])

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function finiteNumber(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  if (value < min || value > max) return undefined
  return value
}

function integerNumber(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return undefined
  if (value < min || value > max) return undefined
  return value
}

function stringList(value: unknown, allowed: Set<string>, limit: number): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((item): item is string => typeof item === 'string' && allowed.has(item)))].slice(0, limit)
}

function cleanLog(value: unknown) {
  if (!Array.isArray(value)) return []
  const entries = []
  for (const raw of value.slice(0, 512)) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Record<string, unknown>
    const at = finiteNumber(item.at, 0, 86400)
    if (at === undefined || typeof item.event !== 'string' || !EVENTS.has(item.event)) continue
    const entry: { at: number; event: string; direction?: string; place?: string } = { at, event: item.event }
    if (typeof item.direction === 'string' && ['↑', '→', '↓', '←'].includes(item.direction)) entry.direction = item.direction
    if (typeof item.place === 'string' && ['start', 'north', 'service', 'wing'].includes(item.place)) entry.place = item.place
    entries.push(entry)
  }
  return entries
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return reply({ error: 'method' }, 405)

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return reply({ error: 'unauthorized' }, 401)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) return reply({ error: 'server-config' }, 500)
  const admin = createClient(supabaseUrl, serviceKey)
  const { data: { user }, error: authError } = await admin.auth.getUser(token)
  if (authError || !user) return reply({ error: 'unauthorized' }, 401)

  let body: Record<string, unknown>
  try {
    const parsed = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return reply({ error: 'bad-body' }, 400)
    body = parsed as Record<string, unknown>
  } catch {
    return reply({ error: 'bad-body' }, 400)
  }

  const levelId = typeof body.levelId === 'string' && LEVELS.has(body.levelId) ? body.levelId : undefined
  const outcome = typeof body.outcome === 'string' && OUTCOMES.has(body.outcome) ? body.outcome : undefined
  const difficulty = body.difficulty === 'normal' ? 'normal' : undefined
  const version = integerNumber(body.version, 1, 1_000_000)
  const seed = integerNumber(body.seed, 0, 4_294_967_295)
  const elapsed = finiteNumber(body.elapsed, 0, 86_400)
  if (!levelId || !outcome || !difficulty || version === undefined || seed === undefined || elapsed === undefined) {
    return reply({ error: 'invalid-run' }, 400)
  }
  if (outcome === 'escaped' && elapsed < 3) return reply({ error: 'implausible-time' }, 400)

  const rooms = finiteNumber(body.rooms, 0, 100_000) ?? 0
  const chases = finiteNumber(body.chases, 0, 100_000) ?? 0
  const escapes = finiteNumber(body.escapes, 0, 100_000) ?? 0
  const captures = finiteNumber(body.captures, 0, 100_000) ?? 0
  const events = finiteNumber(body.events, 0, 100_000) ?? 0
  const anomalies = finiteNumber(body.anomalies, 0, 100_000) ?? 0
  const distance = finiteNumber(body.distance, 0, 10_000_000) ?? 0
  const badges = stringList(body.badges, BADGES, 8)
  const signals = stringList(body.signals, SIGNALS, 3)
  const log = cleanLog(body.log)
  const phase = typeof body.phase === 'string' &&
    ['intro', 'explore', 'hunt', 'return', 'rest'].includes(body.phase) ? body.phase : 'explore'
  const stage = body.stage && typeof body.stage === 'object' ? {
    active: stringList((body.stage as Record<string, unknown>).active, new Set(['light', 'gate', 'lift', 'drain', 'pump', 'fan']), 6),
    ready: Boolean((body.stage as Record<string, unknown>).ready),
  } : undefined
  const payload = {
    levelId, signals, sealed: Boolean(body.sealed), radio: Boolean(body.radio), crt: Boolean(body.crt),
    phase, seed, log, stage, version, difficulty, outcome, elapsed, distance, rooms, events,
    anomalies, chases, escapes, captures, badges,
  }

  const { data, error } = await admin.from('backrooms_runs').insert({
    player_id: user.id,
    level_id: levelId,
    generator_version: version,
    seed,
    difficulty,
    outcome,
    elapsed,
    rooms,
    chases,
    escapes,
    captures,
    events,
    anomalies,
    distance,
    badges,
    signals,
    verified: true,
    payload,
  }).select('id').maybeSingle()

  if (error) {
    console.error('submit-run insert failed', error)
    return reply({ error: 'store-failed' }, 500)
  }
  return reply({ id: data?.id ?? null, verified: true }, 201)
})
