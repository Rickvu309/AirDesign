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
  RedFormat,
  SRGBColorSpace,
  type Texture,
  Vector2,
} from "three"
import type { Material } from "../film.js"
import { look, type Shader, swapped } from "../light/look.js"
import { cells } from "./distance.js"
import { framed, printOf, reliefOf, sheetOf, type Sides, within } from "./picture.js"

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

const across = "vCut = cut; vPlace = vec3(cut.x, position.yz); transformed = vPlace;"
const inBody = `vec2 q = vec2(vPlace.x * .5 + .5, .5 - vPlace.y * .5);
  float high = texture2D(height, q).r;
  if (abs(vPlace.z) > high || high < .003) discard;`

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

function heightMap(height: Float32Array): DataTexture {
  const texture = new DataTexture(new Float32Array(height), cells, cells, RedFormat, FloatType)
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

function canvasOf(pixels: ImageData): OffscreenCanvas {
  const [canvas, pen] = sheetOf(pixels.width)
  pen.putImageData(pixels, 0, 0)
  return canvas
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

export const paperWhite = 0.78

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
  picture: OffscreenCanvas,
  bled: OffscreenCanvas,
  height: Float32Array,
): Skins {
  const map = textureOf(bled)
  const relief = textureOf(canvasOf(reliefOf(picture)), false)
  const high = heightMap(height)
  const whole = textureOf(paper.whole)
  const hole = textureOf(paper.hole)
  const round = material.face !== undefined
  const skin = look({
    key: "skin",
    map,
    normalMap: relief,
    normalScale: new Vector2(0.55, 0.55),
    roughness: round ? 0.3 : 0.5,
    clearcoat: round ? 0.7 : 0.15,
    clearcoatRoughness: 0.25,
    extend: slabs,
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
      for (const held of [skin, skinShade, flesh, fleshShade, print, map, relief, high, whole, hole]) held.dispose()
    },
  }
}
