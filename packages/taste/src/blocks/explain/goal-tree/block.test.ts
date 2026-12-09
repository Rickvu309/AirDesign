import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"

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

  it("says a sub-goal's measure is still to be set rather than leaving it blank", () => {
    const tree = drawn({ ...revenue, subgoals: [revenue.subgoals[0], { goal: "Increase active customers" }] })
    expect(tree.words("Increase active customers")).toBe("Increase active customers\nMeasure to be set")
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
    ["one sub-goal", { subgoals: [leaf("Increase orders")] }, /KPI with its target/],
    ["five sub-goals", { subgoals: ["A", "B", "C", "D", "E"].map(leaf) }, /2 to 4 sub-goals/],
    ["a goal named twice", { subgoals: [leaf("Increase orders"), leaf("Increase orders")] }, /appears twice/],
    [
      "more than sixteen leaves",
      {
        subgoals: ["A", "B", "C"].map((name) => ({
          goal: name,
          subgoals: ["1", "2", "3", "4", "5", "6"].map((each) => ({ goal: `${name}${each}` })),
        })),
      },
      /16 at most/,
    ],
    [
      "nine actions under one goal",
      { subgoals: [leaf("Keep"), { goal: "Act", subgoals: [..."123456789"].map((each) => ({ goal: `Do ${each}` })) }] },
      /up to 8 when they are actions/,
    ],
    [
      "five levels below the goal",
      {
        subgoals: [
          leaf("Keep"),
          {
            goal: "L1",
            subgoals: [
              leaf("L1b"),
              {
                goal: "L2",
                subgoals: [
                  leaf("L2b"),
                  { goal: "L3", subgoals: [leaf("L3b"), { goal: "L4", subgoals: [leaf("L5a"), leaf("L5b")] }] },
                ],
              },
            ],
          },
        ],
      },
      /4 levels|a list of/,
    ],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ ...revenue, ...props })).toThrow(note)
  })
})

const action = (goal: string, focus = false) => ({ goal, ...(focus ? { focus: true } : {}) })
const growth = {
  goal: "Net new assets",
  measure: "4%",
  joins: "none",
  balancing: "",
  subgoals: [
    {
      goal: "Existing advisors",
      measure: "2%",
      subgoals: [
        {
          goal: "Generate inflows",
          measure: "10%",
          subgoals: [
            {
              goal: "1 Client acquisition",
              subgoals: [
                action("1.1 Invest in brand building", true),
                action("1.2 Use GenAI for lead generation", true),
                action("1.3 Build feeder funnels"),
                action("1.4 Strengthen referrals"),
                action("1.5 Establish a hook offering"),
                action("1.6 Strengthen the regional footprint"),
                action("1.7 Reward net new assets"),
              ],
            },
            {
              goal: "2 Share of wallet",
              subgoals: [
                action("2.1 Data-driven product distribution", true),
                action("2.2 Engage the next generation", true),
                action("2.3 Move toward holistic advice"),
                action("2.4 Omnichannel engagement"),
              ],
            },
          ],
        },
        {
          goal: "Prevent outflows",
          measure: "-8%",
          subgoals: [
            {
              goal: "3 Asset retention",
              subgoals: [action("3.1 Lead management against churn", true), action("3.2 Proactive communication")],
            },
            {
              goal: "4 Advisor retention",
              subgoals: [action("4.1 State-of-the-art advisor tooling", true), action("4.2 Sharper value proposition")],
            },
          ],
        },
      ],
    },
    { goal: "New advisors", measure: "2%" },
  ],
}

describe("goal-tree as a driver tree that ends in actions", () => {
  const looks = formats
    .filter(({ name }) => name === "wide")
    .flatMap(({ size: wide }) => styles.map(({ id, theme: each }) => [id, each, wide] as const))

  it.each(looks)("draws four levels and fifteen actions without a problem on %s", (_, each, wide) => {
    const tree = doom.doomFromTree({
      theme: each,
      size: wide,
      slides: [{ children: [block("goal-tree", growth, { theme: each, size: wide })] }],
    })
    expect(doom.layoutProblems(tree.doom, [tree.slides[0]!], estimate, problemRules)).toEqual([])
  })

  it("draws actions as rows after their lever, with no measure to be set, and marks the focused ones", () => {
    const tree = drawn(growth)
    const lever = tree.box("1 Client acquisition")!
    const first = tree.box("1.1 Invest in brand building")!
    const last = tree.box("1.7 Reward net new assets")!
    expect(first.x).toBeGreaterThan(lever.x + lever.w)
    expect(first.x).toBe(last.x)
    expect(tree.words("1.3 Build feeder funnels")?.replace(/\s/gu, " ")).toBe("1.3 Build feeder funnels")
    expect(tree.words("Generate inflows")).toBe("Generate inflows\n10%")
    expect(tree.box("1 Client acquisition to 1.1 Invest in brand building")).toBeDefined()
    expect(tree.problems()).toEqual([])
  })

  it("asks for one-line actions when the full words do not fit the body", () => {
    const wordy = (goal: string) => ({
      goal: `${goal} by building systematic programmes with partners, advisors and the digital channel`,
    })
    const lever = (goal: string) => ({ goal, subgoals: [..."1234567"].map((each) => wordy(`${goal}.${each}`)) })
    const props = {
      ...growth,
      subgoals: [{ goal: "Existing advisors", measure: "2%", subgoals: [lever("1"), lever("2")] }, growth.subgoals[1]],
    }
    expect(() => block("goal-tree", props, { theme, size })).toThrow(/one line of about 60 characters/)
  })

  it("still says a measure is to be set when a sibling has one", () => {
    const tree = drawn({ ...growth, subgoals: [growth.subgoals[0], { goal: "New advisors" }] })
    expect(tree.words("New advisors")).toBe("New advisors\nMeasure to be set")
  })
})
