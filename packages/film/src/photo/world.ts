import { Box3, DoubleSide, MirroredRepeatWrapping, type Texture, Vector3 } from "three"
import type { Material } from "../film.js"
import { look, type Shader, swapped } from "../light/look.js"
import { highest, landMesh, type Reach, risenAt } from "./land-mesh.js"
import { type Field, type Land, landOf, paintedFrom } from "./land.js"
import { framed, type Sides, within } from "./picture.js"
import { cardOf, paperWhite, shade, textureOf } from "./skins.js"
import type { Solid } from "./solid.js"
import { allOf, type Sources, wholeOf } from "./sources.js"

const steps = [1, 2, 4, 4, 8]
const across = 480
const sharpest = 3072
const reachAlone = 34
const reachPainted = 170

const canvasFor = ({ width, height }: Sides, long: number) => {
  const sides = within({ width, height })
  return new OffscreenCanvas(Math.max(8, Math.round(sides.width * long)), Math.max(8, Math.round(sides.height * long)))
}

function drawnTo(image: CanvasImageSource & Sides, long: number): OffscreenCanvas {
  const canvas = canvasFor(image, Math.min(long, Math.max(image.width, image.height)))
  const pen = canvas.getContext("2d", { willReadFrequently: true })!
  pen.imageSmoothingQuality = "high"
  pen.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}

function fieldOf(photo: ImageBitmap, depth: ImageBitmap | null): Field {
  const { width: wide, height: high } = canvasFor(photo, across)
  if (depth === null) return { wide, high, near: new Float32Array(wide * high).fill(1) }
  const pen = new OffscreenCanvas(wide, high).getContext("2d", { willReadFrequently: true })!
  pen.drawImage(depth, 0, 0, wide, high)
  const { data } = pen.getImageData(0, 0, wide, high)
  return { wide, high, near: Float32Array.from({ length: wide * high }, (_, at) => data[at * 4]! / 255) }
}

function maskOf({ wide, high }: Field, clear: (at: number) => number): OffscreenCanvas {
  const canvas = new OffscreenCanvas(wide, high)
  const pen = canvas.getContext("2d")!
  const pixels = pen.createImageData(wide, high)
  for (let at = 0; at < wide * high; at++) pixels.data.set([251, 250, 247, clear(at) * 255], at * 4)
  pen.putImageData(pixels, 0, 0)
  return canvas
}

const finer = 2

function paintedBehind(photo: ImageBitmap, land: Land): OffscreenCanvas {
  const { wide, high, from, rim } = land
  const [width, height] = [wide * finer, high * finer]
  const small = new OffscreenCanvas(width, height)
  const pen = small.getContext("2d", { willReadFrequently: true })!
  pen.imageSmoothingQuality = "high"
  pen.drawImage(photo, 0, 0, width, height)
  const seen = new Uint32Array(pen.getImageData(0, 0, width, height).data.buffer)
  const filled = new Uint32Array(seen.length)
  for (let at = 0; at < from.length; at++) {
    if (from[at]! < 0 && rim[at]! < 0) continue
    const [x, y] = [(at % wide) * finer, Math.floor(at / wide) * finer]
    const source = paintedFrom(land, at)
    const [fromX, fromY] = [(source % wide) * finer, Math.floor(source / wide) * finer]
    for (let row = 0; row < finer; row++)
      for (let column = 0; column < finer; column++)
        filled[(y + row) * width + x + column] = seen[(fromY + row) * width + fromX + column]!
  }
  const fill = new OffscreenCanvas(width, height)
  fill.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(filled.buffer), width, height), 0, 0)
  const whole = drawnTo(photo, sharpest / 2)
  const over = whole.getContext("2d")!
  over.imageSmoothingQuality = "high"
  over.filter = `blur(${whole.width / width}px)`
  for (let coat = 0; coat < 3; coat++) over.drawImage(fill, 0, 0, whole.width, whole.height)
  return whole
}

const parts = `attribute vec2 cut;
attribute vec3 land;
attribute float layer;
varying float vRise;
varying float vLayer;
varying float vTall;
varying vec2 vPhoto;
uniform vec2 reach;
float risenBy() {
  float late = clamp(cut.x * 1.5 - 0.5 * land.z, 0.0, 1.0) - 1.0;
  return 1.0 + 1.9 * late * late * late + 0.9 * late * late;
}
`
const stood = `#include <begin_vertex>
vRise = cut.x; vLayer = layer; vTall = land.y; vPhoto = uv;
if (cut.x >= 0.0) {
  float angle = risenBy() * 1.36;
  float tall = max(0.0, land.y) * reach.y;
  transformed = vec3((uv.x - 0.5) * reach.x, 0.016 - 0.003 * layer + tall * sin(angle), (land.x - 0.5) * reach.y - tall * cos(angle) - land.z * 0.4 * sin(angle));
}`
const seenParts = `varying float vRise;
varying float vLayer;
varying float vTall;
varying vec2 vPhoto;
uniform sampler2D hidden;
`
const onlyRisen =
  "if (vRise >= 0.0 && (vTall < -0.01 || vPhoto.x < 0.0 || vPhoto.x > 1.0 || vPhoto.y < 0.0 || vPhoto.y > 1.0)) discard;"

