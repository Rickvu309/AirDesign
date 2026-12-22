import { describe, expect, it } from "vitest"

import { bottom, drawn, right } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

function network(...sizes: readonly number[]) {
  const stages = sizes.map((_, at) => `Stage ${String(at + 1)}`)
  const named = (stage: number, at: number) => `Node ${String(stage + 1)}.${String(at + 1)}`
  const nodes = sizes.flatMap((size, stage) =>
    Array.from({ length: size }, (_, at) => ({ stage: stages[stage]!, name: named(stage, at) })),
  )
  const flows = sizes.slice(1).flatMap((size, stage) =>
    Array.from({ length: Math.max(size, sizes[stage]!) }, (_, at) => ({
      from: named(stage, Math.min(at, sizes[stage]! - 1)),
      to: named(stage + 1, Math.min(at, size - 1)),
      amount: String(120 / Math.max(size, sizes[stage]!)),
    })),
  )
  return { stages, nodes, flows }
}

describe("the sankey block", () => {
  it("notes more than six nodes in a stage or four stages, and names the outer nodes clear of their flows", () => {
    expect(notesOf(() => drawn("sankey", {}))).toEqual([])
    expect(refusal("sankey", network(12, 12, 12))).toMatchObject({ field: "box" })
  })

  for (const [sizes, field, said] of [
    [[1, 7], "nodes", "7 nodes, more than the 6"],
    [[1, 12], "nodes", "12 nodes, more than the 6"],
    [[8, 1, 3], "nodes", "8 nodes, more than the 6"],
    [[1, 1, 2, 2, 2], "stages", "5 stages are more than the 4"],
    [[1, 1, 2, 2, 2, 2], "stages", "6 stages are more than the 4"],
  ] as const)
    it(`notes more than six nodes in a stage or four stages, and names the outer nodes clear of their flows: ${String(said)}`, () => {
      const props = network(...sizes)
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("sankey", props)))).toEqual([
        { field, code: "block-count", note: expect.stringContaining(said) },
      ])
      expect(chart!.problems(), said).toEqual([])
      for (const { stage, name } of props.nodes) {
        const [node, label] = [chart!.at(`Node: ${name}`), chart!.at(`Node label: ${name}`)]
        if (stage === props.stages[0]) expect(right(label)).toBeLessThan(node.x)
        else if (stage === props.stages.at(-1)) expect(label.x).toBeGreaterThan(right(node))
        else expect(bottom(label)).toBeLessThanOrEqual(node.y + 0.01)
      }
    })

  it("notes flows that cross and draws both", () => {
    const crossed = {
      stages: ["In", "Out"],
      nodes: ["a", "b"].flatMap((name) => [
        { stage: "In", name: `${name} in` },
        { stage: "Out", name: `${name} out` },
      ]),
      flows: [
        { from: "a in", to: "b out", amount: "60" },
        { from: "b in", to: "a out", amount: "40" },
      ],
    }
    let chart: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (chart = drawn("sankey", crossed)))).toEqual([
      { field: "flows", code: "block-form", note: expect.stringMatching(/cross.*Reorder the nodes/) },
    ])
    expect(chart!.has("Flow: a in to b out")).toBe(true)
    expect(chart!.has("Flow: b in to a out")).toBe(true)
    expect(chart!.problems()).toEqual([])
  })

  it("refuses a stage with no nodes and a node in no stage", () => {
    const { stages, nodes, flows } = network(1, 2)
    expect(refusal("sankey", { stages: [...stages, "Empty"], nodes, flows })).toMatchObject({ field: "nodes" })
    expect(refusal("sankey", { stages, nodes: [...nodes, { stage: "Else", name: "x" }], flows })).toMatchObject({
      field: "nodes",
    })
  })
})
