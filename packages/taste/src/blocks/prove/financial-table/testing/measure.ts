import type { Layer } from "../../../../testing/layers.js"

export const financialTable = {
  "financial-table-geometry": (layers: readonly Layer[]) => {
    const [label, first, ...rest] = layers.filter(({ name }) => name.startsWith("Header: "))
    if (label === undefined || first === undefined) return []
    const right = Math.max(first.box.x + first.box.w, ...rest.map(({ box }) => box.x + box.w))
    return [((first.box.x - label.box.x) / (right - label.box.x)) * 100]
  },
}
