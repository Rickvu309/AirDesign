import { expect, it } from "vitest"
import { geist } from "../testing/geist.js"
import { letterDepth, solidLetter } from "./solid.js"

const { line } = await geist()

it("measures a line in capitals", () => {
  const { glyphs, wide, low } = line("HI")
  expect(glyphs.map(({ text }) => text)).toEqual(["H", "I"])
  expect(glyphs[1]!.from).toBeCloseTo(glyphs[0]!.wide)
  expect(wide).toBeCloseTo(glyphs[0]!.wide + glyphs[1]!.wide)
  expect(low).toBe(0)
  expect(line("gap").low).toBeLessThan(-0.1)
})

it("keeps a letter whole with its marks, however it was typed", () => {
  const words = "Cà phê đậm đà ở Huế"
  expect(line(words).glyphs.map(({ text }) => text)).toEqual([...words])
  expect(line(words.normalize("NFD"))).toBe(line(words))
  const high = (text: string) =>
    Math.max(...line(text).glyphs[0]!.steps.flatMap(({ values }) => values.filter((_, at) => at % 2 === 1)))
  expect(high("Ế")).toBeGreaterThan(high("E") + 0.2)
})

it("cuts a solid letter as high as a capital, with its hole", () => {
  const solid = solidLetter(line("H").glyphs[0]!)!
  solid.computeBoundingBox()
  const { min, max } = solid.boundingBox!
  expect(min.y).toBeCloseTo(0, 2)
  expect(max.y).toBeCloseTo(1, 2)
  expect(max.z - min.z).toBeCloseTo(letterDepth, 5)
  const middle = line("O").glyphs[0]!
  const places = solidLetter(middle)!.getAttribute("position")
  const nearest = Math.min(
    ...Array.from({ length: places.count }, (_, at) =>
      Math.hypot(places.getX(at) - middle.wide / 2, places.getY(at) - 0.5),
    ),
  )
  expect(nearest).toBeGreaterThan(0.15)
  expect(solidLetter(line(" ").glyphs[0]!)).toBeNull()
})
