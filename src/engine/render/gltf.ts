import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

/** Shared loader for meshopt-compressed and quantized GLB models. */
export function createGltfLoader() {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
}

let sharedLoader: GLTFLoader | undefined

/** One decoder and parser cache for every model call site in the page. */
export function gltfLoader() {
  sharedLoader ??= createGltfLoader()
  return sharedLoader
}

export { MeshoptDecoder }
