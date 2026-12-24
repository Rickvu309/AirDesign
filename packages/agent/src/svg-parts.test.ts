import { expect, it, vi } from "vitest"

import { Parts } from "./svg-parts.js"

it("numbers repeated ids past names the drawing already uses, and keeps odd ones", () => {
  const parts = new Parts()
  for (const [i, id] of ["Leaf", "Leaf 2", "Leaf", "Leaf", "__proto__"].entries()) parts.add(id, `n${String(i)}`)
  expect(Object.entries(parts.all())).toEqual([
    ["Leaf", "n0"],
    ["Leaf 2", "n1"],
    ["Leaf 3", "n2"],
    ["Leaf 4", "n3"],
    ["__proto__", "n4"],
  ])
})

it("numbers thousands of repeats of one id without counting from the start each time", () => {
  const looks = vi.spyOn(Map.prototype, "has")
  try {
    const parts = new Parts()
    for (let i = 0; i < 4_000; i += 1) parts.add("Leaf", String(i))
    expect(Object.keys(parts.all()).at(-1)).toBe("Leaf 4000")
    expect(looks.mock.calls.length).toBeLessThan(20_000)
  } finally {
    looks.mockRestore()
  }
})
