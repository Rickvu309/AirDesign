import type { Layer } from "../../../../testing/layers.js"

const messagesOf = (layers: readonly Layer[]) =>
  layers.filter(({ name, shape, hasArrowhead }) => name.startsWith("Message: ") && shape === "line" && hasArrowhead)

export const sequenceDiagram = {
  "sequence-diagram-participants": (layers: readonly Layer[]) => [
    layers.filter(({ name, chars }) => name.startsWith("Lifeline: ") && name.endsWith(" head label") && chars).length,
  ],
  "sequence-diagram-messages": (layers: readonly Layer[]) => [messagesOf(layers).length],
  "sequence-diagram-horizontal-messages": (layers: readonly Layer[]) => {
    const messages = messagesOf(layers)
    return messages.length === 0
      ? []
      : [(100 * messages.filter(({ box }) => box.h === 0 && box.w > 0).length) / messages.length]
  },
}
