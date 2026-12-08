import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, style } from "../../../index.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const { size } = formats[0]!
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("butterfly", props, { theme, size })] }] })
  const fold = grown.doom
  const stored = (node: doom.Resolved) => fold.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name") ?? ""
  type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  const flat = (
    nodes: readonly doom.Resolved[],
    at: string,
    from: { readonly x: number; readonly y: number },
  ): { path: string; node: doom.Resolved; box: Box }[] =>
    nodes.flatMap((node) => {
      const path = at === "" ? nameOf(node) : `${at}/${nameOf(node)}`
      const box = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      return [{ path, node, box }, ...flat(node.children, path, box)]
    })
  const layers = flat(doom.resolveSlide(fold, grown.slides[0]!, estimate), "", { x: 0, y: 0 })
  const find = (end: string) => layers.find(({ path }) => path.endsWith(end))
  return {
    has: (end: string) => find(end) !== undefined,
    box: (end: string) => find(end)!.box,
    words: (end: string) => doom.propOf(stored(find(end)!.node), "text")?.chars,
    fill: (end: string) => doom.propOf(stored(find(end)!.node), "fills")?.[0],
    problems: () => doom.layoutProblems(fold, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`butterfly drew ${JSON.stringify(props)}`)
}

const bands = [
  ["Under 30", [20, 10]],
  ["30–39", [30, 30]],
  ["40–49", [10, 20]],
]

describe("the butterfly", () => {
  it("draws both halves on one scale out from a shared zero, each in its own colour", () => {
    const chart = drawn({ rows: bands })
    const left = chart.box("Left: 30–39/Bar")
    const right = chart.box("Right: 30–39/Bar")
    expect(left.w).toBeCloseTo(right.w, 0)
    expect(left.x + left.w).toBeCloseTo(right.x, 0)
    expect(chart.box("Left: Under 30/Bar").w).toBeCloseTo(2 * chart.box("Right: Under 30/Bar").w, 0)
    expect(chart.fill("Left: 30–39/Bar")).not.toEqual(chart.fill("Right: 30–39/Bar"))
    expect(chart.problems()).toEqual([])
  })

  it("names each category at the outer edge and prints each value beyond its bar's end", () => {
    const chart = drawn({ rows: bands })
    const name = chart.box("Name: 30–39/Name")
    const left = chart.box("Left: 30–39/Bar")
    const right = chart.box("Right: 30–39/Bar")
    expect(name.x + name.w).toBeLessThanOrEqual(chart.box("Left: 30–39/Value").x)
    expect(chart.box("Left: 30–39/Value").x + chart.box("Left: 30–39/Value").w).toBeLessThanOrEqual(left.x + 1)
    expect(chart.box("Right: 30–39/Value").x).toBeGreaterThanOrEqual(right.x + right.w - 1)
    expect(chart.words("Left: 30–39/Value")).toBe("30%")
    expect(chart.words("Group: Women/Group name")).toBe("Women")
    expect(chart.words("Group: Men/Group name")).toBe("Men")
    expect(chart.box("Group: Women").x).toBeLessThan(chart.box("Group: Men").x)
  })

  it("writes No data at the zero line for a missing value and draws no bar there", () => {
    const chart = drawn({ rows: [...bands.slice(0, 2), ["40–49", [10, null]]] })
    expect(chart.has("Right: 40–49/Bar")).toBe(false)
    expect(chart.words("Right: 40–49/Value")).toBe("No data")
    expect(chart.box("Right: 40–49/Value").x).toBeCloseTo(chart.box("Right: 40–49").x, 0)
    expect(chart.problems()).toEqual([])
  })

  it("refuses what a butterfly cannot show, with what to use instead", () => {
    expect(refusal({ groups: ["A", "B", "C"], rows: bands })).toMatch(/small multiples/u)
    expect(refusal({ rows: bands.slice(0, 2) })).toMatch(/bar block with two series/u)
    expect(refusal({ rows: [...bands.slice(0, 2), ["40–49", [10, -2]]] })).toMatch(/diverging bar/u)
    expect(refusal({ rows: [...bands.slice(0, 2), ["40–49", [10]]] })).toMatch(/"40–49" two values/u)
    const many = Array.from({ length: 21 }, (_, at) => [`Band ${String(at + 1)}`, [1, 2]])
    expect(refusal({ rows: many })).toMatch(/at most twenty/u)
  })
})
