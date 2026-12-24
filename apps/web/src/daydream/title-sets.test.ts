import { beforeAll, expect, it, vi } from "vitest"
import { looks } from "@/daydream/looks"
import { setTitle } from "@/daydream/title-sets"

beforeAll(() => {
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) })
  return () => vi.unstubAllGlobals()
})

const turns = [0, 1, 2, 3, 4, 5]

it.each([1, 2, 7, 26])("keeps every word of a title of %i words on the slide, in every setting", (count) => {
  const words = Array.from({ length: count }, (_, index) => `word${String(index)}`)
  for (const turn of turns)
    for (const { x, y, size } of setTitle(words, looks.swiss, turn, 24).spots) {
      expect(size).toBeGreaterThan(5)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThan(0)
      expect(y + size).toBeLessThan(360)
    }
})

it("sets Arabic words from the right, and leaves the words around them in place", () => {
  const { spots } = setTitle(["Plan", "خطة", "الإطلاق", "2026"], looks.swiss, 4, 0)
  const line = spots.filter(({ y }) => y === spots[1]!.y)
  expect(line.length).toBeGreaterThan(1)
  expect(spots[1]!.x).toBeGreaterThan(spots[2]!.x)
})

it("keeps the lines of a Chinese title apart", () => {
  const { spots } = setTitle(["我们", "的", "发布", "计划", "和", "预算"], looks.swiss, 0, 0)
  const lines = [...new Map(spots.map((spot) => [spot.y, spot.size]))]
  expect(lines.length).toBeGreaterThan(1)
  lines.slice(1).forEach(([y], index) => expect(y - lines[index]![0]).toBeGreaterThan(lines[index]![1]))
})
