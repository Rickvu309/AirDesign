import { facesUs, type Form, formOf } from "./body.js"
import { maskOf } from "./distance.js"
import { pictureOf, pixelsOf } from "./picture.js"

type Reach = { readonly around: number; readonly above: number }
type View = Reach & { readonly form: Form }

const reaches: Record<Form, Reach> = {
  flat: { around: 30, above: 25 },
  turned: { around: 35, above: 25 },
  soft: { around: 40, above: 40 },
}

const askew: Reach = { around: 12, above: 12 }

export function viewIn(mask: Uint8Array): View {
  const form = formOf(mask)
  return { form, ...(form === "flat" && !facesUs(mask) ? askew : reaches[form]) }
}

export const viewOf = (cut: ImageBitmap): View => viewIn(maskOf(pixelsOf(pictureOf(cut, false))))
