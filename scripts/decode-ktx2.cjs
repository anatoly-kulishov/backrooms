// Decode a .ktx2 texture to raw RGBA bytes using the bundled Basis transcoder.
// Usage: node scripts/decode-ktx2.cjs input.ktx2 output.rgba
const { readFileSync, writeFileSync } = require('node:fs')
const { resolve } = require('node:path')
const vm = require('node:vm')

const root = resolve(__dirname, '..')
const jsPath = resolve(root, 'public/basis/basis_transcoder.js')
const wasmPath = resolve(root, 'public/basis/basis_transcoder.wasm')
const code = readFileSync(jsPath, 'utf8')
const sandbox = { console, setTimeout, clearTimeout, WebAssembly, URL }
vm.createContext(sandbox)
vm.runInContext(`${code}\n;this.__Basis = BASIS;`, sandbox)

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('Usage: node scripts/decode-ktx2.cjs input.ktx2 output.rgba')
  process.exit(1)
}

sandbox.__Basis({ wasmBinary: readFileSync(wasmPath) }).then((mod) => {
  mod.initializeBasis()
  const file = new mod.KTX2File(new Uint8Array(readFileSync(input)))
  if (!file.isValid()) throw new Error(`Invalid KTX2: ${input}`)
  if (!file.startTranscoding()) throw new Error(`Transcode start failed: ${input}`)
  const size = file.getImageTranscodedSizeInBytes(0, 0, 0, 13)
  const dst = new Uint8Array(size)
  if (!file.transcodeImage(dst, 0, 0, 0, 13, 0, -1, -1)) {
    throw new Error(`Transcode failed: ${input}`)
  }
  file.close()
  file.delete()
  writeFileSync(output, Buffer.from(dst))
}).catch((error) => {
  console.error(error)
  process.exit(1)
})
