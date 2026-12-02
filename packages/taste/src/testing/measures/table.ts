import { isText, type Layer } from "../layers.js"

export function tableRows(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const rows = layers.filter((row) => root !== undefined && row.parent === root.id && !isText(row))
  const cellsOf = (row: Layer) => layers.filter(({ parent }) => parent === row.id)
  return { root, header: rows[0], body: rows.slice(1), cellsOf }
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

export const table = {
  "table-row-pitch": (layers: readonly Layer[]) => {
    const { body, cellsOf } = tableRows(layers)
    const lowest = Math.min(...body.map(({ box }) => box.h))
    const single = body.filter(({ box }) => box.h === lowest)
    const size = cellsOf(single[0]!).find(isText)?.fontSize
    const pitches = single.slice(1).flatMap((row, at) => {
      const above = single[at]!
      return body.indexOf(row) === body.indexOf(above) + 1 ? [row.box.y - above.box.y] : []
    })
    return size === undefined || pitches.length === 0 ? [] : [median(pitches) / size]
  },
  "table-label-share": (layers: readonly Layer[]) => {
    const { root, header, cellsOf } = tableRows(layers)
    const first = header === undefined ? undefined : cellsOf(header)[0]
    return root === undefined || first === undefined ? [] : [(first.box.w / root.box.w) * 100]
  },
}
