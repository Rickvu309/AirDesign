import { isText, type Layer, type TextLayer } from "../layers.js"

const aside = ["Key", "Header"]

export function tableOf(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const children = (parent: Layer | undefined) =>
    layers.filter((layer) => parent !== undefined && layer.parent === parent.id)
  const header = children(root).find(({ name }) => name === "Header")
  const columns = children(header)
    .filter(({ name }) => name !== "Highlight")
    .map(({ box }) => box)
    .toSorted((left, right) => left.x - right.x)
  const rows = children(root)
    .filter(({ name }) => !aside.includes(name))
    .map((row) => {
      const cells = children(row)
      const named = (column: string) => {
        const holder = cells.find(({ name }) => name === column)
        return children(holder).find((layer): layer is TextLayer => isText(layer))
      }
      return { box: row.box, first: cells.find(({ name }) => name !== "Highlight"), named }
    })
  return { header, columns, rows }
}

export function pitchesOf(rows: readonly { readonly box: Layer["box"] }[], size: (at: number) => number | undefined) {
  return rows.slice(1).flatMap((row, at) => {
    const font = size(at)
    return font === undefined || size(at + 1) === undefined ? [] : [(row.box.y - rows[at]!.box.y) / font]
  })
}
