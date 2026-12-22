import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object) {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("goal-tree", props, { theme, size })] }] })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      boxes.set(doom.propOf(stored, "name") ?? "", box)
      nodes.set(doom.propOf(stored, "name") ?? "", stored)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name),
    words: (name: string) => doom.propOf(nodes.get(name), "text")?.chars,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const revenue = {
  goal: "Grow revenue by 2027",
  measure: "Target €40M, now €31M",
  subgoals: [
    { goal: "Increase orders per customer", measure: "Target 4.2, now 3.6" },
    { goal: "Increase active customers", measure: "Target 95k, now 81k" },
  ],
  joins: "times",
  balancing: "Keep returns below 8%",
}

describe("goal-tree", () => {
  it("grows right from the goal, one level a column, each node with its measure", () => {
    const tree = drawn(revenue)
    const goal = tree.box("Grow revenue by 2027")!
    const orders = tree.box("Increase orders per customer")!
    const customers = tree.box("Increase active customers")!
    expect(goal.x).toBeLessThan(orders.x)
    expect(orders.x).toBe(customers.x)
    expect(tree.words("Increase orders per customer")).toBe("Increase orders per customer\nTarget 4.2, now 3.6")
    expect(tree.problems()).toEqual([])
  })

  it("writes the operator on each join and the balancing measure under the tree", () => {
    const tree = drawn(revenue)
    expect(tree.words("Grow revenue by 2027 to Increase active customers")).toBe("×")
    expect(tree.words("Balancing measure")).toBe("Balancing measure: Keep returns below 8%")
    expect(tree.box("Balancing measure")!.y).toBeGreaterThan(tree.box("Increase active customers")!.y)
    const plain = drawn({ ...revenue, joins: "none", balancing: "" })
    expect(plain.words("Grow revenue by 2027 to Increase active customers")).toBeUndefined()
    expect(plain.box("Balancing measure")).toBeUndefined()
  })

  it("prints no stand-in for a sub-goal whose measure is not given", () => {
    const tree = drawn({ ...revenue, subgoals: [revenue.subgoals[0], { goal: "Increase active customers" }] })
    expect(tree.words("Increase active customers")).toBe("Increase active customers")
  })

  it("draws its default tree without a problem", () => {
    expect(drawn({}).problems()).toEqual([])
  })

  it("gives the sample's operational goals measures in their own units", () => {
    const tree = drawn(sampleOf("goal-tree"))
    expect(tree.words("Reduce store power use")).toMatch(/target .* GWh\/yr, now .* GWh\/yr/i)
    expect(tree.words("Lower the energy unit price")).toMatch(/target .*\/kWh, now .*\/kWh/i)
    expect(tree.words("Reduce cost of loaded trips")).toContain("truck fill 80% vs 62%")
    expect(tree.words("Reduce cost of empty return trips")).toContain("2.1M vs 3.4M empty miles")
  })

  it("reconciles every parent in the sample at target and current with the operator shown", () => {
    const tree = drawn(sampleOf("goal-tree"))
    const root = "Cut operating costs by 2027"
    const energy = "Reduce energy costs"
    const logistics = "Reduce logistics costs"
    const overhead = "Reduce overhead costs"
    const powerUse = "Reduce store power use"
    const unitPrice = "Lower the energy unit price"
    const loaded = "Reduce cost of loaded trips"
    const empty = "Reduce cost of empty return trips"
    const amounts = (name: string, prefix: string, unit: string): readonly [number, number] => {
      const value = `${prefix}(\\d+(?:\\.\\d+)?)${unit}`
      const match = tree.words(name)?.match(new RegExp(`target ${value}, now ${value}`, "i"))
      expect(match, name).toBeTruthy()
      return [Number(match?.[1]), Number(match?.[2])]
    }
    const costs = (name: string) => amounts(name, "€", "M")
    const energyUse = amounts(powerUse, "", " GWh/yr")
    const perKwh = amounts(unitPrice, "€", "/kWh")
    expect(costs(energy)).toEqual(energyUse.map((gwh, at) => gwh * perKwh[at]!))
    expect(costs(logistics)).toEqual(costs(loaded).map((cost, at) => cost + costs(empty)[at]!))
    expect(costs(root)).toEqual(costs(energy).map((cost, at) => cost + costs(logistics)[at]! + costs(overhead)[at]!))
    for (const child of [energy, logistics, overhead]) expect(tree.words(`${root} to ${child}`)).toBe("+")
    for (const child of [powerUse, unitPrice]) expect(tree.words(`${energy} to ${child}`)).toBe("×")
    for (const child of [loaded, empty]) expect(tree.words(`${logistics} to ${child}`)).toBe("+")
    expect(tree.words(energy)).toContain("Annual energy cost:")
    expect(tree.words(logistics)).toContain("Annual logistics cost:")
  })

  const refused = (props: object) => () => block("goal-tree", props, { theme, size })
  const leaf = (goal: string) => ({ goal, measure: "Target 1" })

  it.each([
    ["no goal", { goal: " " }, /name the goal/],
    ["no sub-goals", { subgoals: [] }, /2 to 4 sub-goals/],
    ["a goal named twice", { subgoals: [leaf("Increase orders"), leaf("Increase orders")] }, /appears twice/],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ ...revenue, ...props })).toThrow(note)
  })
})

const split = (deep: number): object[] => [
  deep === 1 ? { goal: "Cut the last cost" } : { goal: `Cut level ${String(deep)}`, subgoals: split(deep - 1) },
  { goal: `Hold level ${String(deep)}` },
]

it.each([
  [
    "one sub-goal",
    { subgoals: Array.from({ length: 1 }, (_, at) => ({ goal: `Cut cost ${String(at)}` })) },
    { field: "subgoals", code: "block-form", note: /KPI with its target/ },
  ],
  [
    "five sub-goals",
    { subgoals: Array.from({ length: 5 }, (_, at) => ({ goal: `Cut cost ${String(at)}` })) },
    { field: "subgoals", code: "block-count", note: /5 sub-goals under "Cut operating costs by 2027"/ },
  ],
  [
    "a fourth level",
    { subgoals: split(4) },
    { field: "subgoals", code: "block-count", note: /4 levels below the goal are more than the 3/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("goal-tree", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("goal-tree", {}).notes).toEqual([])
  expect(
    notedDraw("goal-tree", { subgoals: Array.from({ length: 13 }, (_, at) => ({ goal: `Cut cost ${String(at)}` })) })
      .refused,
  ).toMatch(/^box: .*px/)
})
