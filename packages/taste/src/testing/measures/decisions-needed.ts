import type { Layer } from "../layers.js"

const rows = /^Decision [0-9]+$/

function headColumns(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const header = layers.find(({ parent, name }) => root !== undefined && parent === root.id && name === "Header")
  return header === undefined
    ? []
    : layers.filter(({ parent }) => parent === header.id).map(({ name, box }) => ({ name, box }))
}

export const decisionsNeeded = {
  "decisions-count": (layers: readonly Layer[]) => [layers.filter(({ name }) => rows.test(name)).length],
  "decisions-column-share": (layers: readonly Layer[]) => {
    const columns = headColumns(layers)
    const statements = columns.find(({ name }) => name === "Decision")
    if (statements === undefined || columns.length < 2) return []
    const left = Math.min(...columns.map(({ box }) => box.x))
    const right = Math.max(...columns.map(({ box }) => box.x + box.w))
    return [(statements.box.w / (right - left)) * 100]
  },
}
