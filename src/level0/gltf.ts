import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

/** Shared loader for meshopt-compressed and quantized GLB models. */
export function createGltfLoader() {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
}

export { MeshoptDecoder }
