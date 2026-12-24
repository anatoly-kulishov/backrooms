import { z } from 'zod'
import { GENERATOR_VERSION, loreEntries, runLogEvents } from '../../shared/run-report'
import { campaignLevels } from './level-registry'

const seedSchema = z.number().refine(Number.isSafeInteger, 'seed must be a safe integer').min(0).max(0xffff_ffff)
const nonNegativeNumber = z.number().finite().min(0)
const count = nonNegativeNumber.optional()
const directionSchema = z.enum(['↑', '→', '↓', '←'])
const placeSchema = z.enum(['start', 'north', 'service', 'wing'])
const levelSchema = z.enum(campaignLevels as [string, ...string[]])

const currentRunEvents: ReadonlySet<string> = new Set(runLogEvents)
// Older saves may still carry retired depot events; they are dropped on read.
const savedRunLog = z.array(z.object({
  at: nonNegativeNumber,
  event: z.enum([...runLogEvents, 'stageLevel1', 'stageReady', 'stageLight', 'stageGate', 'stageLift', 'stageCapacity', 'stageBlocked']),
  direction: directionSchema.optional(),
  place: placeSchema.optional(),
})).transform(entries => entries.filter(
  (entry): entry is Omit<typeof entry, 'event'> & { event: typeof runLogEvents[number] } => currentRunEvents.has(entry.event),
))

/** Shared schema for local checkpoints and cloud progress rows. */
export const campaignProgressSchema = z.object({
  levelId: levelSchema,
  version: z.literal(GENERATOR_VERSION),
  seed: seedSchema,
  checkpoint: z.string(),
  elapsed: nonNegativeNumber,
  switches: z.array(z.string()).optional(),
  state: z.array(z.number().finite()).optional(),
  signals: z.array(z.enum(['stop', 'voice', 'screen'])).optional(),
  lore: z.array(z.enum(loreEntries as unknown as [string, ...string[]])).optional(),
  radio: z.boolean().optional(),
  crt: z.boolean().optional(),
  sealed: z.boolean().optional(),
  captures: count,
  chases: count,
  escapes: count,
  events: count,
  anomalies: count,
  distance: count,
  rooms: z.array(z.string()).optional(),
  log: savedRunLog.optional(),
  changes: z.array(z.tuple([
    z.number().refine(Number.isSafeInteger, 'cell x must be a safe integer'),
    z.number().refine(Number.isSafeInteger, 'cell z must be a safe integer'),
    z.boolean(),
  ])).optional(),
  updatedAt: nonNegativeNumber.optional(),
})

/** Cloud leaderboard rows accept extra display columns but must carry a valid result core. */
export const cloudRecordSchema = z.object({
  outcome: z.literal('escaped'),
  levelId: z.enum(campaignLevels as [string, ...string[]]),
  version: z.literal(GENERATOR_VERSION),
  difficulty: z.literal('normal'),
  seed: seedSchema,
  elapsed: nonNegativeNumber,
}).passthrough()

/** Bump when the stored campaign envelope changes shape; missing means schema 1. */
export const SAVE_SCHEMA_VERSION = 2

/** Envelope shared by localStorage, Supabase sync and platform storage. */
export const campaignDataSchema = z.object({
  version: z.literal(1),
  schemaVersion: z.number().int().min(1).max(SAVE_SCHEMA_VERSION).optional(),
  order: z.number().int().optional(),
  // Old saves may have unlocked all six locations. The reader caps this to the current campaign.
  unlocked: z.number().int().min(0).max(5),
  progress: z.record(z.string(), z.unknown()),
  records: z.record(z.string(), z.unknown()),
  collection: z.record(z.string(), z.unknown()).optional(),
  resetAt: nonNegativeNumber.optional(),
}).passthrough()
