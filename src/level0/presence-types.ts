export type PresenceKind = 'faceling' | 'smiler' | 'hound' | 'skin-stealer'

export type PresenceCue = {
  kind: 'hound' | 'skin-stealer'
  cue: 'hunt' | 'mimic' | 'lunge'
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

