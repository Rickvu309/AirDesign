import {
  Camera,
  CustomBlending,
  HalfFloatType,
  Mesh,
  OneFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type IUniform,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three"
import { downShader, gradeShader, upShader } from "./lens-art"

const halvings = 6
const passVertex = "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }"

const pass = (fragment: string, uniforms: Record<string, IUniform>) =>
  new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: passVertex,
    fragmentShader: `varying vec2 v;${fragment}`,
  })

const source = (): { value: Texture | null } => ({ value: null })

export function createLens(renderer: WebGLRenderer) {
  const scene = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 })
  const chain = Array.from(
    { length: halvings },
    () => new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false }),
  )
  const down = { t: source(), px: { value: new Vector2() }, cut: { value: 0 } }
  const up = { t: source(), px: { value: new Vector2() }, k: { value: 0.85 } }
  const grade = {
    t: { value: scene.texture },
    b: { value: chain[0]!.texture },
    time: { value: 0 },
    bloom: { value: 0.55 },
    white: { value: 0 },
    black: { value: 0 },
    burn: { value: 1 },
    aspect: { value: 1 },
    grain: { value: 0.028 },
  }
  const shrink = pass(downShader, down)
  const grow = pass(upShader, up)
  Object.assign(grow, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, transparent: true })
  const finish = pass(gradeShader, grade)
  const quad = new Mesh(new PlaneGeometry(2, 2), shrink)
  const eye = new Camera()
  const run = (material: ShaderMaterial, to: WebGLRenderTarget | null) => {
    quad.material = material
    renderer.setRenderTarget(to)
    renderer.render(quad, eye)
  }
  return {
    grade,
    size(w: number, h: number) {
      scene.setSize(w, h)
      chain.forEach((each, at) => each.setSize(Math.max(2, w >> (at + 1)), Math.max(2, h >> (at + 1))))
    },
    draw(world: Scene, camera: Camera, time: number) {
      renderer.setRenderTarget(scene)
      renderer.clear()
      renderer.render(world, camera)
      renderer.autoClear = false
      let from = scene
      for (const to of chain) {
        down.t.value = from.texture
        down.px.value.set(1 / from.width, 1 / from.height)
        down.cut.value = from === scene ? 1 : 0
        run(shrink, to)
        from = to
      }
      for (let at = chain.length - 1; at > 0; at -= 1) {
        const small = chain[at]!
        up.t.value = small.texture
        up.px.value.set(1 / small.width, 1 / small.height)
        run(grow, chain[at - 1]!)
      }
      grade.time.value = time % 7
      run(finish, null)
      renderer.autoClear = true
    },
    end() {
      scene.dispose()
      for (const each of chain) each.dispose()
      for (const each of [shrink, grow, finish, quad.geometry]) each.dispose()
    },
  }
}
