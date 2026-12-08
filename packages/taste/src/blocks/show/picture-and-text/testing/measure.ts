import type { Layer } from "../../../../testing/layers.js"

const parts = (layers: readonly Layer[]) => {
  const picture = layers.find(({ name }) => name === "Picture")
  const words = layers.find(({ name }) => name === "Points")
  return picture === undefined || words === undefined ? [] : [{ picture, words }]
}

export const pictureAndText = {
  "picture-text-picture-share": (layers: readonly Layer[], slide: { readonly w: number }) =>
    parts(layers).map(({ picture }) => (picture.box.w / slide.w) * 100),
  "picture-text-points": (layers: readonly Layer[]) =>
    layers.filter(({ name }) => name === "Point list").map(({ chars = "" }) => chars.split("\n").length),
  "picture-text-gap-share": (layers: readonly Layer[], slide: { readonly w: number }) =>
    parts(layers).map(({ picture, words }) => {
      const gap =
        picture.box.x >= words.box.x
          ? picture.box.x - (words.box.x + words.box.w)
          : words.box.x - (picture.box.x + picture.box.w)
      return (gap / slide.w) * 100
    }),
}
