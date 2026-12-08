import { isText, type Layer } from "../../../../testing/layers.js"

const aside = ["Key", "Header"]

function ratedRows(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  if (root === undefined) return []
  const under = (holder: Layer): readonly Layer[] => {
    const kids = layers.filter(({ parent }) => parent === holder.id)
    return [...kids, ...kids.flatMap(under)]
  }
  return layers
    .filter(({ parent, name }) => parent === root.id && !aside.includes(name))
    .flatMap((row) => {
      const held = under(row)
      const label = held.find((layer) => layer.name === "Name" && isText(layer))
      if (label === undefined || !isText(label) || label.lines > 1) return []
      return [{ band: row.box.h, size: label.fontSize, marks: held.filter((layer) => layer.name === "Rating") }]
    })
}

export const scorecard = {
  "scorecard-mark-size": (layers: readonly Layer[]) =>
    ratedRows(layers).flatMap(({ size, marks }) =>
      marks.filter((mark) => !isText(mark)).map((mark) => mark.box.h / size),
    ),
  "scorecard-row-height": (layers: readonly Layer[]) =>
    ratedRows(layers)
      .filter(({ marks }) => marks.length > 0)
      .map(({ band, size }) => band / size),
}
