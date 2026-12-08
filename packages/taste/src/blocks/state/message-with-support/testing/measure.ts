import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const supports = (layers: readonly Layer[]) => itemsOf(layers, "Support").toSorted((a, b) => a.box.x - b.box.x)

const sized = (layers: readonly Layer[], name: string) =>
  layers
    .filter(isText)
    .filter((layer) => layer.name === name)
    .map(({ fontSize }) => fontSize)

export const messageWithSupport = {
  "message-support-count": (layers: readonly Layer[]) => [supports(layers).length],
  "message-support-ratio": (layers: readonly Layer[]) => {
    const [message] = sized(layers, "Message")
    return message === undefined ? [] : sized(layers, "Heading").map((heading) => message / heading)
  },
  "message-support-balance": (layers: readonly Layer[]) => {
    const widths = supports(layers).map(({ box }) => box.w)
    return widths.length === 0 ? [] : [(Math.min(...widths) / Math.max(...widths)) * 100]
  },
  "message-support-gutter-share": (layers: readonly Layer[]) => {
    const block = layers.find(({ name }) => name === "Message with support")
    const found = supports(layers)
    if (block === undefined) return []
    return found.slice(1).map((column, at) => {
      const before = found[at]!
      return ((column.box.x - (before.box.x + before.box.w)) / block.box.w) * 100
    })
  },
}
