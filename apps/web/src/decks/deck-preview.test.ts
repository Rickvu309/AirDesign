import { expect, it } from "vitest"
import { fittedSlide } from "./deck-preview"

it("fits a thumbnail to its deck's own slide shape", () => {
  const box = { width: 332, height: 232 }
  expect(fittedSlide(box, { width: 1440, height: 1080 })).toEqual({ width: 266, height: 199.5 })
  expect(fittedSlide(box, { width: 1920, height: 1080 })).toEqual({ width: 300, height: 168.75 })
})

it("fits nothing into a box smaller than its inset", () => {
  expect(fittedSlide({ width: 20, height: 20 }, { width: 1440, height: 1080 })).toEqual({ width: 0, height: 0 })
})
