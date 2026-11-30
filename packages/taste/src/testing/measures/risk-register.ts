import type { Layer } from "../layers.js"

function headColumns(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const header = layers.find(({ parent, name }) => root !== undefined && parent === root.id && name === "Header")
  return header === undefined
    ? []
    : layers.filter(({ parent }) => parent === header.id).map(({ name, box }) => ({ name, box }))
}

export const riskRegister = {
  "risk-register-name-share": (layers: readonly Layer[]) => {
    const columns = headColumns(layers)
    const risk = columns.find(({ name }) => name === "Risk")
    const next = columns.find(({ name }) => name === "Rating")
    if (risk === undefined || next === undefined) return []
    const left = Math.min(...columns.map(({ box }) => box.x))
    const right = Math.max(...columns.map(({ box }) => box.x + box.w))
    return [((next.box.x - risk.box.x) / (right - left)) * 100]
  },
}
