import { DataTexture, FloatType, LinearFilter, RepeatWrapping, RGBAFormat, Vector3 } from "three"
import { type Shader, swapped } from "./look.js"
import { skyShare, studioOf, whiteRoom } from "./studio.js"

const across = 32
const down = 16
const samples = 4096

function litAll(): DataTexture {
  const { sample } = studioOf(whiteRoom)
  const lights = Array.from({ length: samples }, (_, at) => {
    const toward = new Vector3()
    const power = (skyShare * sample((at + 0.5) / samples, ((at + 1) * 0.6180339887498949) % 1, toward)) / samples
    return { x: toward.x * power, y: toward.y * power, z: toward.z * power }
  })
  const data = new Float32Array(across * down * 4)
  for (let row = 0; row < down; row++)
    for (let column = 0; column < across; column++) {
      const el = (row / (down - 1) - 0.5) * Math.PI
      const az = ((column + 0.5) / across) * 2 * Math.PI - Math.PI
      const [x, y, z] = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)]
      let light = 0
      for (const each of lights) light += Math.max(0, each.x * x + each.y * y + each.z * z)
      data.fill(light, (row * across + column) * 4, (row * across + column) * 4 + 4)
    }
  const texture = new DataTexture(data, across, down, RGBAFormat, FloatType)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.wrapS = RepeatWrapping
  texture.needsUpdate = true
  return texture
}

let light: DataTexture | null = null

export const daylight = { value: 1 }
export const asLit = { value: 0 }
const expected = 0.5

const parts = `uniform sampler2D litAll;
uniform float daylight;
uniform float asLit;
varying vec3 vFirst;
varying vec3 vToward;
varying vec3 vFaced;
float litFrom(vec3 normal) {
  vec3 at = inverseTransformDirection(normal, viewMatrix);
  vec2 place = vec2(atan(at.z, at.x) * .15915494 + .5, (asin(clamp(at.y, -1., 1.)) * .31830989 + .5) * ${((down - 1) / down).toFixed(5)} + ${(0.5 / down).toFixed(5)});
  float light = texture2D(litAll, place).r;
  #if NUM_SPOT_LIGHTS > 0
  vec3 lamp = spotLights[0].position + vViewPosition;
  float faces = saturate(dot(normalize(lamp), normal));
  faces = mix(max(faces, ${expected.toFixed(2)}), faces, .5 * saturate(daylight));
  light += spotLights[0].color.r * faces / dot(lamp, lamp);
  #endif
  return light;
}
`

const first = (facing: string) => `#ifdef USE_INSTANCING
  mat4 stood = modelMatrix * instanceMatrix;
#else
  mat4 stood = modelMatrix;
#endif
  vec3 faced = normalize((stood * vec4(${facing}, 0.)).xyz);
  vec3 toward = normalize(cameraPosition - (stood * vec4(0., 0., 0., 1.)).xyz);
  vec3 grown = normalize(mat3(stood) * normal);
  vec3 about = cross(faced, toward);
  float straight = dot(faced, toward);
  if (straight > -.9) grown += cross(about, grown) + cross(about, cross(about, grown)) / (1. + straight);
  vFirst = (viewMatrix * vec4(grown, 0.)).xyz;
  vToward = (viewMatrix * vec4(toward, 0.)).xyz;
  vFaced = (viewMatrix * vec4(faced, 0.)).xyz;`

const share = 0.85
const kept = 0.96

export type Shine = {
  readonly gain: number
  readonly hold: number
  readonly colour: number
  readonly glow: number
  readonly leak: number
  readonly roughness: number
  readonly specularIntensity: number
  readonly clearcoat: number
  readonly clearcoatRoughness: number
  readonly behind?: {
    readonly from: readonly [number, number, number]
    readonly color: readonly [number, number, number]
    readonly even: number
  }
}

type Evenly = {
  readonly own: string
  readonly quiet: string
  readonly facing?: string
  readonly shine?: Shine | undefined
}

const written = (parts: readonly number[]) => `vec3(${parts.map((part) => part.toFixed(4)).join(", ")})`

const inRoom = ({ hold, colour, glow, behind }: Shine) => `#include <aomap_fragment>
  {
    vec3 lit = reflectedLight.directDiffuse;
    float most = max(lit.r, max(lit.g, lit.b));
    lit *= mix(1., 1.2 / (1. + most), ${hold.toFixed(3)});
    lit += ${glow.toFixed(3)} * diffuseColor.rgb;
    reflectedLight.directDiffuse = max(vec3(0.), mix(vec3(dot(lit, vec3(.3, .6, .1))), lit, ${colour.toFixed(3)}));
    ${
      behind === undefined
        ? ""
        : `float backlit = .5 + .5 * dot(normal, normalize((viewMatrix * vec4(${written(behind.from)}, 0.)).xyz));
    reflectedLight.directDiffuse += diffuseColor.rgb * ${written(behind.color)} * (${behind.even.toFixed(3)} + pow(backlit, 2.5));`
    }
  }`

export function evened(shader: Shader, { own, quiet, facing = "vec3(0., 0., 1.)", shine }: Evenly) {
  shader.vertexShader = `varying vec3 vFirst;\nvarying vec3 vToward;\nvarying vec3 vFaced;\n${swapped(shader.vertexShader, "#include <begin_vertex>", `#include <begin_vertex>\n${first(facing)}`)}`
  if (shine !== undefined) {
    const seen = swapped(shader.fragmentShader, "#include <aomap_fragment>", inRoom(shine))
    shader.fragmentShader = `varying vec3 vFirst;\nvarying vec3 vToward;\nvarying vec3 vFaced;\n${seen}`
    return
  }
  light ??= litAll()
  shader.uniforms.litAll = { value: light }
  shader.uniforms.daylight = daylight
  shader.uniforms.asLit = asLit
  const lit = swapped(shader.fragmentShader, "#include <lights_pars_begin>", `#include <lights_pars_begin>\n${parts}`)
  shader.fragmentShader = swapped(
    lit,
    "#include <aomap_fragment>",
    `#include <aomap_fragment>
  {
    vec3 at = normalize(mix(vToward, vFirst, ${own}));
    vec3 even = reflectedLight.directDiffuse * ${(share / kept).toFixed(3)} * PI / max(litFrom(at), .05);
    even += ${(1 - share).toFixed(2)} * diffuseColor.rgb;
    reflectedLight.directDiffuse = mix(even, reflectedLight.directDiffuse, asLit);
    float shine = mix(1., smoothstep(0., .06, 1. - dot(normalize(vToward), normalize(vFaced))), ${quiet});
    reflectedLight.directSpecular *= shine;
    reflectedLight.indirectSpecular *= shine * .4;
    #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect *= shine;
    clearcoatSpecularIndirect *= shine * .4;
    #endif
  }`,
  )
}
