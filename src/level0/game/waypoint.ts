import type { CopyKey } from '../../app/content/i18n'
import type { RunSignal } from '../../shared/run-report'
import { coreCell } from '../world/plan'

export type WaypointPoint = { x: number; z: number }
export type WaypointId = 'exit' | 'voice' | 'screen' | 'radio' | 'crt'

export type Waypoint = WaypointPoint & {
  id: WaypointId
  label: CopyKey
}

export type WaypointState = {
  stage: boolean
  signals: readonly RunSignal[]
  sealed: boolean
  radioOn: boolean
  crtOn: boolean
  voice: WaypointPoint
  screen: WaypointPoint
  radio?: WaypointPoint
  crt?: WaypointPoint
  exit: WaypointPoint
}

/**
 * Pick the next objective and its label from progress alone.
 * Danger or distance never rename the target.
 */
export function resolveWaypoint(state: WaypointState): Waypoint | undefined {
  if (state.stage) return undefined
  if (state.signals.length >= 2) {
    if (!state.sealed) return { id: 'exit', ...state.exit, label: 'objectiveSeal' }
    if (!state.radioOn && state.radio) return { id: 'radio', ...state.radio, label: 'waypointRadio' }
    if (!state.crtOn && state.crt) return { id: 'crt', ...state.crt, label: 'waypointCrt' }
    return { id: 'exit', ...state.exit, label: 'objectiveExit' }
  }
  if (!state.signals.includes('voice')) return { id: 'voice', ...state.voice, label: 'useVoice' }
  if (!state.signals.includes('screen')) return { id: 'screen', ...state.screen, label: 'useSignalTv' }
  return { id: 'exit', ...state.exit, label: 'objectiveExit' }
}

/** The arrow and its label disappear together at the same range threshold. */
export function waypointHiddenByRange(straight: number, cellX: number, cellZ: number) {
  return straight < (coreCell(cellX, cellZ) ? 16 : 8)
}
