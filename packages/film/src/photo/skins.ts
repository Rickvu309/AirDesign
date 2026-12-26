import {
  CanvasTexture,
  Color,
  DataTexture,
  DoubleSide,
  FloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshDepthMaterial,
  type MeshPhysicalMaterial,
  NoColorSpace,
  RGFormat,
  SRGBColorSpace,
  type Texture,
  Vector2,
} from "three"
import type { Material } from "../film.js"
import { evened, type Shine } from "../light/evened.js"
import { look, type Shader, swapped } from "../light/look.js"
import type { Form } from "./body.js"
import { cells } from "./distance.js"
import { framed, printOf, type Sides, within } from "./picture.js"

export type Surface = { readonly skin: MeshPhysicalMaterial; readonly shade: MeshDepthMaterial }
export type Card = {
  readonly surface: MeshPhysicalMaterial
  readonly width: number
  readonly height: number
}
type Skins = Surface & { readonly flesh: Surface; readonly card: Card; readonly free: () => void }

const cutParts = "attribute vec2 cut;\nvarying vec2 vCut;\nvarying vec3 vPlace;\n"
const cutPieces = "varying vec2 vCut;\nvarying vec3 vPlace;\n"
const keepSlab = "if (vPlace.x < vCut.x || vPlace.x > vCut.y) discard;"

function placed(shader: Shader, body: string) {
  shader.vertexShader =
    cutParts + swapped(shader.vertexShader, "#include <begin_vertex>", `#include <begin_vertex>\n${body}`)
}

export function slabs(shader: Shader) {
  placed(shader, "vCut = cut; vPlace = position;")
  shader.fragmentShader =
    cutPieces + swapped(shader.fragmentShader, "#include <map_fragment>", `${keepSlab}\n#include <map_fragment>`)
}

const seen = `vec2 whichSide = vec2(step(1.5, vPlain.w), 0.);
  float along = smoothstep(.12, .88, vPlain.w - 2. * whichSide.x);
  vec4 left = textureLod(map, vPlain.xz, 5.5), right = textureLod(map, vPlain.yz, 5.5);
  vec3 behind = mix(left.rgb / max(left.a, .02), right.rgb / max(right.a, .02), along);
  vec3 edge = texture2D(sides, vec2(vPlain.x, 1. - vPlain.z)).rgb;
  vec4 near = textureLod(map, vMapUv, 4.5);
  const vec3 seen = vec3(.2126, .7152, .0722);
  float grain = clamp(dot(texture2D(map, vMapUv).rgb, seen) * near.a / max(dot(near.rgb, seen), .01), .6, 1.4);
  vec3 grained = edge * mix(1., grain, smoothstep(.15, .5, abs(vPhotographed)));
  vec3 plainly = body.x > 0. ? grained : body.y > 0. ? behind : mix(edge, behind, smoothstep(.4, .8, -vPhotographed));
  float now = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  float clear = whichSide.x * (1. - smoothstep(1.3 - .2 * body.x, 4. - 2. * body.x, now / max(.02, vPhotographed)));
  float turned = body.x * smoothstep(.01, .1, 1. - dot(normalize(vToward), normalize(vFaced)));
  clear *= mix(1., smoothstep(.1, .55, vPhotographed), turned);
  diffuseColor.rgb *= mix(plainly, texture2D(map, vMapUv, -1.).rgb, clear);`

const paint = `float bare = step(2.999, vColor.r + vColor.g + vColor.b);
  float bright = sqrt(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)));
  diffuseColor.rgb = mix(vColor.rgb * (.45 + .6 * bright), diffuseColor.rgb, bare);`

const gloss = { roughness: 0.45, specularIntensity: 0.4, clearcoat: 0.12, clearcoatRoughness: 0.2 }

const photographed = (sides: Texture, form: Form, shine?: Shine) => (shader: Shader) => {
  shader.uniforms.body = { value: new Vector2(form === "soft" ? 1 : 0, form === "turned" ? 1 : 0) }
  shader.uniforms.sides = { value: sides }
  shader.vertexShader = `attribute vec4 plain;\nvarying vec4 vPlain;\nvarying float vPhotographed;\n${shader.vertexShader}`
  shader.fragmentShader = `uniform sampler2D sides;\nuniform vec2 body;\nvarying vec4 vPlain;\nvarying float vPhotographed;\n${shader.fragmentShader}`
  slabs(shader)
  shader.vertexShader = swapped(
    shader.vertexShader,
    "vPlace = position;",
    "vPlace = position; vPlain = plain; vPhotographed = normal.z;",
  )
  const mapped = swapped(shader.fragmentShader, "#include <map_fragment>", seen)
  shader.fragmentShader = swapped(mapped, "#include <color_fragment>", paint)
  evened(shader, {
    own: "clear",
    quiet: "whichSide.x * mix(1., smoothstep(0., .35, vPhotographed), max(body.x, body.y))",
    shine,
  })
}

export const roundSkin = (map: Texture): MeshPhysicalMaterial =>
  look({
    key: "round",
    map,
    ...gloss,
    extend(shader) {
      shader.vertexShader = `attribute vec3 faced;\n${shader.vertexShader}`
      slabs(shader)
      shader.fragmentShader = swapped(shader.fragmentShader, "#include <color_fragment>", paint)
      evened(shader, { own: "1.", quiet: "1.", facing: "faced" })
    },
  })