function placed(shader: Shader, { width, height }: Reach, map: Texture) {
  shader.uniforms.reach = { value: [width, height] }
  shader.uniforms.hidden = { value: map }
  shader.vertexShader = parts + swapped(shader.vertexShader, "#include <begin_vertex>", stood)
}

function lit(shader: Shader) {
  shader.vertexShader = swapped(
    shader.vertexShader,
    "#include <beginnormal_vertex>",
    "#include <beginnormal_vertex>\nif (cut.x >= 0.0) objectNormal = normalize(mix(vec3(0.0, 1.0, 0.0), normal, clamp(cut.x, 0.0, 1.0)));",
  )
  shader.fragmentShader = `${seenParts}${swapped(
    shader.fragmentShader,
    "#include <map_fragment>",
    `${onlyRisen}
    #include <map_fragment>
    if (vLayer > 0.5) diffuseColor.rgb = texture2D(hidden, vPhoto).rgb;
    if (vRise < 0.0) { gl_FragColor = vec4(diffuseColor.rgb, 1.0); return; }
    diffuseColor.rgb *= ${paperWhite.toFixed(2)};`,
  )}`
}

export async function worldOf(material: Material, sources: Sources): Promise<Solid> {
  const { depth, empty } = material.made ?? {}
  const [photo, near, painted] = await allOf<readonly [ImageBitmap, ImageBitmap | null, ImageBitmap | null]>(
    [
      wholeOf(material, sources),
      depth === undefined ? null : sources.image(depth),
      empty === undefined ? null : sources.image(empty),
    ],
    (each) => each?.close(),
  )
  const land = landOf(fieldOf(photo, near), painted === null ? reachAlone : reachPainted)
  const sides = within(photo)
  const reach = { width: sides.width * 2, height: sides.height * 2 }
  const map = textureOf(drawnTo(photo, sharpest))
  const hidden = textureOf(painted === null ? paintedBehind(photo, land) : drawnTo(painted, sharpest / 2))
  for (const texture of [map, hidden]) texture.wrapS = texture.wrapT = MirroredRepeatWrapping
  const { canvas: paper, inner } = framed(photo)
  const made = new Map([...new Set(steps)].map((step) => [step, landMesh(land, reach, step)]))
  const meshes = steps.map((step) => made.get(step)!)
  const bare = drawnTo(photo, sharpest)
  const risen = maskOf(land, (at) => risenAt(land, at))
  bare.getContext("2d")!.drawImage(risen, 0, 0, bare.width, bare.height)
  const whole = textureOf(paper)
  const hole = textureOf(framed(bare).canvas)
  for (const each of [photo, near, painted]) each?.close()
  const skin = look({
    key: "world",
    map,
    roughness: 0.8,
    side: DoubleSide,
    leak: 0.35,
    extend(shader) {
      placed(shader, reach, hidden)
      lit(shader)
    },
  })
  const shadow = shade((shader) => {
    placed(shader, reach, hidden)
    shader.fragmentShader = seenParts + swapped(shader.fragmentShader, "#include <map_fragment>", onlyRisen)
  }, "world-shade")
  const surface = cardOf(whole, hole)
  return {
    skin,
    shade: shadow,
    flesh: null,
    card: { surface, width: reach.width / inner.width, height: reach.height / inner.height },
    meshes,
    sheet: true,
    world: new Box3(
      new Vector3(-reach.width / 2, 0, -reach.height / 2),
      new Vector3(reach.width / 2, Math.max(0.02, highest(land) * reach.height), reach.height / 2),
    ),
    screen: null,
    fit: 1,
    tall: reach.height / reach.width,
    foot: 0,
    top: reach.height / 2,
    box: new Box3(
      new Vector3(-reach.width / 2, -reach.height / 2, -0.02),
      new Vector3(reach.width / 2, reach.height / 2, 0.02),
    ),
    free() {
      for (const held of [skin, shadow, surface, map, hidden, whole, hole, ...meshes]) held.dispose()
    },
  }
}
