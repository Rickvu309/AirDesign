import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { blocks, formats, problemRules, startRules, styles, variablesOf } from "./index.js"
import {
  layersOf,
  measure,
  placed,
  rebuilt,
  rootOf,
  textOf,
  textsOf,
  typedOver,
  typedWords,
} from "./testing/hand-edits.js"
import { sampleOf } from "./testing/samples.js"

it("keeps the typed and hidden KPI number when a single KPI becomes a row", () => {
  const { theme } = styles.find(({ id }) => id === "clinical")!.variants.find(({ name }) => name === "dense")!
  const { size } = formats.find(({ name }) => name === "standard")!
  const figures = [
    { value: "41%", label: "Gross margin in the Nordics", reference: "+6 pts vs 35% target, +12 pts vs FY25" },
    { value: "$18M", label: "Quarterly revenue", reference: "+$2M vs plan" },
  ]
  const rowWidth = doom.propOf(rootOf(placed("kpi", { variant: "row", figures }, {}, { theme, size })), "sizing")!.minW!
  const typed = typedOver(placed("kpi", {}, {}, { theme, size }), "41%", "42%")
  const root = rootOf(typed)
  const number = layersOf(typed).find((node) => doom.propOf(node, "name") === "Number")!
  const hidden = doom.land(
    typed,
    [
      { node: number.id, prop: "hidden", value: true },
      { node: root.id, prop: "box", value: { ...doom.propOf(root, "box")!, w: rowWidth } },
    ],
    {
      author: { kind: "person", id: "quan" },
      once: "hide-kpi-number",
      measure,
      starts: startRules,
      variables: variablesOf,
    },
  )
  if (doom.isRefusal(hidden)) throw new Error(JSON.stringify(hidden))
  const state = (fold: doom.Doom, words: string) => {
    const layer = layersOf(fold).find((node) => textOf(node) === words)
    return { id: layer?.id, hidden: doom.propOf(layer, "hidden") }
  }

  expect(state(rebuilt(hidden.after, {}), "42%")).toEqual({ id: number.id, hidden: true })
  const row = rebuilt(hidden.after, { variant: "row", figures })
  expect(doom.propOf(rootOf(row), "origin")?.props.variant).toBe("row")
  expect(state(row, "$18M")).toEqual({ id: expect.any(String), hidden: undefined })
  expect(state(row, "42%")).toEqual({ id: number.id, hidden: true })
  expect(state(rebuilt(row, { variant: "single" }), "42%")).toEqual({ id: number.id, hidden: true })
})

it.each([
  {
    block: "fan-chart",
    label: "30% band",
    typed: "Central 30%",
    change: {
      bands: [
        ["30", [45, 46, 47, 48, 49, 50], [47, 48, 49, 50, 51, 52]],
        ["60", [44, 45, 46, 47, 48, 49], [48, 49, 50, 51, 52, 53]],
        ["90", [43, 44, 45, 46, 47, 48], [49, 50, 51, 52, 53, 54]],
      ],
    },
  },
  {
    block: "target-against-actual",
    label: "Target",
    typed: "Sales plan",
    change: {
      rows: [
        ["South", null, 40],
        ["North", 48, null],
        ["Central", null, 36],
      ],
    },
  },
])("keeps a hand-edited $block label when it moves into a legend", ({ block, label, typed, change }) => {
  const before = typedOver(placed(block, {}), label, typed)
  const layer = layersOf(before).find((node) => textOf(node) === typed)!
  expect(doom.propOf(layer, "name")).toBe(`Series: ${label}`)
  const after = rebuilt(before, change)
  expect(layersOf(after).some((node) => doom.propOf(node, "name") === "Key")).toBe(true)
  const moved = layersOf(after).find((node) => textOf(node) === typed)
  expect(moved?.id).toBe(layer.id)
  expect(doom.parentOf(moved)?.id).not.toBe(doom.parentOf(layer)?.id)
})

function rowOf(fold: doom.Doom, shown: string): number {
  const middles = new Map<string, number>()
  const walk = (layer: doom.Resolved, top: number) => {
    const y = top + layer.box.y
    const chars = textOf(fold.nodes.get(layer.id as doom.NodeId)!)
    if (layer.text !== null && chars !== undefined) middles.set(chars, Math.round(y + layer.box.h / 2))
    layer.children.forEach((child) => walk(child, y))
  }
  doom.resolveSlide(fold, doom.slidesOf(fold)[0]!.id, measure).forEach((layer) => walk(layer, 0))
  const middle = middles.get(shown)
  if (middle === undefined) throw new Error(`nothing draws ${shown}`)
  return middle
}

