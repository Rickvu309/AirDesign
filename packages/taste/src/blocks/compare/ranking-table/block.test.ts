import { describe, expect, it } from "vitest"

import type * as doom from "@airdesign/doom"

import { block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { pastLimit } from "../../../testing/past-limit.js"

const item = (name: string, value: string, change: string) => ({ name, value, change })

describe("the ranking table", () => {
  it("numbers the rows in rank order, ties sharing a rank and skipping the next", () => {
    const items = [
      item("Leeds", "48.2", "+1"),
      item("York", "45.9", "0"),
      item("Hull", "45.9", "new"),
      item("Bath", "41.3", "−2"),
    ]
    const tree = block("ranking-table", { items }, { theme: styles[0]!.theme, size: formats[0]!.size })
    const named = (node: doom.TreeNode, name: string) => node.children?.find((child) => child.name === name)
    const ranks = ["Leeds", "York", "Hull", "Bath"].map((name) => {
      const rank = named(named(named(tree, `Item: ${name}`)!, "Rank")!, "Rank")!
      return (rank.props as { text: { chars: string } }).text.chars
    })
    expect(ranks).toEqual(["1", "2", "2", "4"])
  })

  it("marks no change with a level arrow and a new entry with New, never an empty cell", () => {
    const flat = drawn("ranking-table", {
      items: [item("Leeds", "3", "0"), item("York", "2", "+1"), item("Hull", "1", "−1")],
    })
    expect(flat.has("Moved")).toBe(true)
    const fresh = drawn("ranking-table", {
      items: [item("Leeds", "3", "+1"), item("York", "2", "−1"), item("Hull", "1", "new")],
    })
    expect(fresh.text("Moved").chars).toBe("New")
    expect(flat.text("Moved").chars).toBe("▼ 1")
  })

  it("refuses rows out of rank order and a change it cannot read", () => {
    expect(
      refusal("ranking-table", { items: [item("Leeds", "3", "0"), item("York", "5", "0"), item("Hull", "1", "0")] })
        .message,
    ).toMatch(/rank order/)
    expect(
      refusal("ranking-table", { items: [item("Leeds", "3", "up"), item("York", "2", "0"), item("Hull", "1", "0")] })
        .message,
    ).toMatch(/"Leeds" gives the change "up"/)
  })

  it("notes fewer than three items and draws them, and refuses more than the body holds", () => {
    const items = (count: number) =>
      Array.from({ length: count }, (_, at) => item(`Store ${String(at + 1)}`, String(90 - at), "0"))
    expect(pastLimit("ranking-table", { items: items(3) })).toEqual({ notes: [], problems: [] })
    for (const count of [1, 2])
      expect(pastLimit("ranking-table", { items: items(count) })).toEqual({
        notes: [expect.stringMatching(/^items block-count: \d ranked items? makes? a thin/)],
        problems: [],
      })
    expect(refusal("ranking-table", { items: items(13) }).field).toBe("box")
  })
})
