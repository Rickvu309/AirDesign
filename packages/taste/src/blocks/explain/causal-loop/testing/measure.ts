import type { Layer } from "../../../../testing/layers.js"

function ringLayers(layers: readonly Layer[]) {
  const root = layers.find(({ name }) => name === "Feedback rings")?.id
  const rings = new Set(layers.filter(({ parent }) => parent === root).map(({ id }) => id))
  return layers.filter(({ parent }) => parent !== undefined && rings.has(parent))
}

export const causalLoop = {
  "causal-loop-variable-count": (layers: readonly Layer[]) => [
    ringLayers(layers).filter(({ name }) => name.startsWith("Variable: ")).length,
  ],
  "causal-loop-loop-marks": (layers: readonly Layer[]) => [
    layers.filter(({ chars }) => /^[RB][0-9]+$/.test(chars ?? "")).length,
  ],
  "causal-loop-signed-links": (layers: readonly Layer[]) => {
    const lines = ringLayers(layers).filter(({ shape }) => shape === "line")
    return lines.length === 0
      ? []
      : [(100 * lines.filter(({ chars }) => /^[+−](?:\s|$)/.test(chars ?? "")).length) / lines.length]
  },
}
