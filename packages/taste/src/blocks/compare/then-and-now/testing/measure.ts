import type { Layer } from "../../../../testing/layers.js"
import { balanceOf, cardsOf, gapsOf } from "../../../../testing/measures/card-columns.js"

export const thenAndNow = {
  "thennow-generation-balance": (layers: readonly Layer[]) => balanceOf(cardsOf(layers)),
  "thennow-gutter-share": (layers: readonly Layer[]) => {
    const cards = cardsOf(layers)
    return gapsOf(cards).map((gap, at) => (gap / (cards[at + 1]!.x + cards[at + 1]!.w - cards[at]!.x)) * 100)
  },
}
