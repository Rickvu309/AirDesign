import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const across = (layers: readonly Layer[]) => itemsOf(layers, "Step").toSorted((a, b) => a.box.x - b.box.x)

export const maturityLadder = {
  "mat-level-count": (layers: readonly Layer[]) => [itemsOf(layers, "Step").length],
  "mat-step-evenness": (layers: readonly Layer[]) => {
    const steps = across(layers)
    const rises = steps.slice(1).map(({ box }, at) => steps[at]!.box.y - box.y)
    return rises.length === 0 ? [] : [Math.min(...rises) / Math.max(...rises)]
  },
}
