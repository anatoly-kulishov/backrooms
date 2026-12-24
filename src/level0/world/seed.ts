export function edgeKey(ax: number, az: number, bx: number, bz: number) {
  return ax < bx || (ax === bx && az < bz)
    ? `${ax},${az}-${bx},${bz}`
    : `${bx},${bz}-${ax},${az}`
}

export function hashInt(n: number) {
  let x = n | 0
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

/** Small deterministic PRNG shared by per-seed layout choices. */
export function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
