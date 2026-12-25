import { expect, it } from "vitest"
import type { Frame, Reel } from "./reel"
import { watchPace } from "./run-show"

function framesUntilSlow(gap: (at: number) => number): number | undefined {
  let watch: Frame | undefined
  let slow = false
  const reel = {
    frame(run: Frame) {
      watch = run
      return () => undefined
    },
  } as unknown as Reel
  watchPace(reel, () => (slow = true))
  let now = 0
  for (let at = 1; at <= 200; at += 1) {
    now += gap(at)
    const goesOn = watch!(0, 0, now)
    if (slow) return at
    if (goesOn === false) return undefined
  }
  return undefined
}

it("lets a computer that draws 20 frames a second play the show", () => {
  expect(framesUntilSlow(() => 50)).toBeUndefined()
})

it("forgives slow first frames and one long pause in another tab", () => {
  expect(framesUntilSlow((at) => (at <= 4 ? 3_000 : at === 12 ? 60_000 : 17))).toBeUndefined()
})

it("gives up within a few frames when each one takes a second", () => {
  expect(framesUntilSlow(() => 1_000)).toBeLessThan(15)
})
