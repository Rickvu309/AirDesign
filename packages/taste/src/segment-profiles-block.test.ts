import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "./index.js"
import { deck, laidBlock } from "./testing/laid-block.js"
import { refusal } from "./testing/refusal.js"

const sample = [
  { name: "Micro", who: "1 to 9 staff", customers: 58, value: 14, needs: ["Quick set-up", "Low price"] },
  { name: "Small", who: "10 to 49 staff", customers: 27, value: 23, needs: ["Tax filing"] },
  { name: "Mid-market", who: "50 to 499 staff", customers: 12, value: 41, needs: ["Multi-state payroll"] },
]

describe("segment-profiles", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws the payroll sample in ${id} at ${format.name} without a problem`, () => {
        const { problems, names } = laidBlock("segment-profiles", {}, { theme, size: format.size })
        expect(problems).toEqual([])
        expect(names.filter((name) => name.startsWith("Card: "))).toHaveLength(4)
        expect(names.filter((name) => name === "Focus")).toHaveLength(1)
      })

  it("draws each share as a bar as long as its percent of one 0 to 100% track", () => {
    const tree = block("segment-profiles", { segments: sample, focus: "" }, deck)
    const found: doom.TreeNode[] = []
    const walk = (node: doom.TreeNode) => {
      if (node.name?.endsWith(" bar: Mid-market") === true) found.push(node)
      for (const child of node.children ?? []) walk(child)
    }
    walk(tree)
    const ends = found.map((bar) => {
      const share = bar.children?.find((child) => child.name === "Share")
      return (share?.props as { plot?: { x?: readonly number[] } } | undefined)?.plot?.x
    })
    expect(ends).toEqual([
      [0, 0.12],
      [0, 0.41],
    ])
  })

  it.each([
    [{ segments: sample.slice(0, 2) }, "3 to 5 segments"],
    [{ segments: [...sample, ...sample.map((each) => ({ ...each, name: `${each.name} 2` }))] }, "3 to 5 segments"],
    [{ segments: sample.map((each) => ({ ...each, customers: 50 })) }, "add to 150%"],
    [{ segments: sample.map((each) => ({ ...each, needs: [] })) }, "lists no need"],
    [{ segments: sample.map((each) => ({ ...each, needs: ["a", "b", "c", "d"] })) }, "Keep its top 3"],
    [{ focus: "Retail" }, "focus names no segment"],
  ])("refuses %j", (props, note) => {
    expect(refusal("segment-profiles", props).message).toContain(note)
  })
})
