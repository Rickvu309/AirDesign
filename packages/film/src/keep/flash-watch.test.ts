import { describe, expect, it } from "vitest"
import { flashWatch } from "./flash-watch.js"
import { type Grid, gridFor } from "./glance.js"

type Light = (x: number, y: number) => number

const grid = gridFor(1920, 1080)

function glance(light: Light, red: Light = () => 0, { wide, high }: Grid = grid) {
  const seen = new Uint8Array(wide * high * 2)
  for (let cell = 0; cell < wide * high; cell++) {
    const [x, y] = [((cell % wide) + 0.5) / wide, (Math.floor(cell / wide) + 0.5) / high]
    seen[cell * 2] = Math.round(255 * Math.sqrt(light(x, y)))
    seen[cell * 2 + 1] = Math.round(255 * Math.sqrt(red(x, y)))
  }
  return seen
}

const even = (value: number) => glance(() => value)
const inside =
  (right: number, bottom: number, on = 0.6): Light =>
  (x, y) =>
    x < right && y < bottom ? on : 0.02

const blinking = (off: Uint8Array, on: Uint8Array, every: number, frames = 48) =>
  Array.from({ length: frames }, (_, frame) => (Math.floor(frame / every) % 2 === 0 ? off : on))

function look(glances: readonly (Uint8Array | null)[], fps = 24, on = grid) {
  const watch = flashWatch(on, fps)
  for (const each of glances) {
    if (each === null) watch.miss(1)
    else watch.add(each)
  }
  return watch.end()
}
const flashes = (off: Uint8Array, on: Uint8Array, every = 3) => look(blinking(off, on, every)).found

describe("pictures that flash", () => {
  it("counts a pair of swings as one flash and names where it happens", () => {
    expect(flashes(even(0.02), even(0.6))).toEqual([{ from: 3, to: 45, count: 4, red: false, everywhere: true }])
  })

  it("speaks at three a second and stays silent at two and a half", () => {
    expect(flashes(even(0.02), even(0.6), 4)[0]).toMatchObject({ count: 3 })
    expect(flashes(even(0.02), even(0.6), 5)).toEqual([])
  })

  it("follows the published limits for light, darkness and red", () => {
    expect(flashes(even(0.2), even(0.32))).toHaveLength(1)
    expect(flashes(even(0.2), even(0.28))).toEqual([])
    expect(flashes(even(0.78), even(0.95))).toHaveLength(1)
    expect(flashes(even(0.83), even(0.98))).toEqual([])
    const redder = (red: number) =>
      flashes(
        even(0.2),
        glance(
          () => 0.2,
          () => red,
        ),
      )
    expect(redder(0.08)[0]).toMatchObject({ red: true, count: 4 })
    expect(redder(0.05)).toEqual([])
  })

  it("looks at every part of the picture, whatever its shape", () => {
    expect(flashes(even(0.02), glance(inside(0.34, 0.34)))[0]).toMatchObject({ count: 4, everywhere: false })
    expect(flashes(even(0.02), glance(inside(0.12, 0.12)))).toEqual([])
    const tall = gridFor(1080, 1920)
    const foot = glance((x, y) => (x > 0.66 && y > 0.66 ? 0.6 : 0.02), undefined, tall)
    const dark = glance(() => 0.02, undefined, tall)
    expect(look(blinking(dark, foot, 3), 24, tall).found[0]).toMatchObject({ count: 4, everywhere: false })
  })

  it("does not add up places that light once each", () => {
    const panel = (at: number) => glance((x) => (Math.floor(x * 3) === at ? 0.6 : 0.02))
    const passing = [panel(0), panel(1), panel(2)].flatMap((each) => Array.from({ length: 3 }, () => each))
    expect(look([even(0.02), ...passing, even(0.02)]).found).toEqual([])
  })

  it("finds light that comes and goes over several frames, at any speed", () => {
    for (const fps of [24, 25, 30, 60]) {
      const pulse = Array.from({ length: fps * 2 }, (_, at) =>
        even(0.3 - 0.28 * Math.cos((at / fps) * 4 * 2 * Math.PI)),
      )
      expect(look(pulse, fps).found[0]?.count, `${fps}`).toBeGreaterThanOrEqual(3.5)
      const slow = Array.from({ length: fps * 3 }, (_, at) => even(0.3 - 0.28 * Math.cos((at / fps) * 2 * 2 * Math.PI)))
      expect(look(slow, fps).found, `${fps}`).toEqual([])
    }
  })

  it("finds an edge that swings back over what it lit last", () => {
    for (const top of [0.1, 0.2]) {
      const edge = Array.from({ length: 120 }, (_, at) => {
        const share = Math.abs((((at / 60) * 3.5) % 1) * 2 - 1)
        return glance((_x, y) => (y < top + 0.3 * share ? 0.8 : 0.02))
      })
      expect(look(edge, 60).found[0]?.count, `${top}`).toBeGreaterThanOrEqual(3)
    }
  })

  it("measures a swing from the highest and lowest light, not from where the last one was noticed", () => {
    const creeping = [even(0.17), even(0.275), ...blinking(even(0.36), even(0.2), 3)]
    expect(look(creeping).found).toHaveLength(1)
  })

  it("says how much of the film it saw, and joins nothing across what is missing", () => {
    const seen = blinking(even(0.02), even(0.6), 3)
    expect(look(seen).seen).toBe(1)
    const holed = look(seen.map((each, frame) => (frame % 12 === 0 ? null : each)))
    expect(holed).toEqual({ seen: 44 / 48, found: [] })
  })
})
