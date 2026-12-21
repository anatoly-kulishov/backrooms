/** Local, privacy-friendly Core Web Vitals samples for field diagnostics. */
export type WebVitalsSnapshot = {
  lcpMs: number
  cls: number
  inpMs: number
  interactions: number
  longTasks: number
  maxLongTaskMs: number
}

export type VitalEntry = {
  entryType?: string
  name?: string
  startTime?: number
  value?: number
  duration?: number
  hadRecentInput?: boolean
  interactionId?: number
}

const EMPTY: WebVitalsSnapshot = {
  lcpMs: 0,
  cls: 0,
  inpMs: 0,
  interactions: 0,
  longTasks: 0,
  maxLongTaskMs: 0,
}

export class WebVitalsCollector {
  private lcpMs = 0
  private cls = 0
  private inpMs = 0
  private interactions = 0
  private longTasks = 0
  private maxLongTaskMs = 0

  record(entry: VitalEntry) {
    const type = entry.entryType
    if (type === 'largest-contentful-paint') {
      if (Number.isFinite(entry.startTime)) this.lcpMs = Math.max(this.lcpMs, entry.startTime!)
      return
    }
    if (type === 'layout-shift') {
      if (!entry.hadRecentInput && Number.isFinite(entry.value)) this.cls += Math.max(0, entry.value!)
      return
    }
    if (type === 'event') {
      if (entry.interactionId === undefined || !Number.isFinite(entry.duration)) return
      this.interactions++
      this.inpMs = Math.max(this.inpMs, entry.duration!)
      return
    }
    if (type === 'longtask' && Number.isFinite(entry.duration)) {
      this.longTasks++
      this.maxLongTaskMs = Math.max(this.maxLongTaskMs, entry.duration!)
    }
  }

  snapshot(): WebVitalsSnapshot {
    return {
      lcpMs: Math.round(this.lcpMs),
      cls: Math.round(this.cls * 1000) / 1000,
      inpMs: Math.round(this.inpMs),
      interactions: this.interactions,
      longTasks: this.longTasks,
      maxLongTaskMs: Math.round(this.maxLongTaskMs),
    }
  }
}

/** Attach PerformanceObserver collectors where the browser supports them. */
export function startWebVitals() {
  const collector = new WebVitalsCollector()
  if (typeof PerformanceObserver !== 'function') return collector
  const supported = PerformanceObserver.supportedEntryTypes ?? []
  const observe = (type: string, options: Record<string, unknown> = {}) => {
    if (supported.length && !supported.includes(type)) return
    try {
      const observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) collector.record(entry as VitalEntry)
      })
      observer.observe({ type, buffered: true, ...options } as PerformanceObserverInit)
    } catch {
      /* Unsupported entry type or browser policy. */
    }
  }
  observe('largest-contentful-paint')
  observe('layout-shift')
  observe('event', { durationThreshold: 40 })
  observe('longtask')
  return collector
}

export function emptyWebVitals(): WebVitalsSnapshot {
  return { ...EMPTY }
}

export function webVitalsSnapshot(collector?: WebVitalsCollector) {
  return collector ? collector.snapshot() : emptyWebVitals()
}
