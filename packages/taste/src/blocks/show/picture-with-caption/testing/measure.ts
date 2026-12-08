import { isText, type Layer } from "../../../../testing/layers.js"

const pairs = (layers: readonly Layer[]) =>
  layers
    .filter(({ name }) => name.endsWith(" picture"))
    .flatMap((picture) => {
      const caption = layers.filter(isText).find(({ name }) => name === picture.name.replace(/ picture$/, " caption"))
      return caption === undefined ? [] : [{ picture, caption }]
    })

export const pictureWithCaption = {
  "picture-caption-height-share": (layers: readonly Layer[], slide: { readonly h: number }) =>
    pairs(layers).map(({ picture }) => (picture.box.h / slide.h) * 100),
  "picture-caption-size": (layers: readonly Layer[]) => pairs(layers).map(({ caption }) => caption.fontSize),
  "picture-caption-gap": (layers: readonly Layer[]) =>
    pairs(layers).map(({ picture, caption }) => (caption.box.y - (picture.box.y + picture.box.h)) / caption.fontSize),
  "picture-caption-width-share": (layers: readonly Layer[]) =>
    pairs(layers).map(({ picture, caption }) => (caption.box.w / picture.box.w) * 100),
}
