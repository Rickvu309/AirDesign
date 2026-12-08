import { isText, type Layer } from "../../../../testing/layers.js"
import { spanOf } from "../../../../testing/measures/marks.js"

export const conversation = {
  "conversation-exhibit-proportion": (layers: readonly Layer[]) => {
    const boxes = layers.filter(({ name }) => name === "Lead" || name === "Transcript").map(({ box }) => box)
    if (boxes.length === 0) return []
    const x = spanOf(boxes, "x", "w")
    const y = spanOf(boxes, "y", "h")
    return [(x.to - x.from) / (y.to - y.from)]
  },
  "conversation-message-lines": (layers: readonly Layer[]) =>
    layers
      .filter(isText)
      .filter(({ name }) => name === "Speech")
      .map(({ lines }) => lines),
}
