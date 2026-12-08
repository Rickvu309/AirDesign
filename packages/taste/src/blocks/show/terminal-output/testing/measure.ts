import type { Layer } from "../../../../testing/layers.js"

export const terminalOutput = {
  "terminal-output-transcript-gap": (layers: readonly Layer[]) => {
    const input = layers.find(({ name }) => name === "Input")
    const output = layers.find(({ name }) => name === "Output")
    const line = layers.find(({ name }) => name === "Output line 1")
    if (input === undefined || output === undefined || line === undefined) return []
    return [(output.box.y - input.box.y - input.box.h) / line.box.h]
  },
}
