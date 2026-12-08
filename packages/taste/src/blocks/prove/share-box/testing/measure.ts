import { isText, type Layer } from "../../../../testing/layers.js"

const slideWidth = 1920

const bars = (layers: readonly Layer[]) =>
  layers
    .filter(({ name }) => name === "Bar")
    .flatMap((bar) => {
      const figure = layers.filter(isText).find(({ name }) => name === "Share label")
      return figure === undefined ? [] : [{ bar, figure }]
    })

export const shareBox = {
  "share-bar-thickness": (layers: readonly Layer[]) =>
    bars(layers).map(({ bar, figure }) => bar.box.h / figure.fontSize),
  "share-bar-length": (layers: readonly Layer[]) => bars(layers).map(({ bar }) => (bar.box.w / slideWidth) * 100),
}
