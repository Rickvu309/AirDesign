import { Box3, type BufferGeometry, Vector3 } from "three"
import type { Material } from "../film.js"
import { cells, distanceInside, softened } from "./distance.js"
import { bledOver, pictureOf, pixelsOf } from "./picture.js"
import { type Skins, skinsOf } from "./skins.js"
import { solidMesh } from "./solid-mesh.js"

export type Solid = Skins & {
  readonly meshes: readonly BufferGeometry[]
  readonly fit: number
  readonly tall: number
  readonly foot: number
  readonly top: number
  readonly box: Box3
}

export type Media = (id: string) => Promise<Blob>

const meshSteps = [2, 4, 16, 32]
const seen = 110

const imageOf = async (media: Media, id: string): Promise<ImageBitmap> => createImageBitmap(await media(id))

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

function heightOf(inside: Float32Array, mask: Uint8Array, thick: number, deepest: number, depth: ImageData | null) {
  const body = softened(inside, 16)
  const relief = reliefFrom(depth, mask)
  const rim = Math.max(10, deepest * 0.34)
  const height = new Float32Array(cells * cells)
  for (let at = 0; at < height.length; at++) {
    if (!mask[at]) continue
    const rise = 1 - Math.min(1, inside[at]! / rim)
    const round = Math.sqrt(1 - rise * rise)
    const full = Math.sqrt(Math.min(1, body[at]! / deepest))
    height[at] = Math.max(0.004, thick * round * (0.42 + 0.58 * full + relief(at)))
  }
  return softened(height, 5).map((high, at) => (mask[at] ? high : 0))
}

const unit = (at: number) => (at / cells) * 2 - 1

export async function solidOf(material: Material, media: Media): Promise<Solid> {
  const [image, depthImage] = await Promise.all([
    imageOf(media, material.face ?? material.cut),
    material.depth === undefined ? null : imageOf(media, material.depth),
  ])
  const picture = pictureOf(image, material.face !== undefined)
  const { data } = pixelsOf(picture)
  const mask = Uint8Array.from({ length: cells * cells }, (_, at) => (data[at * 4 + 3]! > seen ? 1 : 0))
  if (!mask.includes(1)) throw new Error("empty picture")
  const inside = distanceInside(mask)
  const beyond = distanceInside(mask.map((is) => 1 - is))
  const outline = softened(
    inside.map((far, at) => (mask[at] ? far - 0.5 : 0.5 - beyond[at]!)),
    2,
  )
  const { left, right, top, bottom, deepest } = extentOf(inside)
  const height = heightOf(inside, mask, material.thick, deepest, depthImage === null ? null : pixelsOf(depthImage))
  image.close()
  depthImage?.close()
  return {
    ...skinsOf(material, picture, bledOver(picture), height),
    meshes: meshSteps.map((step) => solidMesh(height, outline, step)),
    fit: Math.min(1, 1.25 / (unit(bottom) - unit(top))),
    tall: (bottom - top) / (right - left),
    foot: -unit(bottom + 1),
    top: -unit(top),
    box: new Box3(
      new Vector3(unit(left), -unit(bottom), -material.thick),
      new Vector3(unit(right), -unit(top), material.thick),
    ),
  }
}
