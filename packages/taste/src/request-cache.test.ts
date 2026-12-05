import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, iconProblems, style, styles } from "./index.js"

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

function defaults(name: string) {
  const entry = blocks().find((each) => each.name === name)
  expect(entry, name).toBeDefined()
  return Object.fromEntries(Object.entries(entry!.props).map(([key, property]) => [key, property.default]))
}

describe("request-path", () => {
  it("draws the size-specific sample from empty props and refuses a partial signature", () => {
    for (const format of formats) {
      const sized = { ...deck, size: format.size }
      const drawn = doom.doomFromTree({
        ...sized,
        slides: [{ children: [block("request-path", {}, sized)] }],
      })
      const names = [...drawn.doom.nodes.values()].map((node) => doom.propOf(node, "name"))
      expect(names.includes("Edge")).toBe(format.name === "wide")
      expect(names).toContain("Load balancer")
      expect(() => block("request-path", { budget: { name: "Checkout", ms: 300 } }, sized)).toThrow(
        /no latency data: use dynamic-view/,
      )
    }
  })

  it("draws the hop allocations and reserve in exact proportion to the budget", () => {
    const tree = block("request-path", {}, deck)
    const { doom: fold, slides } = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
    const chain = doom.resolveSlide(fold, slides[0]!, doom.measureWith({}))[0]?.children[0]
    const segments =
      chain?.children.filter(({ id }) =>
        doom.propOf(fold.nodes.get(doom.nodeId(id)), "name")?.startsWith("Budget segment "),
      ) ?? []
    expect(segments).toHaveLength(5)
    const width = segments.reduce((sum, each) => sum + each.box.w, 0)
    expect(width).toBe(chain?.box.w)
    expect(segments.map(({ box }) => Math.round((box.w / width) * 300))).toEqual([20, 20, 80, 150, 30])
  })

  it("requires hop allocations and a budget in a custom path", () => {
    const { hops, budget, ...system } = defaults("request-path")
    expect(() => block("request-path", { ...system, budget }, deck)).toThrow(/no latency data: use dynamic-view/)
    expect(() => block("request-path", { ...system, hops }, deck)).toThrow(/message order only: use sequence-diagram/)
  })

  it("refuses allocations and named reserves that exceed the budget", () => {
    expect(() =>
      block("request-path", { ...defaults("request-path"), budget: { name: "Checkout", ms: 10 } }, deck),
    ).toThrow(/exceed the budget/)
  })

  it("asks the author to split a five-hop path", () => {
    const sample = defaults("request-path")
    const { elements } = sample
    if (!Array.isArray(elements)) throw new Error("The sample needs elements")
    expect(() =>
      block(
        "request-path",
        {
          ...sample,
          elements: Array.from({ length: 5 }, () => elements[0]),
        },
        deck,
      ),
    ).toThrow(/split the path/)
  })
})

describe("cache-pattern", () => {
  it("refuses a custom topology without a named policy", () => {
    const { policy: _policy, ...system } = defaults("cache-pattern")
    expect(() => block("cache-pattern", {}, deck)).not.toThrow()
    expect(() => block("cache-pattern", system, deck)).toThrow(/an untyped cache on a service path: use request-path/)
  })

  it("refuses cache-aside routes that let the cache fetch on a miss", () => {
    const { elements, ...sample } = defaults("cache-pattern")
    expect(() =>
      block(
        "cache-pattern",
        {
          ...sample,
          elements,
          routes: [{ kind: "miss", from: "Redis", to: "Product store", says: "Fetch product" }],
        },
        deck,
      ),
    ).toThrow(/cache-aside.*application/)
  })
})

it.each(["request-path", "cache-pattern"])("%s respects a style without icons", (name) => {
  const consulting = { ...deck, theme: style("consulting")!.theme }
  const drawn = doom.doomFromTree({ ...consulting, slides: [{ children: [block(name, {}, consulting)] }] })
  expect(iconProblems(drawn.doom, drawn.slides)).toEqual([])
})
