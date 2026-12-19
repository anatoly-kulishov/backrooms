const marks: Record<string, number> = {}

export function mark(name: string) {
  const at = performance.now()
  marks[name] = at
  performance.mark('backrooms:' + name)
  if (new URLSearchParams(location.search).has('telemetry')) {
    console.info('[backrooms]', name, Math.round(at))
  }
  return at
}

export function readyMarks() {
  return { ...marks }
}
