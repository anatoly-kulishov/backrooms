const FRAME_WINDOW = 120

export type RenderMetrics = {
  calls: number
  triangles: number
  contextLost: number
  contextRestored: number
  glErrors: number
}

export type LoadedMetrics = {
  chunks: number
  furniture: number
  furnitureFull: number
  furnitureLod: number
  lamps: number
  solids: number
  standees: number
}

export type Level0MetricsSnapshot = {
  frame: {
    lastMs: number
    avgMs: number
    p95Ms: number
    samples: number
  }
  stream: {
    lastBuildMs: number
    maxBuildMs: number
    builds: number
    lastFurnitureMs: number
    maxFurnitureMs: number
    furnitureUpdates: number
    lastLampMs: number
    maxLampMs: number
    lampUpdates: number
  }
  nav: {
    lastMs: number
    maxMs: number
    samples: number
  }
  render: RenderMetrics
  loaded: LoadedMetrics
}

/** Lightweight runtime sampling for frame, streaming and navigation cost. */
export class Level0Metrics {
  private frames: number[] = []
  private frameIndex = 0
  private lastFrameMs = 0
  private lastBuildMs = 0
  private maxBuildMs = 0
  private builds = 0
  private lastFurnitureMs = 0
  private maxFurnitureMs = 0
  private furnitureUpdates = 0
  private lastLampMs = 0
  private maxLampMs = 0
  private lampUpdates = 0
  private lastNavMs = 0
  private maxNavMs = 0
  private navSamples = 0
  private render: RenderMetrics = { calls: 0, triangles: 0, contextLost: 0, contextRestored: 0, glErrors: 0 }
  private loaded: LoadedMetrics = {
    chunks: 0,
    furniture: 0,
    furnitureFull: 0,
    furnitureLod: 0,
    lamps: 0,
    solids: 0,
    standees: 0,
  }

  recordFrame(ms: number, render?: Pick<RenderMetrics, 'calls' | 'triangles'>) {
    this.lastFrameMs = ms
    if (this.frames.length < FRAME_WINDOW) this.frames.push(ms)
    else {
      this.frames[this.frameIndex] = ms
      this.frameIndex = (this.frameIndex + 1) % FRAME_WINDOW
    }
    if (render) this.render = { ...this.render, calls: render.calls, triangles: render.triangles }
  }

  recordContextLost() {
    this.render.contextLost++
  }

  recordContextRestored() {
    this.render.contextRestored++
  }

  recordGlErrors(count: number) {
    if (Number.isFinite(count) && count > 0) this.render.glErrors += count
  }

  recordChunkBuild(ms: number) {
    this.lastBuildMs = ms
    this.maxBuildMs = Math.max(this.maxBuildMs, ms)
    this.builds++
  }

  recordFurnitureUpdate(ms: number) {
    this.lastFurnitureMs = ms
    this.maxFurnitureMs = Math.max(this.maxFurnitureMs, ms)
    this.furnitureUpdates++
  }

  recordLampUpdate(ms: number) {
    this.lastLampMs = ms
    this.maxLampMs = Math.max(this.maxLampMs, ms)
    this.lampUpdates++
  }

  recordNav(ms: number) {
    this.lastNavMs = ms
    this.maxNavMs = Math.max(this.maxNavMs, ms)
    this.navSamples++
  }

  setLoaded(loaded: LoadedMetrics) {
    this.loaded = { ...loaded }
  }

  snapshot(): Level0MetricsSnapshot {
    const sorted = [...this.frames].sort((a, b) => a - b)
    const avg = sorted.length ? sorted.reduce((sum, ms) => sum + ms, 0) / sorted.length : 0
    const p95 = sorted.length
      ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
      : 0
    return {
      frame: {
        lastMs: this.lastFrameMs,
        avgMs: avg,
        p95Ms: p95,
        samples: sorted.length,
      },
      stream: {
        lastBuildMs: this.lastBuildMs,
        maxBuildMs: this.maxBuildMs,
        builds: this.builds,
        lastFurnitureMs: this.lastFurnitureMs,
        maxFurnitureMs: this.maxFurnitureMs,
        furnitureUpdates: this.furnitureUpdates,
        lastLampMs: this.lastLampMs,
        maxLampMs: this.maxLampMs,
        lampUpdates: this.lampUpdates,
      },
      nav: {
        lastMs: this.lastNavMs,
        maxMs: this.maxNavMs,
        samples: this.navSamples,
      },
      render: { ...this.render },
      loaded: { ...this.loaded },
    }
  }
}

export function createLevel0Metrics() {
  return new Level0Metrics()
}
