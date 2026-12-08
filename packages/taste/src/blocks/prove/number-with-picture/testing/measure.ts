import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const figures = (layers: readonly Layer[]) => itemsOf(layers.filter(isText), "Figure")

export const numberWithPicture = {
  "npic-figure-size": (layers: readonly Layer[]) => figures(layers).map(({ fontSize }) => fontSize),
  "npic-picture-ratio": (layers: readonly Layer[]) => {
    const picture = layers.find(({ name }) => name === "Picture")
    return picture === undefined ? [] : figures(layers).map(({ fontSize }) => picture.box.h / fontSize)
  },
}
