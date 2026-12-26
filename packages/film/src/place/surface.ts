import {
  BackSide,
  Color,
  DoubleSide,
  type MeshPhysicalMaterial,
  ShaderMaterial,
  type Texture,
  Vector2,
  type Vector3,
} from "three"
import { look, swapped } from "../light/look.js"
import type { Plan } from "./plan.js"
import { type Footing, plates, touches } from "./standing.js"

type Maps = { readonly photo: Texture; readonly hidden: Texture; readonly lit: Texture }
type Layer = "photo" | "hidden"

const sentOn = "varying vec3 vWorld;\nvarying vec2 vPhoto;\n"

const parts = `${sentOn}uniform sampler2D photo, hidden, lit;
uniform vec3 shaded, right, up, ahead, spot, sun, along;
uniform vec4 plates[${String(plates)}];
uniform vec3 touches[${String(touches)}];
uniform vec2 lens;
uniform float tall, deep, sunlight, moved, thin;
uniform vec3 glow, lifted;
vec3 sunGot = vec3(0.);
vec2 inPhoto(vec3 at) {
  vec3 c = at.x * right + at.y * up - at.z * ahead;
  return vec2(c.x / -c.z * lens.x + .5, c.y / -c.z * lens.y + .5);
}
float skyHidden(vec2 off) {
  float most = 0., open = 1.;
  off -= lifted.xz;
  for (int i = 0; i < ${String(plates)}; i++) {
    vec4 plate = plates[i];
    if (plate.w < 0.) continue;
    float a = plate.y, b = plate.y * deep, r = sqrt(a * b), high = max(.024 * r, plate.w + lifted.y);
    vec2 to = vec2(dot(off, along.xz) - plate.x, dot(off, vec2(-along.z, along.x)) + b * .8) / vec2(a, b);
    float far = dot(to, to) * r * r, whole = far + high * high;
    float hides = .5 * (1. - (whole - r * r) / sqrt(max(1e-9, (whole + r * r) * (whole + r * r) - 4. * r * r * far))) * plate.z;
    most = max(most, hides);
    open *= 1. - hides;
  }
  return mix(most, 1. - open, .5);
}
float touching(vec2 at) {
  float all = 0.;
  for (int i = 0; i < ${String(touches)}; i++) {
    if (touches[i].z < 0.) continue;
    vec2 off = at - touches[i].xy;
    float far = dot(off, off) / (touches[i].z * touches[i].z);
    all = max(all, .8 * exp(-far / 1.6) + .3 * exp(-far / 14.));
  }
  return min(.95, all) * exp(-lifted.y / (tall * .05));
}
float thinShadow(vec2 off) {
  float cover = 0.;
  for (int i = 0; i < 40; i++) {
    float at = (float(i) + .5) / 40. * ${(plates - 1).toFixed(1)};
    int row = int(floor(at));
    vec4 low = plates[row], next = plates[min(${String(plates - 1)}, row + 1)];
    if (low.w < 0.) continue;
    vec2 from = off - lifted.xz + sun.xz / sun.y * (low.w + lifted.y + fract(at) * tall * .1);
    float wide = low.y, edge = tall * (.012 + .05 * (low.w / tall));
    vec2 to = abs(vec2(dot(from, along.xz) - mix(low.x, next.x, fract(at)), dot(from, vec2(-along.z, along.x)) + wide * .3));
    cover = max(cover, low.z * low.z * smoothstep(edge, -edge, to.x - wide) * smoothstep(edge, -edge, to.y - wide * .3));
  }
  return cover;
}
`

const plain = `void main() {
  if (length(vWorld.xz - spot.xz) > tall * 4. || abs(vWorld.y - spot.y) > tall * .22) {
    SEEN
    gl_FragColor = vec4(seen, 1.);
    return;
  }`

const lightNow = `{
  vec2 off = vWorld.xz - spot.xz;
  float low = 1. - smoothstep(.1, .22, abs(vWorld.y - spot.y) / tall);
  float hid = max(skyHidden(off), touching(vWorld.xz));
  float open = min(skyAll > 0. ? skySeen / skyAll : 1., 1. - .92 * hid);
  vec3 sky = shaded * mix(1., open, low);
  vec3 toLamp = spotLights[0].position + vViewPosition;
  float whole = spotLights[0].color.g * max(0., dot(normal, normalize(toLamp))) * getDistanceAttenuation(length(toLamp), 0., spotLights[0].decay);
  float sunSeen = sunlight > 0. ? clamp(sunGot.g * PI / max(whole, 1e-6), 0., 1.) : 1.;
  float covered = thin > 0. && sunlight > 0. ? thinShadow(off) : 0.;
  sunSeen = min(sunSeen, 1. - covered);
  if (sunlight > 0.) sunSeen = mix(sunGot.g > 1e-5 ? 1. : sunSeen, sunSeen, low);
  float bright = texture2D(lit, clamp(inPhoto(vWorld), 0., 1.)).r;
  sky += glow * shaded.g * skyHidden(off) * low;
  vec3 now = sky + sunlight * bright * sunSeen, before = shaded + sunlight * bright;
  outgoingLight = seen * mix(now / before, vec3(1.), smoothstep(2.8, 4., length(off) / tall));
}
#include <opaque_fragment>`