describe("a rebuild that reorders a block's items", () => {
  it("keeps a hand-edited survival curve label on its treatment when the arms swap", () => {
    const sample = sampleOf("survival-curve")
    const arms = sample.arms
    if (!Array.isArray(arms)) throw new Error("survival curve sample needs arms")
    const before = typedOver(placed("survival-curve", sample), "Standard therapy", "Usual therapy")
    const after = rebuilt(before, { arms: arms.toReversed() })
    const label = layersOf(after).find((node) => doom.propOf(node, "name") === "Series: Standard therapy")
    const riskRow = layersOf(after).find((node) => doom.propOf(node, "name") === "Group: Standard therapy")
    expect(label && textOf(label)).toBe("Usual therapy")
    expect(riskRow && textOf(riskRow)).toBe("Standard therapy")
  })

  it("keeps a ranked list row's typed name beside that row's value when a new value reorders the rows", () => {
    const typed = typedOver(placed("ranked-list", {}), "Paris", "Paris, head office")
    const rows = [
      ["London", 412],
      ["Paris", 196],
      ["Berlin", 250],
      ["Madrid", 138],
    ]
    const after = rebuilt(typed, { rows })
    expect(rowOf(after, "Paris, head office")).toBe(rowOf(after, "196"))
    expect(rowOf(after, "Berlin")).toBe(rowOf(after, "250"))
  })

  it("keeps a hand edit on the second of two rows with the same name when a row is inserted above both", () => {
    const header = ["Region", "Stores"]
    const twice = [header, ["North", "11"], ["North", "22"], ["West", "33"]]
    const inserted = [header, ["South", "44"], ...twice.slice(1)]
    const after = rebuilt(typedOver(placed("table", { rows: twice }), "22", typedWords), { rows: inserted })
    const fresh = typedOver(placed("table", { rows: inserted }), "22", typedWords)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  })
})

describe("a rebuild that moves a typed label to the other side of its mark", () => {
  const movedLeeds = (
    blocks().find(({ name }) => name === "scatter")!.props.items!.default as readonly (readonly unknown[])[]
  ).map((item) => (item[0] === "Leeds" ? ["Leeds", 2.5, 6] : item))
  const named = (fold: doom.Doom) => layersOf(fold).find((node) => doom.propOf(node, "name") === "Name: Leeds")!
  const problemsOf = (fold: doom.Doom) => doom.layoutProblems(fold, [doom.slidesOf(fold)[0]!.id], measure, problemRules)

  it("draws a scatter point's typed name on the side the new data gives it, clear of the point", () => {
    const before = placed("scatter", {})
    const { w, h } = doom.propOf(rootOf(before), "box")!
    const fresh = typedOver(placed("scatter", { items: movedLeeds }, { w, h }), "Leeds", "Leeds HQ")
    const after = rebuilt(typedOver(before, "Leeds", "Leeds HQ"), { items: movedLeeds })
    expect(doom.propOf(named(fresh), "text")!.padding).not.toEqual(doom.propOf(named(before), "text")!.padding)
    expect(problemsOf(after)).toEqual([])
    expect(doom.propOf(named(after), "text")).toEqual(doom.propOf(named(fresh), "text"))
    expect(doom.propOf(named(after), "bound")).toEqual(doom.propOf(named(fresh), "bound"))
  })
})

it("keeps a hand-edited radar name when its profile moves between the key and the plot", () => {
  const profiles = [
    ["North", [0, 0, 0, 90, 0, 0]],
    ["South", [0, 0, 0, 90, 0, 0]],
  ]
  const hasKey = (fold: doom.Doom) => layersOf(fold).some((node) => doom.propOf(node, "name") === "Key")
  const keyed = placed("radar", { profiles })
  expect(hasKey(keyed)).toBe(true)
  const giveSpace = [
    ["North", [72, 82, 78, 88, 78, 73]],
    ["South", [80, 72, 79, 58, 48, 64]],
  ]
  const direct = rebuilt(typedOver(keyed, "South", "South clinic"), { profiles: giveSpace })
  expect(hasKey(direct)).toBe(false)
  expect(textsOf(direct)).toContain("South clinic")
  const keyedAgain = rebuilt(direct, { profiles })
  expect(hasKey(keyedAgain)).toBe(true)
  expect(textsOf(keyedAgain)).toContain("South clinic")
})
