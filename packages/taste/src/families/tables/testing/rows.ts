import { isText, type Layer } from "../../../testing/layers.js"

export function tableRows(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const rows = layers.filter((row) => root !== undefined && row.parent === root.id && !isText(row))
  const cellsOf = (row: Layer) => layers.filter(({ parent }) => parent === row.id)
  return { root, header: rows[0], body: rows.slice(1), cellsOf }
}
