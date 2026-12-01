import type { Layer } from "../layers.js"
import { balanceOf, cardsOf } from "./card-columns.js"

export const testResult = {
  "test-result-arm-balance": (layers: readonly Layer[]) => balanceOf(cardsOf(layers)),
}
