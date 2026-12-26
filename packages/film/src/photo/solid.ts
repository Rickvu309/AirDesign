import { Box3, type BufferGeometry, Vector3 } from "three"
import type { Material } from "../film.js"
import type { Shine } from "../light/evened.js"
import type { Act } from "../stage/act.js"
import type { RoundPhoto } from "../round/round.js"
import { type Body, bodyOf, type Form, formOf } from "./body.js"
import { cells, distanceInside, maskOf, outlineOf } from "./distance.js"
import { bledOver, pictureOf, pixelsOf, type Screen, screenOn } from "./picture.js"
import { type Card, madePrint, realPrint, skinsOf, type Surface } from "./skins.js"
import { sidesOf } from "./sides.js"
import { viewIn } from "./view.js"
import { allOf, type Sources, wholeOf } from "./sources.js"
import { solidMeshes } from "./solid-mesh.js"
import { trimmed } from "./trim.js"

export type Solid = Surface & {
  readonly meshes: readonly BufferGeometry[]
  readonly flesh: Surface | null
  readonly card: Card | null
  readonly sheet: boolean
  readonly world: Box3 | null
  readonly screen: Screen | null
  readonly act?: Act
  readonly round?: RoundPhoto
  readonly form?: Form
  readonly reach?: number
  readonly lost?: readonly string[]
  readonly fit: number
  readonly tall: number
  readonly foot: number
  readonly top: number
  readonly box: Box3
  readonly free: () => void
}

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

const within = (mask: Uint8Array, { height, back }: Body) =>
  [height, back.height].map((field) => field.map((high, at) => (mask[at] ? high : 0)))

const unit = (at: number) => (at / cells) * 2 - 1

export const hasOwnPrint = ({ made, face }: Material): boolean =>
  face === undefined && made?.cut !== undefined && made.empty !== undefined

type Use = "leaves" | "alone" | "placed"

export async function solidOf(
  material: Material,
  sources: Sources,
  use: Use = "placed",
  shine?: Shine,
): Promise<Solid> {
  const { made = {}, face } = material
  const { cut, empty, depth } = made
  const { image: read } = sources
  const shaped = face ?? cut
  const leaves = use === "leaves"
  const [shown, depths, photo, hole] = await allOf<readonly [ImageBitmap, ...(ImageBitmap | null)[]]>(
    [
      shaped === undefined ? wholeOf(material, sources) : read(shaped),
      depth === undefined ? null : read(depth),
      leaves ? wholeOf(material, sources) : null,
      leaves && empty !== undefined ? read(empty) : null,
    ],
    (each) => each?.close(),
  )
  const alone = use === "alone" && face === undefined && shaped !== undefined
  const [image, deep] = alone ? await trimmed(shown, depths ?? null) : [shown, depths]
  const picture = pictureOf(image, face !== undefined)
  const pixels = pixelsOf(picture)
  const mask = maskOf(pixels)
  if (!mask.includes(1)) {
    for (const each of [image, deep, photo, hole]) each?.close()
    throw new Error("empty picture")
  }
  const inside = distanceInside(mask)
  const outline = outlineOf(mask, inside, pixels)
  const extent = extentOf(inside)
  const { left, right, top, bottom } = extent
  const relief = reliefFrom(deep == null ? null : pixelsOf(pictureOf(deep, false)), mask)
  const form = face === undefined ? formOf(mask) : "soft"
  const body = bodyOf({ mask, inside, thick: material.thick }, form, relief)
  const { height } = body
  const paper = photo == null || hole == null ? madePrint(picture, material) : realPrint(photo, hole)
  const sides = { width: image.width, height: image.height }
  for (const each of [image, deep, photo, hole]) each?.close()
  const bled = bledOver(picture)
  const walls = sidesOf(inside, form)
  walls.follow(pixels)
  const { free, ...skins } = skinsOf(material, paper, bled, within(mask, body), walls.texture, form, shine)
  const screen = screenOn(skins.skin.map!, bled, sides)
  const small = new OffscreenCanvas(cells, cells).getContext("2d", { willReadFrequently: true })!
  const meshes = solidMeshes({
    height,
    outline,
    ...(form === "flat" && { rim: body.rim, back: body.back }),
    ...(form === "turned" && { rows: body.rows }),
  })
  return {
    ...skins,
    meshes,
    sheet: false,
    form,
    reach: viewIn(mask).around,
    world: null,
    screen:
      shaped !== undefined
        ? null
        : {
            ...screen,
            paint(draw) {
              screen.paint(draw)
              small.drawImage(bled, 0, 0, cells, cells)
              walls.follow(small.getImageData(0, 0, cells, cells))
            },
          },
    fit: Math.min(1, 1.25 / (unit(bottom) - unit(top))),
    tall: (bottom - top) / (right - left),
    foot: -unit(bottom + 1),
    top: -unit(top),
    box: new Box3(new Vector3(unit(left), -unit(bottom), -body.deep), new Vector3(unit(right), -unit(top), body.deep)),
    free() {
      free()
      for (const mesh of meshes) mesh.dispose()
    },
  }
}
