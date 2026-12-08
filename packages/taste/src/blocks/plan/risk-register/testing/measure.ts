import type { Layer } from "../../../../testing/layers.js"
import { headerCells } from "../../../../testing/measures/marks.js"

export const riskRegister = {
  "risk-register-name-share": (layers: readonly Layer[]) => {
    const columns = headerCells(layers)
    const risk = columns.find(({ name }) => name === "Risk")
    const next = columns.find(({ name }) => name === "Rating")
    if (risk === undefined || next === undefined) return []
    const left = Math.min(...columns.map(({ box }) => box.x))
    const right = Math.max(...columns.map(({ box }) => box.x + box.w))
    return [((next.box.x - risk.box.x) / (right - left)) * 100]
  },
}