const across = "vCut = cut; vPlace = vec3(cut.x, position.yz); transformed = vPlace;"
const inBody = `vec2 q = vec2(vPlace.x * .5 + .5, .5 - vPlace.y * .5);
  vec2 highs = texture2D(height, q).rg;
  float high = vPlace.z > 0. ? highs.r : highs.g;
  if (vPlace.z > highs.r || -vPlace.z > highs.g || highs.r < .003) discard;`

const faces = (uniforms: Shader["uniforms"], body: string, parts: string) => (shader: Shader) => {
  Object.assign(shader.uniforms, uniforms)
  placed(shader, across)
  shader.fragmentShader =
    cutPieces + parts + swapped(shader.fragmentShader, "#include <map_fragment>", `${inBody}\n${body}`)
}

export function textureOf(image: OffscreenCanvas, coloured = true): CanvasTexture<OffscreenCanvas> {
  const texture = new CanvasTexture(image)
  texture.colorSpace = coloured ? SRGBColorSpace : NoColorSpace
  texture.anisotropy = 8
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  return texture
}

function heightMap(faces: readonly Float32Array[]): DataTexture {
  const [front, back] = faces as [Float32Array, Float32Array]
  const both = Float32Array.from({ length: front.length * 2 }, (_, at) => (at % 2 ? back : front)[at >> 1]!)
  const texture = new DataTexture(both, cells, cells, RGFormat, FloatType)
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

export const shade = (extend: (shader: Shader) => void, key: string) => {
  const material = new MeshDepthMaterial({ side: DoubleSide })
  material.onBeforeCompile = extend
  material.customProgramCacheKey = () => `film:${key}`
  return material
}

const shell = `float up = min(texture2D(height, q + vec2(0., .024)).r, texture2D(height, q - vec2(0., .024)).r);
  float rind = max(smoothstep(.034, .028, high - abs(vPlace.z)), smoothstep(.012, .004, up));
  vec3 outer = textureLod(photo, vec2(q.x, 1. - q.y), 2.).rgb;
  float grain = fract(sin(dot(floor(vPlace.yz * 130.), vec2(12.98, 78.23))) * 43758.5);
  vec3 deep = mix(outer, core, cored) * (.9 + .12 * grain);
  diffuseColor.rgb = mix(deep, mix(vec3(.93), outer, 1. - cored), rind);`

const cardWidth = 2.3
const photoOnCard = 0.84

type Paper = { readonly whole: OffscreenCanvas; readonly hole: OffscreenCanvas; readonly sides: Sides }

export function realPrint(photo: ImageBitmap, empty: ImageBitmap): Paper {
  const { canvas: whole, inner } = framed(photo)
  const { width, height } = within(photo)
  const across = cardWidth * photoOnCard
  return {
    whole,
    hole: framed(empty).canvas,
    sides: { width: (width * across) / inner.width, height: (height * across) / inner.height },
  }
}

export function madePrint(picture: OffscreenCanvas, { colors }: Material): Paper {
  const paper = colors[0] ?? "rgb(159 196 214)"
  return {
    whole: printOf(picture, paper, false),
    hole: printOf(picture, paper, true),
    sides: { width: cardWidth, height: cardWidth },
  }
}

export const paperWhite = 0.62

export const cardOf = (whole: Texture, hole: Texture): MeshPhysicalMaterial =>
  look({
    key: "print",
    map: whole,
    color: new Color().setScalar(paperWhite),
    roughness: 0.62,
    extend(shader) {
      shader.uniforms.hole = { value: hole }
      shader.vertexShader = `attribute float gone;\nvarying float vGone;\n${swapped(shader.vertexShader, "#include <begin_vertex>", "#include <begin_vertex>\nvGone = gone;")}`
      shader.fragmentShader = `varying float vGone;\nuniform sampler2D hole;\n${swapped(
        shader.fragmentShader,
        "#include <map_fragment>",
        "#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, texture2D(hole, vMapUv).rgb * diffuse, vGone);",
      )}`
    },
  })

export function skinsOf(
  material: Material,
  paper: Paper,
  bled: OffscreenCanvas,
  heights: readonly Float32Array[],
  sides: Texture,
  form: Form,
  shine?: Shine,
): Skins {
  const map = textureOf(bled)
  const high = heightMap(heights)
  const whole = textureOf(paper.whole)
  const hole = textureOf(paper.hole)
  const { roughness, specularIntensity, clearcoat, clearcoatRoughness } = shine ?? gloss
  const skin = look({
    key: shine === undefined ? "skin" : `skin ${JSON.stringify(shine)}`,
    map,
    roughness,
    specularIntensity,
    clearcoat,
    clearcoatRoughness,
    ...(shine !== undefined && { leak: shine.leak, color: new Color().setScalar(shine.gain) }),
    extend: photographed(sides, form, shine),
  })
  const flesh = look({
    key: "flesh",
    roughness: 0.78,
    side: DoubleSide,
    extend: faces(
      {
        height: { value: high },
        photo: { value: map },
        core: { value: new Color(material.core ?? "white") },
        cored: { value: material.core === undefined ? 0 : 1 },
      },
      shell,
      "uniform sampler2D height, photo;\nuniform vec3 core;\nuniform float cored;\n",
    ),
  })
  const print = cardOf(whole, hole)
  const skinShade = shade(slabs, "skin-shade")
  const fleshShade = shade(faces({ height: { value: high } }, "", "uniform sampler2D height;\n"), "flesh-shade")
  return {
    skin,
    shade: skinShade,
    flesh: { skin: flesh, shade: fleshShade },
    card: { surface: print, ...paper.sides },
    free() {
      for (const held of [skin, skinShade, flesh, fleshShade, print, map, sides, high, whole, hole]) held.dispose()
    },
  }
}
