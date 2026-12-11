import { describe, expect, it, vi } from "vitest"

import type { TemplateNode } from "../tree/index.js"
import { RepeatedPartError, resolved } from "./template-joins.js"

const unbound = (name: string) => ({ name, value: undefined })

const searches = [
  "indexOf",
  "lastIndexOf",
  "includes",
  "find",
  "findIndex",
  "findLast",
  "findLastIndex",
  "some",
  "every",
  "filter",
] as const

function itemsRead(work: () => void, limit: number): number {
  let read = 0
  const spies = searches.map((key) => {
    const original = Array.prototype[key] as (...args: unknown[]) => unknown
    return vi.spyOn(Array.prototype, key).mockImplementation(function (this: unknown[], ...args: unknown[]) {
      read += this.length
      if (read > limit) throw new Error(`read ${String(read)} items`)
      return original.apply(this, args)
    } as never)
  })
  try {
    work()
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
  return read
}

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

  it("reads 40,000 items a few times, not once for every item", () => {
    const names = Array.from({ length: 40_000 }, (_, at) => `item ${String(at)}`)
    const frame = frameOf(names)
    let children = 0
    const read = itemsRead(() => {
      children = resolved(frame, unbound).children?.length ?? 0
    }, names.length * 10)
    expect(children).toBe(40_000)
    expect(read).toBeLessThan(names.length * 10)
  })
})
