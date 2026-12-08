import type { Layer } from "../../../../testing/layers.js"
import { balanceOf, cardsOf, gapsOf } from "../../../../testing/measures/card-columns.js"

export const scenarioComparison = {
  "scenario-case-balance": (layers: readonly Layer[]) => balanceOf(cardsOf(layers)),
  "scenario-gutter-share": (layers: readonly Layer[]) => {
    const cards = cardsOf(layers)
    if (cards.length < 2) return []
    const union = cards.at(-1)!.x + cards.at(-1)!.w - cards[0]!.x
    return gapsOf(cards).map((gap) => (gap / union) * 100)
  },
}
