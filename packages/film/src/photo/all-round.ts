import { Box3, type BufferAttribute } from "three"
import type { Material } from "../film.js"
import { formOf } from "./body.js"
import { maskOf } from "./distance.js"
import { fourSides, loftsOf } from "./loft.js"
import { outlineIn } from "./outline.js"
import { bledOver, pictureOf, pixelsIn, pixelsOf } from "./picture.js"
import { roundSkin, shade, slabs, textureOf } from "./skins.js"
import type { Solid } from "./solid.js"
import { allOf, type Sources, wholeOf } from "./sources.js"
import { trimmed } from "./trim.js"
import { squareOf, wrapped } from "./wrap.js"

type AllRound = Pick<Solid, "meshes" | "skin" | "shade" | "box" | "free"> & { readonly lost: readonly string[] }

const finest = 1400
const soft = 24

export async function allRoundOf(material: Material, sources: Sources): Promise<AllRound | null> {
  const { made = {}, sides = [] } = material
  const images = await allOf<readonly ImageBitmap[]>(
    [
      made.cut === undefined ? wholeOf(material, sources) : sources.image(made.cut),
      ...sides.map(({ cut }) => sources.image(cut)),
    ],
    (each) => each.close(),
  )
  const things = await allOf<readonly Awaited<ReturnType<typeof trimmed>>[]>(
    images.map(async (image) => trimmed(image, null)),
    ([image]) => image.close(),
  )
  const pictures = things.map(([image]) => pictureOf(image, false))
  for (const [image] of things) image.close()
  const masks = pictures.map((picture) => maskOf(pixelsOf(picture)))
  const views = masks.flatMap((mask, at) =>
    mask.includes(1) ? [{ at, outline: outlineIn(mask), turn: at === 0 ? 0 : sides[at - 1]!.turn }] : [],
  )
  const quarters = fourSides(views)
  if (quarters === null) return null
  const bled = views.map(({ at }) => bledOver(pictures[at]!))
  const pixels = bled.map((picture) => pixelsIn(picture, finest, finest))
  const square = squareOf(quarters, pixels, formOf(masks[0]!) === "turned")
  const map = textureOf(wrapped(quarters, pixels, pixelsIn(bled[0]!, soft, soft), square))
  const meshes = loftsOf(quarters, square)
  const surface = { skin: roundSkin(map), shade: shade(slabs, "round-shade") }
  return {
    ...surface,
    meshes,
    lost: views.length < masks.length ? ["Error: empty picture"] : [],
    box: new Box3().setFromBufferAttribute(meshes[0]!.getAttribute("position") as BufferAttribute),
    free() {
      for (const held of [map, surface.skin, surface.shade, ...meshes]) held.dispose()
    },
  }
}
