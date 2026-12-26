import { Box3, type BufferGeometry, Vector3 } from "three"
import type { Material } from "../film.js"
import type { Act } from "../stage/act.js"
import type { RoundPhoto } from "../round/round.js"
import { cells, distanceInside, maskOf, outlineOf, softened } from "./distance.js"
import { bledOver, pictureOf, pixelsOf, type Screen, screenOn } from "./picture.js"
import { type Card, madePrint, realPrint, skinsOf, type Surface } from "./skins.js"
import { allOf, type Sources, wholeOf } from "./sources.js"
import { solidMeshes } from "./solid-mesh.js"

export type Solid = Surface & {
  readonly meshes: readonly BufferGeometry[]
  readonly flesh: Surface | null
  readonly card: Card | null
  readonly sheet: boolean
  readonly world: Box3 | null
  readonly screen: Screen | null
  readonly act?: Act
  readonly round?: RoundPhoto
  readonly fit: number
  readonly tall: number
  readonly foot: number
  readonly top: number
  readonly box: Box3
  readonly free: () => void
}

const blockShare = 0.995
const blockRim = 7

type Extent = { left: number; right: number; top: number; bottom: number; deepest: number }

function extentOf(inside: Float32Array): Extent {
  const extent = { left: cells, right: 0, top: cells, bottom: 0, deepest: 0 }
  for (let at = 0; at < inside.length; at++) {
    if (inside[at] === 0) continue
    const x = at % cells
    const y = Math.floor(at / cells)
    extent.left = Math.min(extent.left, x)
    extent.right = Math.max(extent.right, x)
    extent.top = Math.min(extent.top, y)
    extent.bottom = Math.max(extent.bottom, y)
    extent.deepest = Math.max(extent.deepest, inside[at]!)
  }
  return extent
}

function reliefFrom(depth: ImageData | null, mask: Uint8Array): (at: number) => number {
  if (depth === null) return () => 0
  let sum = 0
  let count = 0
  for (let at = 0; at < mask.length; at++)
    if (mask[at]) {
      sum += depth.data[at * 4]!
      count++
    }
  const middle = sum / Math.max(1, count)
  return (at) => ((depth.data[at * 4]! - middle) / 255) * 0.3
}

function heightOf(
  inside: Float32Array,
  mask: Uint8Array,
  { deepest, left, right, top, bottom }: Extent,
  thick: number,
  depth: ImageData | null,
) {
  const area = (right - left + 1) * (bottom - top + 1)
  const block = depth === null && mask.reduce((sum, is) => sum + is, 0) > area * blockShare
  const body = softened(inside, 16)
  const relief = reliefFrom(depth, mask)
  const rim = block ? blockRim : Math.max(10, deepest * 0.34)
  const height = new Float32Array(cells * cells)
  for (let at = 0; at < height.length; at++) {
    if (!mask[at]) continue
    const rise = 1 - Math.min(1, inside[at]! / rim)
    const round = Math.sqrt(1 - rise * rise)
    const full = Math.sqrt(Math.min(1, body[at]! / deepest))
    height[at] = Math.max(0.004, thick * round * (block ? 1 : 0.42 + 0.58 * full + relief(at)))
  }
  return softened(height, 5).map((high, at) => (mask[at] ? high : 0))
}

const unit = (at: number) => (at / cells) * 2 - 1

export const hasOwnPrint = ({ made, face }: Material): boolean =>
  face === undefined && made?.cut !== undefined && made.empty !== undefined

export async function solidOf(material: Material, sources: Sources, leaves = false): Promise<Solid> {
  const { made = {}, face } = material
  const { cut, empty, depth } = made
  const { image: read } = sources
  const shaped = face ?? cut
  const [image, deep, photo, hole] = await allOf<readonly [ImageBitmap, ...(ImageBitmap | null)[]]>(
    [
      shaped === undefined ? wholeOf(material, sources) : read(shaped),
      depth === undefined ? null : read(depth),
      leaves ? wholeOf(material, sources) : null,
      leaves && empty !== undefined ? read(empty) : null,
    ],
    (each) => each?.close(),
  )
  const picture = pictureOf(image, face !== undefined)
  const mask = maskOf(pixelsOf(picture))
  if (!mask.includes(1)) throw new Error("empty picture")
  const inside = distanceInside(mask)
  const outline = outlineOf(mask, inside)
  const extent = extentOf(inside)
  const { left, right, top, bottom } = extent
  const height = heightOf(inside, mask, extent, material.thick, deep == null ? null : pixelsOf(pictureOf(deep, false)))
  const paper = photo == null || hole == null ? madePrint(picture, material) : realPrint(photo, hole)
  const sides = { width: image.width, height: image.height }
  for (const each of [image, deep, photo, hole]) each?.close()
  const bled = bledOver(picture)
  const { free, ...skins } = skinsOf(material, paper, picture, bled, height)
  const meshes = solidMeshes(height, outline)
  return {
    ...skins,
    meshes,
    sheet: false,
    world: null,
    screen: shaped === undefined ? screenOn(skins.skin.map!, bled, sides) : null,
    fit: Math.min(1, 1.25 / (unit(bottom) - unit(top))),
    tall: (bottom - top) / (right - left),
    foot: -unit(bottom + 1),
    top: -unit(top),
    box: new Box3(
      new Vector3(unit(left), -unit(bottom), -material.thick),
      new Vector3(unit(right), -unit(top), material.thick),
    ),
    free() {
      free()
      for (const mesh of meshes) mesh.dispose()
    },
  }
}
