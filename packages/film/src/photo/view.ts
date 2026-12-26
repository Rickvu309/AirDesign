import { facesUs, type Form, formOf } from "./body.js"
import { maskOf } from "./distance.js"
import { fourSides } from "./loft.js"
import { outlineIn } from "./outline.js"
import { pictureOf, pixelsOf } from "./picture.js"

type Reach = { readonly around: number; readonly above: number }
type View = Reach & { readonly form: Form }

const reaches: Record<Form, Reach> = {
  flat: { around: 30, above: 25 },
  turned: { around: 35, above: 25 },
  soft: { around: 40, above: 40 },
}

export const askewReach = 12
const askew: Reach = { around: askewReach, above: askewReach }

export function viewIn(mask: Uint8Array): View {
  const form = formOf(mask)
  return { form, ...(form === "flat" && !facesUs(mask) ? askew : reaches[form]) }
}

type Turned<Shown> = { readonly cut: Shown; readonly turn: number }

const allAround = { around: 180, above: 25 }
const widestGap = 180

export function viewAround(front: Uint8Array, sides: readonly Turned<Uint8Array>[]): View {
  const alone = viewIn(front)
  const turns = [0, ...sides.map(({ turn }) => ((turn % 360) + 360) % 360)].sort((a, b) => a - b)
  const gaps = turns.map((turn, at) => (turns[at + 1] ?? 360) - turn)
  if (Math.max(...gaps) <= widestGap) return { ...alone, ...allAround }
  const views = [{ cut: front, turn: 0 }, ...sides].map(({ cut, turn }) => ({ outline: outlineIn(cut), turn }))
  return fourSides(views) === null ? alone : { ...alone, ...allAround }
}

const maskIn = (cut: ImageBitmap) => maskOf(pixelsOf(pictureOf(cut, false)))

export const viewOf = (cut: ImageBitmap, sides: readonly Turned<ImageBitmap>[] = []): View =>
  viewAround(
    maskIn(cut),
    sides.map((side) => ({ cut: maskIn(side.cut), turn: side.turn })),
  )
