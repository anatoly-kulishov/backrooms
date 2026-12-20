import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

/**
 * High-profile post chain: subtle bloom on lamps, CRTs and emissive props,
 * with tone mapping moved into OutputPass so the final image keeps ACES.
 */
export function createPostFX(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
) {
  const composer = new EffectComposer(renderer)
  composer.setPixelRatio(1)
  const renderPass = new RenderPass(scene, camera)
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.3, 0.55, 0.86)
  const output = new OutputPass()
  const film = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      aberration: { value: 0.0016 },
      vignette: { value: 0.34 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float aberration;
      uniform float vignette;
      varying vec2 vUv;
      void main() {
        vec2 centered = vUv - 0.5;
        float edge = dot(centered, centered);
        vec2 shift = centered * aberration * (0.4 + edge * 3.0);
        vec4 base = texture2D(tDiffuse, vUv);
        float red = texture2D(tDiffuse, vUv + shift).r;
        float blue = texture2D(tDiffuse, vUv - shift).b;
        vec3 color = vec3(red, base.g, blue);
        color *= 1.0 - vignette * smoothstep(0.12, 0.62, edge);
        gl_FragColor = vec4(color, base.a);
      }`,
  })
  composer.addPass(renderPass)
  composer.addPass(bloom)
  composer.addPass(film)
  composer.addPass(output)

  function resize() {
    const size = renderer.getDrawingBufferSize(new T.Vector2())
    composer.setSize(Math.max(1, size.x), Math.max(1, size.y))
  }

  resize()

  return {
    resize,
    render() {
      const autoReset = renderer.info.autoReset
      renderer.info.autoReset = false
      renderer.info.reset()
      composer.render()
      renderer.info.autoReset = autoReset
    },
    dispose() {
      composer.dispose()
      renderPass.dispose()
      bloom.dispose()
      film.dispose()
      output.dispose()
    },
  }
}
