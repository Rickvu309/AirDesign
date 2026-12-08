import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const figures = (layers: readonly Layer[]) => {
  const texts = layers.filter(isText)
  return itemsOf(texts, "Number").flatMap((number) => {
    const label = itemsOf(texts, "Label").find(({ parent }) => parent === number.parent)
    return label === undefined ? [] : [{ number, label }]
  })
}

export const statStrip = {
  "strip-figure-size": (layers: readonly Layer[]) => figures(layers).map(({ number }) => number.fontSize),
  "strip-figure-label-ratio": (layers: readonly Layer[]) =>
    figures(layers).map(({ number, label }) => number.fontSize / label.fontSize),
}
