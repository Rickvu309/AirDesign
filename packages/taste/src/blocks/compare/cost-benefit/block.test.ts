import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { refusal } from "../../../testing/refusal.js"
import { pastLimit } from "../../../testing/past-limit.js"

const tree = (props: object) => block("cost-benefit", props, { theme: styles[0]!.theme, size: formats[0]!.size })
const named = (node: doom.TreeNode | undefined, name: string) => node?.children?.find((child) => child.name === name)
const words = (node: doom.TreeNode | undefined) =>
  (node?.props as { text?: { chars: string } } | undefined)?.text?.chars

describe("the cost benefit", () => {
  it("works out the net and its range from the lines and writes the equation's signs", () => {
    const equation = named(tree({}), "Equation")
    const plot = named(equation, "Plot")
    expect(words(named(plot, "Value: Net"))).toBe("£4.1m")
    expect(words(named(named(equation, "Name: Net"), "Range"))).toBe("£0.7m to £7.0m")
    const signs = (plot?.children ?? []).filter((child) => child.name?.startsWith("Operator")).map(words)
    expect(signs).toEqual(["−", "−", "="])
  })

  it("names a negative net as a net cost and writes its minus sign", () => {
    const equation = named(tree({ benefits: [{ name: "Benefits", amount: "£3.0m", range: "" }] }), "Equation")
    expect(words(named(named(equation, "Name: Net"), "Name"))).toBe("Net cost")
    expect(words(named(named(equation, "Plot"), "Value: Net"))).toBe("−£5.3m")
  })

  it("names what was not valued instead of drawing it, and refuses amounts in two units", () => {
    expect(words(named(tree({}), "Unvalued"))?.replaceAll("\u00a0", " ")).toBe("Not valued in money: Staff wellbeing")
    expect(refusal("cost-benefit", { costs: [{ name: "Costs", amount: "$8.3m", range: "" }] }).message).toMatch(
      /one unit/,
    )
  })

  it("notes a sixth money line and a sixth unvalued item, and draws them", () => {
    const lines = (count: number) =>
      Array.from({ length: count }, (_, at) => ({ name: `Line ${String(at + 1)}`, amount: "£1.4m", range: "" }))
    expect(pastLimit("cost-benefit", { costs: lines(4) })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("cost-benefit", { costs: lines(5) })).toEqual({
      notes: [expect.stringMatching(/^costs block-count: 6 money lines are more than the 5/)],
      problems: [],
    })
    expect(pastLimit("cost-benefit", { benefits: lines(5), costs: lines(4) })).toEqual({
      notes: [expect.stringMatching(/^benefits block-count: 9 money lines/)],
      problems: [],
    })
    const unvalued = Array.from({ length: 6 }, (_, at) => `Item ${String(at + 1)}`)
    expect(pastLimit("cost-benefit", { unvalued })).toEqual({
      notes: [expect.stringMatching(/^unvalued block-count: 6 unvalued items/)],
      problems: [],
    })
    expect(refusal("cost-benefit", { benefits: lines(6), costs: lines(6) }).message).toMatch(/has columns for/)
  })
})
