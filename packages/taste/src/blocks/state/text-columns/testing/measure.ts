import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length
const textsOf = (layers: readonly Layer[]) =>
  itemsOf(layers, "Text")
    .filter(isText)
    .toSorted((a, b) => a.box.x - b.box.x)

export const textColumns = {
  "tc-balance": (layers: readonly Layer[]) => {
    const widths = textsOf(layers).map(({ box }) => box.w)
    return widths.length === 0 ? [] : [(Math.min(...widths) / Math.max(...widths)) * 100]
  },
  "tc-gutter-share": (layers: readonly Layer[]) => {
    const block = layers.find(({ name }) => name === "Text columns")
    const texts = textsOf(layers)
    if (block === undefined) return []
    return texts.slice(1).map(({ box }, at) => {
      const before = texts[at]!.box
      return ((box.x - (before.x + before.w)) / block.box.w) * 100
    })
  },
  "tc-heading-ratio": (layers: readonly Layer[]) =>
    itemsOf(layers, "Heading")
      .filter(isText)
      .flatMap((heading) => {
        const text = layers.find(({ name }) => name === heading.name.replace("Heading: ", "Text: "))
        return text === undefined || !isText(text) ? [] : [heading.fontSize / text.fontSize]
      }),
  "tc-words": (layers: readonly Layer[]) => textsOf(layers).map(({ chars }) => wordsIn(chars)),
}
