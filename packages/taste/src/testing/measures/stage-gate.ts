import type { Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

export const stageGate = {
  "sg-gate-count": (layers: readonly Layer[]) => [itemsOf(layers, "Diamond").length],
  "sg-stage-count": (layers: readonly Layer[]) => [itemsOf(layers, "Stage").length],
}
