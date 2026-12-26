import {
  AddEquation,
  CustomBlending,
  GLSL3,
  Mesh,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three"

const flat = "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }"
const plain = "void main() { gl_Position = vec4(position.xy, 0., 1.); }"

export type Pass = {
  readonly uniforms: ShaderMaterial["uniforms"]
  readonly run: (into: WebGLRenderTarget | null) => void
}
type Uniforms = Readonly<Record<string, number | Texture | Vector2 | null>>

const boxed = (uniforms: Uniforms) =>
  Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, { value }]))

export function passes(renderer: WebGLRenderer) {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const plate = new Mesh(new PlaneGeometry(2, 2))
  plate.frustumCulled = false
  const scene = new Scene().add(plate)
  const passOf = (material: ShaderMaterial): Pass => ({
    uniforms: material.uniforms,
    run(into) {
      plate.material = material
      renderer.setRenderTarget(into)
      renderer.render(scene, camera)
    },
  })
  return {
    over: (fragmentShader: string, uniforms: Uniforms, adds = false) =>
      passOf(
        new ShaderMaterial({
          vertexShader: flat,
          fragmentShader,
          uniforms: boxed(uniforms),
          depthTest: false,
          depthWrite: false,
          ...(adds && {
            transparent: true,
            blending: CustomBlending,
            blendSrc: OneFactor,
            blendDst: OneFactor,
            blendEquation: AddEquation,
          }),
        }),
      ),
    texels: (fragmentShader: string, uniforms: Uniforms) =>
      passOf(
        new ShaderMaterial({
          glslVersion: GLSL3,
          vertexShader: plain,
          fragmentShader,
          uniforms: boxed(uniforms),
          depthTest: false,
          depthWrite: false,
        }),
      ),
  }
}

export const copyShader = `uniform sampler2D sheet; out vec4 seen;
  void main() { seen = vec4(texelFetch(sheet, ivec2(gl_FragCoord.xy), 0).rgb, 1.); }`

export const addShader = `varying vec2 v; uniform sampler2D picture;
  void main() { gl_FragColor = vec4(min(texture2D(picture, v).rgb, vec3(8.)), 1.); }`

export const depthShader = `varying vec2 v; uniform sampler2D depth; uniform float near, far;
  void main() { gl_FragColor = vec4(near * far / (far - texture2D(depth, v).x * (far - near)), 0., 0., 1.); }`

const lensParts = `varying vec2 v; uniform sampler2D sum, depth; uniform vec2 pixel; uniform float seed, blur, focus, count, grade, grain, exposure, contrast, colour, edges;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 at(vec2 p) { vec4 s = texture2D(sum, p); return s.rgb / s.a; }
  float blurOf(vec2 p) { return blur * abs(1. / focus - 1. / texture2D(depth, p).x); }
  vec3 lens(vec2 p) {
    float here = blurOf(p), reach = min(here * 1.7 / sqrt(count), 9.);
    if (reach < .75) return at(p);
    vec3 c = at(p); float all = 1., turn = hash(gl_FragCoord.xy) * 6.283;
    for (int i = 0; i < 14; i++) {
      float out_ = sqrt((float(i) + .5) / 14.) * reach, angle = float(i) * 2.39996 + turn;
      vec2 o = p + vec2(cos(angle), sin(angle)) * out_ * pixel;
      float weight = smoothstep(0., 1., blurOf(o) / max(here * .6, 1e-4));
      c += at(o) * weight; all += weight;
    }
    return c / all;
  }`

export const finishShader = `${lensParts}
  void main() {
    vec3 c = max(lens(v), 0.) * exposure, over = max(c - .9, 0.);
    c = min(c, .9) + .1 * (1. - exp(-over / .1));
    c = mix(12.92 * c, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c));
    c *= 1. - .16 * grade * smoothstep(.12, .5, dot(v - .5, v - .5));
    c = mix(c, c * c * (3. - 2. * c), .16 * grade);
    float noise = hash(gl_FragCoord.xy + seed * 17.3) + hash(gl_FragCoord.xy * 1.7 + seed * 31.1 + 9.) - 1.;
    gl_FragColor = vec4(c + noise * grain, 1.);
  }`

export const filmShader = `${lensParts}
  vec3 curve(vec3 x) { x = max(x, 0.); return clamp((x * (x * 2.51 + .03)) / (x * (x * 2.43 + .59) + .14), 0., 1.); }
  vec3 developed(vec3 x) {
    float most = max(x.r, max(x.g, x.b));
    vec3 each = curve(x * .72);
    if (most <= 0.) return each;
    float t = curve(vec3(most * .72)).r;
    vec3 hue = mix(x / most * t, vec3(t), smoothstep(.75, 1., t) * .55);
    return mix(hue, each, .45);
  }
  void main() {
    vec2 out_ = v - .5;
    vec3 c = developed(lens(v) * (1. - edges * grade * smoothstep(.1, .62, dot(out_, out_) * 1.6)));
    c = max(vec3(0.), mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, colour));
    c = mix(12.92 * c, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c));
    c = mix(c, c * c * (3. - 2. * c), contrast);
    float noise = hash(gl_FragCoord.xy + seed * 17.3) + hash(gl_FragCoord.xy * 1.7 + seed * 31.1 + 9.) - 1.;
    c += noise * grain * mix(1., .35, dot(c, vec3(.3, .6, .1))) + (hash(gl_FragCoord.xy + 3.7) - .5) / 255.;
    gl_FragColor = vec4(c, 1.);
  }`
