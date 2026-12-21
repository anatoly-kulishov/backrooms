export type RunSignal = 'stop' | 'voice' | 'screen'
export type RunPhase = 'intro' | 'explore' | 'hunt' | 'return' | 'rest'
export type RunBadge = 'unseen' | 'explorer' | 'observer' | 'runner' | 'returned'
export type CampaignLevel = 'level0' | 'level1' | 'level2' | 'poolrooms' | 'level3' | 'level4'
export const GENERATOR_VERSION = 1

export const runLogEvents = [
  'signalStop', 'signalVoice', 'signalScreen',
  'guideStop', 'guideVoice', 'guideScreen', 'guideReturn', 'guidePower',
  'stainClue', 'voiceReady', 'screenHum', 'chaseLost', 'firstCaught',
  'soundAlert', 'soundAttack', 'loopSeal', 'exitReady', 'roomChanged',
  'stageLight', 'stageGate', 'stageLift', 'stageDrain', 'stagePump', 'stageFan', 'stageValve', 'stageExhaust',
  'stageLevel1', 'stageLevel2', 'stagePool', 'stageLevel3', 'stageLevel4', 'stageTimeout', 'stageBlocked', 'stageReady',
  'stageCapacity', 'stageSwitchAway',
  'tuneMatched', 'tuneHint',
  'loreAsync', 'loreMeg', 'loreDiary', 'loreTape', 'loreAlmond',
] as const

export type RunLogEvent = typeof runLogEvents[number]

export const loreEntries = ['async-log', 'meg-notice', 'diary', 'vhs-tape', 'almond-water'] as const
export type LoreEntryId = typeof loreEntries[number]
export const loreLogEvents: Record<LoreEntryId, RunLogEvent> = {
  'async-log': 'loreAsync',
  'meg-notice': 'loreMeg',
  'diary': 'loreDiary',
  'vhs-tape': 'loreTape',
  'almond-water': 'loreAlmond',
}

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
  lore?: LoreEntryId[]
  survival?: boolean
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
  /** True when the player took the white door back to reality instead of the blue tape door. */
  realExit?: boolean
  /** Endless procedural run: separate best time, no campaign records or progression. */
  survival?: boolean
}
