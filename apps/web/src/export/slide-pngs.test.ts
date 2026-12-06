import { expect, it } from "vitest"
import { pngName, pngSize } from "./slide-pngs"

it("saves a 1920 by 1080 slide at twice its size", () => {
  expect(pngSize({ w: 1920, h: 1080 })).toEqual({ w: 3840, h: 2160 })
})

it("keeps a huge slide inside the largest canvas every browser draws", () => {
  const { w, h } = pngSize({ w: 8000, h: 4500 })
  expect(w).toBeLessThan(8000)
  expect(w * h).toBeLessThanOrEqual(16_777_216)
})

it("keeps each side of a long, thin slide inside the widest canvas", () => {
  expect(pngSize({ w: 20_000, h: 500 }).w).toBeLessThanOrEqual(16_384)
})

it("names each file by deck and slide number, padded so a folder sorts in deck order", () => {
  expect(pngName("Plan", 3, 9)).toBe("Plan 3.png")
  expect(pngName("Plan", 3, 12)).toBe("Plan 03.png")
  expect(pngName("Q3: plan/draft", 10, 12)).toBe("Q3 plan draft 10.png")
})
