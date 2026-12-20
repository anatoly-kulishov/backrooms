import { readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { dressBeing } from '../src/level0/being.ts'

const buf = readFileSync('public/artwork/level0/mannequiny.glb')
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)

const gltf = await new Promise<{ scene: T.Group }>((resolve, reject) => {
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(ab, '', resolve, reject)
})
const model = gltf.scene
const host = new T.Group()
host.add(model)
host.updateMatrixWorld(true)
dressBeing(model)
const p = (name: string) => model.getObjectByName(name)!.getWorldPosition(new T.Vector3())
const y = (name: string) => p(name).y
const delta = (a: string, b: string) => {
  const d = p(b).sub(p(a))
  return { len: +d.length().toFixed(3), x: +d.x.toFixed(3), y: +d.y.toFixed(3), z: +d.z.toFixed(3) }
}
const box = new T.Box3().setFromObject(model)
console.log(JSON.stringify({
  scale: model.scale.x,
  posY: model.position.y,
  head: y('head'),
  pelvis: y('pelvis'),
  handL: y('handl'),
  handR: y('handr'),
  shoulderL: y('upperarml'),
  footL: y('footl'),
  footR: y('footr'),
  boxMin: box.min.y,
  boxMax: box.max.y,
  span: box.max.y - box.min.y,
  upperL: delta('upperarml', 'lowerarml'),
  lowerL: delta('lowerarml', 'handl'),
  upperR: delta('upperarmr', 'lowerarmr'),
  lowerR: delta('lowerarmr', 'handr'),
  thighL: delta('thighl', 'calfl'),
}, null, 2))
