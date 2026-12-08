import type { Layer } from "../../../../testing/layers.js"
import { headerCells } from "../../../../testing/measures/marks.js"

const rows = /^Decision: /

export const decisionsNeeded = {
  "decisions-count": (layers: readonly Layer[]) => [layers.filter(({ name }) => rows.test(name)).length],
  "decisions-column-share": (layers: readonly Layer[]) => {
    const columns = headerCells(layers)
    const statements = columns.find(({ name }) => name === "Decision")
    if (statements === undefined || columns.length < 2) return []
    const left = Math.min(...columns.map(({ box }) => box.x))
    const right = Math.max(...columns.map(({ box }) => box.x + box.w))
    return [(statements.box.w / (right - left)) * 100]
  },
}
