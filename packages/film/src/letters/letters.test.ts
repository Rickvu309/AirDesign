import { expect, it } from "vitest"
import { geist } from "../testing/geist.js"
import { joined } from "./letters.js"
import { letterDepth, solidLetter } from "./solid.js"

const letters = await geist()
const { line } = letters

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

it("says which letters it lacks, and borrows them from another typeface", () => {
  expect(letters.lacks("Cà phê\n_ 9€")).toBe("")
  expect(letters.lacks("A 語 語 🥾")).toBe("語 🥾")
  const poor = { ...letters, lacks: (text: string) => (text.includes("B") ? "B" : "") }
  const both = joined(poor, letters)
  expect(both.lacks("ABA")).toBe("")
  const { glyphs, wide } = both.line("ABA")
  expect(glyphs.map(({ text }) => text)).toEqual(["A", "B", "A"])
  expect(glyphs[2]!.from).toBeCloseTo(line("A").wide + line("B").wide)
  expect(wide).toBeCloseTo(2 * line("A").wide + line("B").wide)
  expect(both.line("ABA")).toBe(both.line("ABA"))
})

const sharp = {
  text: "N",
  from: 0,
  wide: 1,
  edge: 0.02,
  steps: [
    { type: "M", values: [0, 0] },
    { type: "L", values: [0, 1] },
    { type: "L", values: [0.8, 1] },
    { type: "L", values: [0.8, 0.99] },
    { type: "L", values: [0.05, 0.01] },
    { type: "L", values: [0.8, 0.01] },
    { type: "L", values: [0.8, 0] },
    { type: "Z", values: [] },
  ],
}

it("never fills a letter in, however thin its strokes are", () => {
  const { array } = solidLetter(sharp)!.getAttribute("position")
  let volume = 0
  for (let at = 0; at < array.length; at += 9) {
    const [a, b, c, d, e, f, g, h, i] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((each) => array[at + each]!) as number[] & {
      length: 9
    }
    volume += (a! * (e! * i! - f! * h!) - b! * (d! * i! - f! * g!) + c! * (d! * h! - e! * g!)) / 6
  }
  const area = 0.8 - (0.75 * 0.98) / 2
  expect(volume).toBeLessThan(area * letterDepth * 1.01)
  expect(volume).toBeGreaterThan(area * letterDepth * 0.5)
})
