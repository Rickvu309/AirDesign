import { describe, expect, it } from "vitest"
import { inkBox, inkDrawSize } from "./ink-box.js"

function painted(width: number, height: number, channels: 1 | 4, ink: (x: number, y: number) => number) {
  const pixels = new Uint8Array(width * height * channels)
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) pixels[(y * width + x) * channels + channels - 1] = ink(x, y)
  return pixels
}

describe("the box around an image's visible pixels", () => {
  it("finds the ink inside a see-through margin, from colour pixels or an alpha channel alone", () => {
    const mark = (x: number, y: number) => (x >= 20 && x < 80 && y >= 10 && y < 30 ? 255 : 0)
    expect(inkBox(painted(100, 40, 4, mark), 100, 40, 4)).toEqual({ x: 20, y: 10, w: 60, h: 20 })
    expect(inkBox(painted(100, 40, 1, mark), 100, 40, 1)).toEqual({ x: 20, y: 10, w: 60, h: 20 })
  })

  it("treats a pixel almost wholly see-through as margin, and a faint edge as ink", () => {
    const edge = (x: number, y: number) => (x === 2 && y === 3 ? 40 : x === 9 && y === 9 ? 3 : 0)
    expect(inkBox(painted(10, 10, 4, edge), 10, 10, 4)).toEqual({ x: 2, y: 3, w: 1, h: 1 })
  })

  it("finds nothing in a wholly see-through image", () => {
    expect(
      inkBox(
        painted(8, 8, 4, () => 0),
        8,
        8,
        4,
      ),
    ).toBeNull()
  })
})

it("draws a vector at least 512 and at most 2048 pixels on its long side to find its ink", () => {
  expect(inkDrawSize({ width: 100, height: 25 })).toEqual({ width: 512, height: 128 })
  expect(inkDrawSize({ width: 1000, height: 1000 })).toEqual({ width: 1000, height: 1000 })
  expect(inkDrawSize({ width: 20_000, height: 10_000 })).toEqual({ width: 2048, height: 1024 })
})
