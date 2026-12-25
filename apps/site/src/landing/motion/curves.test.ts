import { expect, it } from "vitest"
import { between, clamp, easeInOut, easeOut, follow, knock, lerp, smooth, spring } from "./curves"

it("keeps a value inside its limits", () => {
  expect([clamp(-1), clamp(0.4), clamp(3), clamp(9, 2, 5)]).toEqual([0, 0.4, 1, 5])
  expect([between(1, 2, 4), between(3, 2, 4), between(9, 2, 4)]).toEqual([0, 0.5, 1])
  expect(lerp(10, 20, 0.25)).toBe(12.5)
})

it("starts every easing at nothing and ends it at the whole", () => {
  for (const ease of [smooth, easeOut, easeInOut]) {
    expect(ease(0)).toBe(0)
    expect(ease(1)).toBe(1)
  }
  expect(easeInOut(0.5)).toBe(0.5)
})

it("springs past its mark and settles on it", () => {
  const path = Array.from({ length: 200 }, (_, step) => spring(step / 50, 2, 0.4))
  expect(path[0]).toBe(0)
  expect(Math.max(...path)).toBeGreaterThan(1.1)
  expect(path.at(-1)).toBeCloseTo(1, 3)
})

it("knocks and comes back to rest", () => {
  expect(knock(-1, 2, 5)).toBe(0)
  expect(knock(0.1, 2, 5)).toBeGreaterThan(0.4)
  expect(knock(4, 2, 5)).toBeCloseTo(0, 6)
})

it("follows as far in two short frames as in one long one", () => {
  const long = follow(8, 0.032)
  const short = follow(8, 0.016)
  expect(short + (1 - short) * short).toBeCloseTo(long, 10)
})
