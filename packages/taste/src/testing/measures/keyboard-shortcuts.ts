import { isText, type Layer, type TextLayer } from "../layers.js"
import { itemsOf } from "./marks.js"

const median = (values: readonly number[]) => {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

const keycaps = (layers: readonly Layer[]) => layers.filter(isText).filter(({ name }) => name.startsWith("Key "))

const rowsOf = (layers: readonly Layer[]) => {
  const rows = itemsOf(layers, "Shortcut")
  const within = (row: Layer, layer: Layer): boolean => {
    const parent = layers.find(({ id }) => id === layer.parent)
    return parent !== undefined && (parent.id === row.id || within(row, parent))
  }
  return rows.map((row) => ({
    row,
    action: layers.filter(isText).find((layer) => layer.name === "Action" && layer.parent === row.id),
    keys: keycaps(layers).filter((layer) => within(row, layer)),
  }))
}

function togetherGaps(layers: readonly Layer[], keys: readonly TextLayer[]) {
  const thens = layers.filter(({ name }) => name.startsWith("Then "))
  const sorted = keys.toSorted((a, b) => a.box.x - b.box.x)
  return sorted.slice(1).flatMap((key, at) => {
    const before = sorted[at]!
    const end = before.box.x + before.box.w
    const split = thens.some(({ parent, box }) => parent === key.parent && box.x >= end && box.x < key.box.x)
    return split ? [] : [(key.box.x - end) / key.fontSize]
  })
}

export const keyboardShortcuts = {
  "shortcuts-key-action-size": (layers: readonly Layer[]) =>
    rowsOf(layers).flatMap(({ action, keys }) =>
      action === undefined ? [] : keys.map((key) => key.fontSize / action.fontSize),
    ),
  "shortcuts-keycap-height": (layers: readonly Layer[]) => keycaps(layers).map(({ box, fontSize }) => box.h / fontSize),
  "shortcuts-keycap-narrowest": (layers: readonly Layer[]) => {
    const all = keycaps(layers)
    return all.length === 0 ? [] : [Math.min(...all.map(({ box }) => box.w / box.h))]
  },
  "shortcuts-combo-gap": (layers: readonly Layer[]) => rowsOf(layers).flatMap(({ keys }) => togetherGaps(layers, keys)),
  "shortcuts-row-pitch": (layers: readonly Layer[]) => {
    const rows = rowsOf(layers)
    const lowest = Math.min(...rows.map(({ row }) => row.box.h))
    const pitches = rows.slice(1).flatMap(({ row, action }, at) => {
      const above = rows[at]!
      const sameGroup = above.row.parent === row.parent
      return sameGroup && above.row.box.h === lowest && action !== undefined
        ? [(row.box.y - above.row.box.y) / action.fontSize]
        : []
    })
    return pitches.length === 0 ? [] : [median(pitches)]
  },
}
