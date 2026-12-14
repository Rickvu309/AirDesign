import { describe, expect, it } from "vitest"
import { emptyGrid, erode, type Grid, like } from "./raster.js"

function referenceErode(grid: Grid, radius: number): Grid {
  const r = Math.round(radius * grid.scale)
  if (r <= 0) return grid
  const { width, height } = grid
  const pass = (source: Float32Array, length: number, stride: number, count: number, step: number) => {
    const target = new Float32Array(source.length)
    for (let line = 0; line < count; line += 1)
      for (let i = 0; i < length; i += 1) {
        let low = 1
        for (let j = Math.max(0, i - r); j <= Math.min(length - 1, i + r) && low > 0; j += 1)
          low = Math.min(low, source[line * step + j * stride]!)
        if (i - r < 0 || i + r >= length) low = 0
        target[line * step + i * stride] = low
      }
    return target
  }
  return like(grid, pass(pass(grid.data, width, 1, height, width), height, width, width, 1))
}

describe("raster erode", () => {
  it("matches exact separable minimum erosion across radii, scales, and border rules", () => {
    const grid = emptyGrid(0, 0, 40, 28, 1.5)
    for (let y = 0; y < grid.height; y += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        const at = y * grid.width + x
        grid.data[at] = ((x * 31 + y * 17) % 100) / 80
      }
    }
    expect(erode(grid, 0)).toBe(grid)
    for (const radius of [0.2, 1, 2, 5, 12, 20, 40]) {
      const got = erode(grid, radius)
      const want = referenceErode(grid, radius)
      expect(got.data).toEqual(want.data)
    }
  })

  it("handles narrow grids and zero-filled gaps identically to the reference pass", () => {
    const grid = emptyGrid(0, 0, 15, 9, 1)
    grid.data.fill(0.85)
    grid.data[4 * 15 + 7] = 0
    grid.data[2 * 15 + 10] = 0.25
    for (const radius of [1, 2, 4, 5]) {
      expect(erode(grid, radius).data).toEqual(referenceErode(grid, radius).data)
    }
  })
})
