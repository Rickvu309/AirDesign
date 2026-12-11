import { describe, expect, it } from "vitest"

import type { TemplateNode } from "../tree/index.js"
import { RepeatedPartError, resolved } from "./template-joins.js"

const unbound = (name: string) => ({ name, value: undefined })

const frameOf = (names: readonly string[]): TemplateNode => ({
  type: "frame",
  name: "chart",
  children: names.map((name) => ({ type: "shape", name })),
})

describe("a block's items keep different names", () => {
  it("refuses two items that draw as one, wherever the second sits", () => {
    const names = Array.from({ length: 500 }, (_, at) => `item ${String(at)}`)
    expect(() => resolved(frameOf([...names, "item 0"]), unbound)).toThrow(RepeatedPartError)
    expect(() => resolved(frameOf(["item 7", ...names]), unbound)).toThrow(RepeatedPartError)
    expect(resolved(frameOf(names), unbound).children).toHaveLength(500)
  })

  it("checks 40,000 items in a small part of the thread's bound", () => {
    const names = Array.from({ length: 40_000 }, (_, at) => `item ${String(at)}`)
    const before = process.threadCpuUsage()
    const tree = resolved(frameOf(names), unbound)
    const { user, system } = process.threadCpuUsage(before)
    expect(tree.children).toHaveLength(40_000)
    expect((user + system) / 1_000).toBeLessThan(250)
  })
})
