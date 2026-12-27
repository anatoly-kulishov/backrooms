export type PresenceKind = 'faceling' | 'smiler' | 'hound'

export type PresenceCue = {
  kind: 'hound'
  cue: 'hunt' | 'lunge' | 'step'
  x: number
  z: number
}

export type PresenceSpot = {
  kind: PresenceKind
  x: number
  z: number
  yaw: number
  key: string
}
