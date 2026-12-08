import type { Layer } from "../../../../testing/layers.js"

const expression = (layers: readonly Layer[]) => layers.find(({ name }) => name === "Equation")
const symbolsOf = (layers: readonly Layer[]) => [...new Set(expression(layers)?.italicRuns ?? [])]

export const formulaBreakdown = {
  "formula-breakdown-inputs": (layers: readonly Layer[]) => {
    const entries = symbolsOf(layers).slice(1)
    const definitions = new Set(layers.filter(({ name }) => name === "Symbol").map(({ chars }) => chars))
    return [entries.filter((symbol) => definitions.has(symbol)).length]
  },
  "formula-breakdown-explanation-tiers": (layers: readonly Layer[]) => [
    layers.filter(({ name, box }) => (name === "Equation" || name.startsWith("Definition row ")) && box.h > 0).length,
  ],
  "formula-breakdown-symbol-coverage": (layers: readonly Layer[]) => {
    const symbols = symbolsOf(layers)
    const defined = new Set(layers.filter(({ name }) => name === "Symbol").map(({ chars }) => chars))
    return symbols.length === 0 ? [] : [(100 * symbols.filter((symbol) => defined.has(symbol)).length) / symbols.length]
  },
}
