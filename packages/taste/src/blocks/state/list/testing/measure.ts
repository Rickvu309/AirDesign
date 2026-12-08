import { isText, type Layer } from "../../../../testing/layers.js"

export const list = {
  "list-width-share": (layers: readonly Layer[], slide: { readonly w: number }) =>
    layers
      .filter(isText)
      .filter(({ name }) => name === "Items")
      .map(({ box }) => (box.w / slide.w) * 100),
}
