import { expect, it } from "vitest"
import { eased, filmed, held, shotAt, wayTo } from "@/present/cubes/cube-camera"
import { onSlide } from "@/present/cubes/cube-space"

const view = { centre: [0, 0, 0] as const, turn: 24, tilt: 17, away: 100, scale: 10, dx: 0, dy: 0 }
const placed = { view, x: 40, y: 60 }
const spot = [3, 5, 2] as const

it.each(["build", "fly"])("lands exactly on the slide's own drawing after a %s", (act) => {
  const seen = onSlide(filmed(placed, shotAt(act, 1, 1)), spot)
  const drawn = onSlide(placed, spot)
  expect(seen.x).toBeCloseTo(drawn.x, 9)
  expect(seen.y).toBeCloseTo(drawn.y, 9)
})

it.each(["fly", "drop"])("starts a %s from where the cubes already stand", (act) => {
  const seen = onSlide(filmed(placed, shotAt(act, 0, -1)), spot)
  const drawn = onSlide(placed, spot)
  expect(seen.x).toBeCloseTo(drawn.x, 9)
  expect(seen.y).toBeCloseTo(drawn.y, 9)
})

it("goes round the other way when the talk goes back", () => {
  const [on, back] = ([1, -1] as const).map((way) => shotAt("fly", 0.5, way))
  expect(on!.turn).toBeGreaterThan(20)
  expect(back!.turn).toBe(-on!.turn)
  expect(back!.close).toBe(on!.close)
})

it("walks up to the cubes, so they grow, and never looks at them from below the page or straight above", () => {
  const near = filmed(placed, shotAt("build", 0.2, 1))
  expect(near.view.away).toBeLessThan(view.away)
  expect(onSlide(near, [0, 0, 0]).grow).toBeGreaterThan(onSlide(placed, [0, 0, 0]).grow)
  expect(near.view.tilt).toBeGreaterThan(view.tilt)
  expect(near.view.tilt).toBeLessThan(90)
})

it("lets go of an interrupted move without a jump", () => {
  const shot = shotAt("build", 0.3, 1)
  expect(eased(shot, 0)).toEqual(shot)
  expect(Math.abs(eased(shot, 2).turn - held.turn)).toBeLessThan(0.01)
})

it("steps back during a flight so the cubes stay on the slide, and not again when one flight cuts another", () => {
  expect(filmed(placed, shotAt("fly", 0.5, 1)).view.away).toBeGreaterThan(view.away)
  expect(filmed(placed, shotAt("fly", 0.5, 1, true)).view.away).toBe(view.away)
})

it.each([
  [60, 1],
  [-60, -1],
] as const)("never goes behind cubes that are already turned %i degrees", (turn, way) => {
  const seen = filmed({ ...placed, view: { ...view, turn } }, shotAt("build", 0, way))
  expect(Math.abs(seen.view.turn)).toBe(80)
})

it("counts the end of the show as after every slide", () => {
  expect([wayTo(0, 1), wayTo(3, 2), wayTo(3, -1), wayTo(-1, 3)]).toEqual([1, -1, 1, -1])
})
