import { Matrix4 } from "three"
import type { Material } from "../film.js"
import { type Standing, standingOf } from "../leap/standing.js"
import type { Shine } from "../light/evened.js"
import { pixelsIn } from "./picture.js"
import { type Solid, solidOf } from "./solid.js"
import { type Sources, wholeOf } from "./sources.js"

const measured = 700
const finest = 1400

export type Pixels = Pick<ImageData, "data" | "width" | "height">
export type Cropped = { readonly pixels: Pixels; readonly upright: Standing; readonly solid: Solid }

export async function croppedOf(material: Material, sources: Sources, shine?: Shine): Promise<Cropped> {
  const { cut = material.id } = material.made ?? {}
  const thing = await (material.made?.cut === undefined ? wholeOf(material, sources) : sources.image(cut))
  const small = Math.min(1, measured / Math.max(thing.width, thing.height))
  const pixels = pixelsIn(thing, Math.round(thing.width * small), Math.round(thing.height * small))
  const upright = standingOf(pixels, pixels)
  const { box } = upright
  const squared = async () => {
    const [x, y, side] = [box.x - box.half, box.y - box.half, 2 * box.half].map((part) =>
      Math.round(part * thing.width),
    )
    return createImageBitmap(thing, x!, y!, side!, side!, {
      resizeWidth: Math.min(side!, finest),
      resizeHeight: Math.min(side!, finest),
      resizeQuality: "high",
    })
  }
  const solid = await solidOf({ ...material, made: { cut } }, { ...sources, image: squared }, "placed", shine)
  thing.close()
  return { pixels, upright, solid }
}

export function ownPlace({ body: { left, right, low, high }, lean }: Pick<Standing, "body" | "lean">, tall: number) {
  const size = tall / (high - low)
  return new Matrix4()
    .makeRotationZ(lean)
    .premultiply(new Matrix4().makeTranslation(-(left + right) / 2, -(low + high) / 2, 0))
    .premultiply(new Matrix4().makeScale(size, size, size))
}
