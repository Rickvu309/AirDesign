import type { Layer } from "../layers.js"

const values = ["Baseline", "Progress to target"]

function headCells(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const header = layers.find(({ parent, name }) => root !== undefined && parent === root.id && name === "Header")
  return header === undefined
    ? []
    : layers.filter(({ parent }) => parent === header.id).map(({ name, box }) => ({ name, box }))
}

export const goalsAndMeasures = {
  "goals-and-measures-name-share": (layers: readonly Layer[]) => {
    const cells = headCells(layers)
    const first = cells.find(({ name }) => values.includes(name))
    if (first === undefined || cells.length === 0) return []
    const left = Math.min(...cells.map(({ box }) => box.x))
    const right = Math.max(...cells.map(({ box }) => box.x + box.w))
    return [((first.box.x - left) / (right - left)) * 100]
  },
}
