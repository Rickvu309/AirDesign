import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"
import { formulaBreakdown } from "./testing/measures/formula-breakdown.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const draw = (props: object = {}) => block("formula-breakdown", props, { theme, size })
const variable = (text: string) => ({ kind: "variable", text })
const upright = (text: string) => ({ kind: "upright", text })

it("sets a single typed relation and traces every symbol to a definition", () => {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [draw()] }] })
  const nodes = [...grown.doom.nodes.values()]
  const equation = doom.propOf(
    nodes.find((node) => node.name === "Equation"),
    "text",
  )
  expect(equation?.chars).toBe("R = n × p − c   (amounts in USD)")
  expect(equation?.spans.map(({ italic }) => italic)).toEqual([true, false, true, false, true, false, true, false])
  const layers = layersOf("formula-breakdown", theme, formats[0]!)
  expect(formulaBreakdown["formula-breakdown-inputs"](layers)).toEqual([3])
  expect(formulaBreakdown["formula-breakdown-explanation-tiers"](layers)).toEqual([3])
  expect(formulaBreakdown["formula-breakdown-symbol-coverage"](layers)).toEqual([100])
})

it("draws two terms and identifies unresolved quantity names and units", () => {
  const terms = [variable("C"), upright(" = "), variable("S"), upright(" ÷ "), variable("N")]
  const tree = draw({ terms, definitions: [{ symbol: "C", meaning: "Cost per permit", unit: "USD/permit" }] })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const words = [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars)
  expect(words).toContain("Name to be supplied")
  expect(words).toContain("Unit to be supplied")
})

it("fits five inputs and refuses more, mistyped multiplication and a derivation", () => {
  const sum = (symbols: string) => [
    variable("C"),
    upright(" = "),
    ...[...symbols].flatMap((symbol, at) => [...(at === 0 ? [] : [upright(" + ")]), variable(symbol)]),
  ]
  expect(() => draw({ terms: sum("abcde"), definitions: [] })).not.toThrow()
  expect(() => draw({ terms: sum("abcdef"), definitions: [] })).toThrow(/terms.*one principal equation/i)
  expect(() =>
    draw({ terms: [variable("C"), upright(" = "), variable("a"), upright(" x "), variable("b")], definitions: [] }),
  ).toThrow(/terms.*×/)
  expect(() => draw({ terms: [...sum("ab"), upright(" = 10")], definitions: [] })).toThrow(
    /terms.*one principal equation/i,
  )
})
