import { expect, it } from "vitest"

import { kindOf } from "./picture-kind"

const width = 120
const rows = 40

function drawn(at: (x: number, y: number) => readonly [number, number, number, number?]) {
  const pixels: number[] = []
  for (let y = 0; y < rows; y += 1)
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue, solid = 255] = at(x, y)
      pixels.push(red, green, blue, solid)
    }
  return pixels
}

const wave = (x: number, y: number) => Math.round(120 + 60 * Math.sin(x / 9 + y / 7) + ((x * 37 + y * 91) % 13))
const card = (x: number) => (x % 30 < 12 ? 255 : 30)

it("a drawn page is a screen: its colors change at once, from one even part to the next", () => {
  expect(
    kindOf(
      drawn((x) => [card(x), card(x), card(x)]),
      width,
    ),
  ).toBe("screen")
})

it("a camera's picture is a photo: no two neighbors are the same", () => {
  expect(
    kindOf(
      drawn((x, y) => [wave(x, y), wave(x + 3, y), wave(y, x)]),
      width,
    ),
  ).toBe("photo")
})

it("one even color with soft edges can be either, so somebody has to look", () => {
  const soft = (x: number, y: number) => (x < 40 ? 255 : Math.max(wave(x, y), 255 - (x - 40) * 8))
  expect(
    kindOf(
      drawn((x, y) => [soft(x, y), soft(x, y), soft(x, y)]),
      width,
    ),
  ).toBe("unsure")
})

it("see-through parts don't count, so the outline of a cut-out thing makes no screen", () => {
  const thing = drawn((x, y) => (x % 30 < 12 ? [0, 0, 0, 0] : [wave(x, y), wave(x + 3, y), wave(y, x)]))
  expect(kindOf(thing, width)).toBe("photo")
})
