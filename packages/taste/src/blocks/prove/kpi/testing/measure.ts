import { isText, type Layer } from "../../../../testing/layers.js"

const figures = (layers: readonly Layer[]) => {
  const texts = layers.filter(isText)
  return texts
    .filter(({ name }) => name === "Number")
    .flatMap((number) => {
      const label = texts.find(({ parent, name }) => parent === number.parent && name === "Measure")
      return label === undefined ? [] : [{ number, label }]
    })
}

export const kpi = {
  "kpi-number-size": (layers: readonly Layer[]) => figures(layers).map(({ number }) => number.fontSize),
  "kpi-number-label-ratio": (layers: readonly Layer[]) =>
    figures(layers).map(({ number, label }) => number.fontSize / label.fontSize),
  "kpi-label-gap": (layers: readonly Layer[]) =>
    figures(layers).map(({ number, label }) => (label.box.y - (number.box.y + number.box.h)) / label.fontSize),
}
