import { isText, type Layer } from "../layers.js"

const figures = (layers: readonly Layer[]) => layers.filter(isText).filter(({ name }) => name.startsWith("Figure "))

export const numberWithPicture = {
  "npic-figure-size": (layers: readonly Layer[]) => figures(layers).map(({ fontSize }) => fontSize),
  "npic-picture-ratio": (layers: readonly Layer[]) => {
    const picture = layers.find(({ name }) => name === "Picture")
    return picture === undefined ? [] : figures(layers).map(({ fontSize }) => picture.box.h / fontSize)
  },
}
