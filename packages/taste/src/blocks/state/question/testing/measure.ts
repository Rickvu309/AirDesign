import { isText, type Layer } from "../../../../testing/layers.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length
const askedOf = (layers: readonly Layer[]) => layers.filter(isText).filter(({ name }) => name === "Asked")

export const question = {
  "q-type-size": (layers: readonly Layer[]) => askedOf(layers).map(({ fontSize }) => fontSize),
  "q-words": (layers: readonly Layer[]) => askedOf(layers).map(({ chars }) => wordsIn(chars)),
  "q-lines": (layers: readonly Layer[]) => askedOf(layers).map(({ lines }) => lines),
  "q-width-share": (layers: readonly Layer[], slide: { readonly w: number }) =>
    askedOf(layers).map(({ box }) => (box.w / slide.w) * 100),
}
