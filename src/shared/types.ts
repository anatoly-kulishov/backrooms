// Axis-aligned solids in meters. The garage opens toward +Z.
export type Solid = [
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  finish: string,
]

export type Room = 'garage' | 'lab' | 'level0'

export type Point = { x: number; y: number; z: number }
