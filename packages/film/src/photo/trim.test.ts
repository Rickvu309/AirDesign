import { expect, it } from "vitest"
import { cells } from "./distance.js"
import { partOf } from "./trim.js"

const drawn = (left: number, top: number, right: number, bottom: number) =>
  Uint8Array.from({ length: cells * cells }, (_, at) => {
    const [x, y] = [(at % cells) / cells, Math.floor(at / cells) / cells]
    return x >= left && x < right && y >= top && y < bottom ? 1 : 0
  })

it("finds a small thing at the side of its photo, with a little room around it", () => {
  const { x, y, width, height } = partOf(drawn(0.125, 0.5, 0.375, 0.75))!
  expect(x + width / 2).toBeCloseTo(0.25)
  expect(y + height / 2).toBeCloseTo(0.625)
  expect(width).toBeCloseTo(0.264)
  expect(height).toBeCloseTo(0.264)
})

it("stays inside the photo, and finds nothing in an empty one", () => {
  expect(partOf(drawn(0, 0, 1, 1))).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  expect(partOf(new Uint8Array(cells * cells))).toBeNull()
})
