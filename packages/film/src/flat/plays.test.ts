import { expect, it } from "vitest"
import { clockOf, momentIn } from "./plays.js"

it("runs a recording from its own start at its own speed", () => {
  const clock = clockOf({ from: 3, speed: 2 }, [])
  expect([0, 1, 4].map((beat) => clock(beat, 0.5))).toEqual([3, 4, 7])
})

it("stands still while the speed is 0, and never runs back", () => {
  const keys = [
    { at: 2, speed: 1 },
    { at: 2, speed: 0 },
    { at: 4, speed: 0 },
    { at: 4, speed: 4 },
  ]
  const clock = clockOf({}, [{ keys }])
  expect(clock(2, 0.5)).toBeCloseTo(1, 6)
  expect(clock(3.7, 0.5)).toBeCloseTo(1, 6)
  expect(clock(5, 0.5)).toBeCloseTo(3, 6)
})

it("gives the same moment whichever beat is asked for first", () => {
  const keys = [
    { at: 0, speed: 0.2 },
    { at: 3, speed: 6, ease: "guided" as const },
  ]
  const [one, other] = [clockOf({}, [{ keys }]), clockOf({}, [{ keys }])]
  const late = one(2.6, 0.5)
  for (const beat of [0.1, 1, 2]) other(beat, 0.5)
  expect(other(2.6, 0.5)).toBe(late)
})

it("starts again at its end, or holds its last picture", () => {
  expect(momentIn(5, 4, { from: 1 })).toBe(2)
  expect(momentIn(5, 4, { from: 1, hold: true })).toBe(4)
  expect(momentIn(9, 4, { from: 6 })).toBe(4)
})