const colourOf: Readonly<Record<Layer, string>> = {
  photo: "vec3 seen = texture2D(photo, vPhoto).rgb;",
  hidden: "vec3 seen = mix(texture2D(photo, inPhoto(vWorld)).rgb, texture2D(hidden, vPhoto).rgb, moved);",
}

type Lit = {
  readonly plan: Plan
  readonly maps: Maps
  readonly footing: Footing
  readonly ratio: number
  readonly thin: boolean
  readonly moved: { value: number }
  readonly lifted: { value: Vector3 }
  readonly glow: Color
}

function uniformsOf({ plan, maps, footing, ratio, thin, moved, lifted, glow }: Lit) {
  const { up, right, ahead, lens, spot, sun, sky, shade, tall } = plan
  return {
    photo: { value: maps.photo },
    hidden: { value: maps.hidden },
    lit: { value: maps.lit },
    shaded: {
      value: new Color(sky * Math.PI * Math.exp(shade.red), sky * Math.PI, sky * Math.PI * Math.exp(shade.blue)),
    },
    right: { value: right },
    up: { value: up },
    ahead: { value: ahead },
    lens: { value: new Vector2(lens, lens * ratio) },
    spot: { value: spot },
    sun: { value: sun.toward },
    along: { value: footing.along },
    plates: { value: footing.plates },
    touches: { value: footing.touches },
    deep: { value: footing.deep },
    tall: { value: tall },
    sunlight: { value: sun.power * Math.PI },
    thin: { value: thin ? 1 : 0 },
    moved,
    lifted,
    glow: { value: glow },
  }
}

const lowSun = 0.4
export const sunPower = ({ sun }: Pick<Plan, "sun">): number => (sun.power * Math.PI) / Math.max(sun.toward.y, lowSun)

export function groundSkin(layer: Layer, lit: Lit): MeshPhysicalMaterial {
  return look({
    key: `place-${layer}`,
    roughness: 1,
    specularIntensity: 0,
    side: DoubleSide,
    extend(shader) {
      Object.assign(shader.uniforms, uniformsOf(lit))
      shader.vertexShader = `${sentOn}${swapped(
        shader.vertexShader,
        "#include <project_vertex>",
        "#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vPhoto = uv;",
      )}`
      const split = swapped(
        shader.fragmentShader,
        "#if ( NUM_DIR_LIGHTS > 0 )",
        "sunGot = reflectedLight.directDiffuse;\n#if ( NUM_DIR_LIGHTS > 0 )",
      )
      const quick = swapped(split, "void main() {", plain.replace("SEEN", colourOf[layer]))
      shader.fragmentShader = `${parts}${swapped(quick, "#include <opaque_fragment>", `${colourOf[layer]}\n${lightNow}`)}`
    },
  })
}

export function heavenSkin({ up, right, ahead, lens }: Plan, photo: Texture, ratio: number): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      photo: { value: photo },
      up: { value: up },
      right: { value: right },
      ahead: { value: ahead },
      lens: { value: new Vector2(lens, lens * ratio) },
    },
    vertexShader:
      "varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec3 vWay; uniform sampler2D photo; uniform vec3 up, right, ahead; uniform vec2 lens;
      void main() {
        vec3 c = vWay.x * right + vWay.y * up - vWay.z * ahead;
        if (c.z > -.001) discard;
        vec2 at = vec2(c.x / -c.z * lens.x + .5, c.y / -c.z * lens.y + .5);
        float over = at.y - .995;
        if (over > 0.) at.y = .995 - .6 * (1. - exp(-over * .8));
        gl_FragColor = vec4(texture2D(photo, at, over > .005 ? 3. : 0.).rgb, 1.);
      }`,
  })
}

export const eyeMoved = (eye: Vector3, scale: number): number => {
  const share = Math.min(1, eye.length() / scale)
  return share * share * (3 - 2 * share)
}
