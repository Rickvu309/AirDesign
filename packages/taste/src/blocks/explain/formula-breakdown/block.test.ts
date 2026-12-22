import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { formulaBreakdown } from "./testing/measure.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

it("fits five inputs and refuses mistyped multiplication and a derivation", () => {
  const sum = (symbols: string) => [
    variable("C"),
    upright(" = "),
    ...[...symbols].flatMap((symbol, at) => [...(at === 0 ? [] : [upright(" + ")]), variable(symbol)]),
  ]
  expect(() => draw({ terms: sum("abcde"), definitions: [] })).not.toThrow()
  expect(() =>
    draw({ terms: [variable("C"), upright(" = "), variable("a"), upright(" x "), variable("b")], definitions: [] }),
  ).toThrow(/terms.*×/)
  expect(() => draw({ terms: [...sum("ab"), upright(" = 10")], definitions: [] })).toThrow(
    /terms.*one principal equation/i,
  )
})

const total = (symbols: string) => [
  variable("R"),
  upright(" = "),
  ...[...symbols].flatMap((symbol, at) => [...(at === 0 ? [] : [upright(" + ")]), variable(symbol)]),
]

it.each([
  [
    "a sixth input",
    { terms: total("abcdef"), definitions: [] },
    { field: "terms", code: "block-count", note: /7 symbols are more than the 6 .* one principal equation/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("formula-breakdown", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("formula-breakdown", {}).notes).toEqual([])
  expect(notedDraw("formula-breakdown", { terms: total("abcdefghjklmnpqrstuv"), definitions: [] }).refused).toMatch(
    /^box: .*px/,
  )
})
