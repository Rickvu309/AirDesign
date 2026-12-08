import { isText, type Layer } from "../../../../testing/layers.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length
const named = (layers: readonly Layer[], name: string) => layers.filter(isText).filter((layer) => layer.name === name)

export const definition = {
  "def-term-ratio": (layers: readonly Layer[]) =>
    named(layers, "Defined term").flatMap((term) =>
      named(layers, "Defined meaning").map((meaning) => term.fontSize / meaning.fontSize),
    ),
  "def-words": (layers: readonly Layer[]) => named(layers, "Defined meaning").map(({ chars }) => wordsIn(chars)),
  "def-width-share": (layers: readonly Layer[], slide: { readonly w: number }) =>
    named(layers, "Defined meaning").map(({ box }) => (box.w / slide.w) * 100),
}
