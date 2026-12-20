export type RunSignal = 'stop' | 'voice' | 'screen'
export type RunPhase = 'intro' | 'explore' | 'hunt' | 'return' | 'rest'
export type RunBadge = 'unseen' | 'explorer' | 'observer' | 'runner'
export type CampaignLevel = 'level0' | 'level1' | 'poolrooms' | 'level3'
export const GENERATOR_VERSION = 1

export const runLogEvents = [
  'signalStop', 'signalVoice', 'signalScreen',
  'guideStop', 'guideVoice', 'guideScreen', 'guideReturn', 'guidePower',
  'stainClue', 'voiceReady', 'screenHum', 'chaseLost', 'firstCaught',
  'soundAlert', 'soundAttack', 'loopSeal', 'exitReady', 'roomChanged',
  'stageLight', 'stageGate', 'stageLift', 'stageDrain', 'stagePump', 'stageFan',
  'stageLevel1', 'stagePool', 'stageLevel3', 'stageTimeout', 'stageBlocked', 'stageReady',
  'stageCapacity', 'stageSwitchAway',
  'tuneMatched', 'tuneHint',
] as const

export type RunLogEvent = typeof runLogEvents[number]

export type RunLogEntry = {
  at: number
  event: RunLogEvent
  direction?: '↑' | '→' | '↓' | '←'
  place?: 'start' | 'north' | 'service' | 'wing'
}

export type RunHUD = {
  levelId: CampaignLevel
  signals: RunSignal[]
  sealed: boolean
  radio: boolean
  crt: boolean
  phase: RunPhase
  seed: number
  log: RunLogEntry[]
  stage?: { active: string[]; seconds?: number; ready?: boolean }
}

export type RunResult = RunHUD & {
  version: number
  difficulty: 'normal'
  outcome: 'escaped' | 'caught' | 'abandoned' | 'paused'
  elapsed: number
  distance: number
  rooms: number
  events: number
  anomalies: number
  chases: number
  escapes: number
  captures: number
  badges: RunBadge[]
}
