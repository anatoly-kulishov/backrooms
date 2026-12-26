import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

export type FilmSettings = {
  time: number
  /** 0 disables the camcorder layer, 1 is full found footage. */
  vhs: number
  instability: number
  roll: number
  jitter: number
  reduced: boolean
  grain: number
  /** 0 open rooms, 1 tight corridors and crawlspaces. */
  tightness: number
}

const DEFAULT_FILM: FilmSettings = {
  time: 0,
  vhs: 0,
  instability: 0,
  roll: 0,
  jitter: 0,
  reduced: false,
  grain: 1,
  tightness: 0,
}

/** MSAA samples for the composer targets; matches the context antialias flag. */
export function postSamples(renderer: Pick<T.WebGLRenderer, 'getContext' | 'capabilities'>) {
  const antialias = renderer.getContext().getContextAttributes()?.antialias
  return antialias ? Math.min(2, renderer.capabilities.maxSamples) : 0
}

/**
 * Post chain shared by every quality profile: ACES output, optional bloom for
 * high, then one film/VHS pass so saved photo frames match the screen.
 */
export function createPostFX(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  options: { bloom?: boolean } = {},
) {
  const composer = new EffectComposer(renderer)
  const samples = postSamples(renderer)
  composer.renderTarget1.samples = samples
  composer.renderTarget2.samples = samples
  composer.setPixelRatio(1)
  const renderPass = new RenderPass(scene, camera)
  const bloom = options.bloom === false
    ? undefined
    : new UnrealBloomPass(new T.Vector2(1, 1), 0.3, 0.55, 0.86)
  const output = new OutputPass()
  const film = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new T.Vector2(1, 1) },
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uVhs: { value: 0 },
      uInstability: { value: 0 },
      uRoll: { value: 0 },
      uJitter: { value: 0 },
      uGrainScale: { value: 1 },
      uAberration: { value: 0.0016 },
      uVignette: { value: 0.26 },
      uSaturation: { value: 0.94 },
      uContrast: { value: 1.05 },
      uExposure: { value: 1.04 },
      uTint: { value: new T.Vector3(1.09, 1.02, 0.78) },
      uTight: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform float uMotion;
      uniform float uVhs;
      uniform float uInstability;
      uniform float uRoll;
      uniform float uJitter;
      uniform float uGrainScale;
      uniform float uAberration;
      uniform float uVignette;
      uniform float uSaturation;
      uniform float uContrast;
      uniform float uExposure;
      uniform vec3 uTint;
      uniform float uTight;
      varying vec2 vUv;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec3 softSample(vec2 uv) {
        vec2 texel = 1.0 / uResolution;
        vec2 o = texel * (0.5 + uVhs * 0.9 + uInstability * 1.4);
        vec3 color = texture2D(tDiffuse, uv).rgb * 0.4;
        color += texture2D(tDiffuse, uv + vec2(o.x, 0.0)).rgb * 0.15;
        color += texture2D(tDiffuse, uv - vec2(o.x, 0.0)).rgb * 0.15;
        color += texture2D(tDiffuse, uv + vec2(0.0, o.y)).rgb * 0.15;
        color += texture2D(tDiffuse, uv - vec2(0.0, o.y)).rgb * 0.15;
        return color;
      }

      void main() {
        float motion = uMotion;
        float clock = max(motion, 0.0001);
        float frameTick = floor(uTime * 24.0 * clock);
        vec2 uv = vUv;
        float line = floor(vUv.y * uResolution.y * 0.5);
        float jitter = (hash(vec2(line, frameTick)) - 0.5) * 2.0 * uJitter / max(1.0, uResolution.x);
        uv.x = clamp(uv.x + jitter * uVhs * motion, 0.0, 1.0);
        uv.y = fract(uv.y + uRoll * uVhs * motion);

        vec2 centered = uv - 0.5;
        float edge = dot(centered, centered);
        float vhsShift = uVhs * (0.0012 + uInstability * 0.0028);
        vec2 shift = centered * uAberration * (0.4 + edge * 3.0) + vec2(vhsShift, 0.0);
        shift.x += (hash(vec2(floor(uv.y * 90.0), frameTick + 11.0)) - 0.5) * 0.0016 * uVhs * uInstability * motion;

        // Soft 5-tap sample only while the camcorder layer is visible; quiet frames pay 3 taps.
        vec3 color = uVhs + uInstability > 0.0 ? softSample(uv) : texture2D(tDiffuse, uv).rgb;
        color.r = texture2D(tDiffuse, uv + shift).r;
        color.b = texture2D(tDiffuse, uv - shift).b;

        float luma = dot(color, vec3(0.299, 0.587, 0.114));
        color = mix(vec3(luma), color, uSaturation);
        color = (color - 0.5) * uContrast + 0.5;
        color *= uTint * uExposure;
        color = mix(color, color * 0.94 + 0.028, uVhs * 0.55);

        float scan = 0.5 + 0.5 * sin(vUv.y * uResolution.y * 2.094395);
        color *= 1.0 - uVhs * (0.1 + 0.05 * uInstability) * scan;

        float bandPos = 1.0 - fract(uTime * 0.11 * clock);
        float band = 1.0 - smoothstep(0.0, 0.035, abs(vUv.y - bandPos));
        color += band * uVhs * (0.018 + 0.05 * uInstability) * (0.4 + 0.6 * motion);

        float row = floor(vUv.y * uResolution.y / 5.0);
        float tick = floor(uTime * 12.0 * clock);
        float streak = step(0.996, hash(vec2(row, tick))) * step(0.4, hash(vec2(row, tick + 17.0)));
        color += streak * uVhs * uInstability * 0.5;

        float grain = hash(gl_FragCoord.xy + vec2(frameTick * 13.0, frameTick * 7.0)) - 0.5;
        color += grain * uGrainScale * (0.045 + uVhs * (0.025 + uInstability * 0.075));

        float breathe = 1.0 + sin(uTime * 1.7) * 0.14 * uMotion;
        float tightEdge = smoothstep(0.04, 0.5, edge);
        color *= 1.0 - uVignette * smoothstep(0.12, 0.62, edge);
        color *= 1.0 - uTight * (0.16 + 0.24 * tightEdge) * breathe;
        color = mix(color, color * vec3(0.93, 0.95, 0.82), uTight * 0.38);
        gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
      }`,
  })
  composer.addPass(renderPass)
  if (bloom) composer.addPass(bloom)
  composer.addPass(output)
  composer.addPass(film)

  function resize() {
    const size = renderer.getDrawingBufferSize(new T.Vector2())
    const width = Math.max(1, size.x)
    const height = Math.max(1, size.y)
    composer.setSize(width, height)
    film.uniforms.uResolution.value.set(width, height)
  }

  resize()

  return {
    resize,
    setBloom(on: boolean) {
      if (bloom) bloom.enabled = on
    },
    setFilm(next: FilmSettings = DEFAULT_FILM) {
      const uniforms = film.uniforms
      uniforms.uTime.value = next.time
      uniforms.uMotion.value = next.reduced ? 0 : 1
      uniforms.uVhs.value = next.vhs
      uniforms.uInstability.value = next.instability
      uniforms.uRoll.value = next.roll
      uniforms.uJitter.value = next.jitter
      uniforms.uGrainScale.value = next.grain
      uniforms.uTight.value = next.tightness
    },
    render(nextScene?: T.Scene, nextCamera?: T.Camera) {
      const targetScene = nextScene ?? scene
      const targetCamera = nextCamera ?? camera
      if (renderPass.scene !== targetScene) renderPass.scene = targetScene
      if (renderPass.camera !== targetCamera) renderPass.camera = targetCamera
      const autoReset = renderer.info.autoReset
      renderer.info.autoReset = false
      renderer.info.reset()
      composer.render()
      renderer.info.autoReset = autoReset
    },
    dispose() {
      composer.dispose()
      renderPass.dispose()
      bloom?.dispose()
      film.dispose()
      output.dispose()
    },
  }
}
