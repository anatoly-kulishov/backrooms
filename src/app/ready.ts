export function mark(name: string) {
  const at = performance.now()
  performance.mark('backrooms:' + name)
  if (new URLSearchParams(location.search).has('telemetry')) {
    console.info('[backrooms]', name, Math.round(at))
  }
  return at
}
