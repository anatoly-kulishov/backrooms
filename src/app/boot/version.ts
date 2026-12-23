declare const __APP_VERSION__: string | undefined

/** Build-time version from package.json, injected by Vite. */
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'

/** Display label, e.g. `v0.5.0`. */
export const APP_VERSION_LABEL = `v${APP_VERSION}`
