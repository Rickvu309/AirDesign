import type { Layer } from "../layers.js"
import { itemsOf, median } from "./marks.js"

export const systemContext = {
  "system-context-target-width": (layers: readonly Layer[]) => {
    const target = layers.find(({ name }) => name === "System in scope")
    const widths = itemsOf(layers, "Neighbour").map(({ box }) => box.w)
    return target === undefined || widths.length === 0 ? [] : [(target.box.w / median(widths)) * 100]
  },
}
