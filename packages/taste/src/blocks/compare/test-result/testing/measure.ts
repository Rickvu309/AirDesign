import type { Layer } from "../../../../testing/layers.js"
import { balanceOf, cardsOf } from "../../../../testing/measures/card-columns.js"

export const testResult = {
  "test-result-arm-balance": (layers: readonly Layer[]) => balanceOf(cardsOf(layers)),
}
