import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const stageGate = {
  "sg-gate-count": (layers: readonly Layer[]) => [itemsOf(layers, "Diamond").length],
  "sg-stage-count": (layers: readonly Layer[]) => [itemsOf(layers, "Stage").length],
}
