import { expect, it } from "vitest"
import { gapOf, rowsOf } from "./rows"

const shapes = [16 / 9, 0.7, 16 / 9, 1, 16 / 9, 9 / 16, 16 / 9, 0.8, 16 / 9, 16 / 9, 0.7, 1, 16 / 9]
const itself = (ratio: number) => ratio
const wide = (items: readonly number[], height: number, narrow: boolean) =>
  items.reduce((sum, ratio) => sum + ratio * height, 0) + gapOf(narrow) * (items.length - 1)

it("fills the width with each full row, at every size, and keeps the files in order", () => {
  for (const width of [288, 358, 700, 1040, 1520])
    for (const searching of [false, true]) {
      const narrow = width < 600
      const rows = rowsOf(shapes, itself, { width, height: 800, narrow }, searching)
      expect(rows.flatMap(({ items }) => items)).toEqual(shapes)
      for (const { items, height } of rows.slice(0, -1)) expect(wide(items, height, narrow)).toBeCloseTo(width)
      for (const { items, height } of rows) expect(wide(items, height, narrow)).toBeLessThanOrEqual(width + 0.01)
    }
})

it("makes a few found files bigger than they are among all files", () => {
  const room = { width: 1040, height: 900, narrow: false }
  const [browsed] = rowsOf(shapes, itself, room, false)
  const [found] = rowsOf(shapes.slice(0, 2), itself, room, true)
  expect(found?.height).toBeGreaterThan(browsed?.height ?? 0)
})

it("never makes a file wider than the page, however wide its shape", () => {
  const [row] = rowsOf([6], itself, { width: 288, height: 700, narrow: true }, false)
  expect((row?.height ?? 0) * 6).toBeLessThanOrEqual(288)
})
