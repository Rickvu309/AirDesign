import type { Layer } from "../layers.js"
import { cardsOf, gapsOf } from "./card-columns.js"

export const vendorShortlist = {
  "vendor-shortlist-gutter-share": (layers: readonly Layer[]) => {
    const cards = cardsOf(layers)
    return gapsOf(cards).map((gap, at) => gap / cards[at]!.w)
  },
}
