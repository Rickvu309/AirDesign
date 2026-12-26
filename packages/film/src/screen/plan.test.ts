import { expect, test } from "vitest"
import { itemsIn } from "./items.js"
import type { Piece } from "./pieces.js"
import { leaning, risen, through, timesOf, type View } from "./plan.js"
import { frameIn } from "./read.js"
import { doingOf, type Moved, shuffled, verbs } from "./verbs.js"
import { viewsOf } from "./views.js"

test("press, arrival, fall and landing follow each other and leave time to read the screen", () => {
  for (const beats of [6, 8, 12, 16, 20, 32]) {
    const { press, arrives, falls, lands } = timesOf(beats)
    expect(
      [press, arrives, falls, lands, beats].toSorted((a, b) => a - b),
      `${beats}`,
    ).toEqual([press, arrives, falls, lands, beats])
    expect(new Set([press, arrives, falls, lands]).size).toBe(4)
    expect(beats - lands).toBeGreaterThan(0.9)
  }
})

test("the camera passes through every view, stays on the last, and never jumps", () => {
  const view = (at: number, x: number, far: number, el: number): View => ({ at, look: [x, 0, 0], far, az: 0, el })
  const views = [view(0, 0, 100, 10), view(4, 300, 400, 20), view(6, 320, 380, 15), view(10, 0, 2000, 90)]
  for (const { at, look, far, el } of views) {
    const seen = through(views, at)
    expect([seen.look[0], seen.far, seen.el].map(Math.round)).toEqual([look[0], far, el])
  }
  expect(through(views, 14)).toEqual(through(views, 10))
  const steps = Array.from({ length: 200 }, (_, at) => through(views, at / 20).look[0])
  expect(Math.max(...steps.slice(1).map((x, at) => Math.abs(x - steps[at]!)))).toBeLessThan(12)
})

test("everything that stood up lies flat again", () => {
  expect(leaning(5, -1, 90)).toBeCloseTo(Math.PI / 2)
  expect(leaning(5, 0.95, 90)).toBeCloseTo(0, 9)
  expect(risen(5, -1)).toBeCloseTo(1)
  expect(risen(5, 0.7)).toBe(0)
})

const places = { press: { x: 600, y: 700, width: 60, height: 30 }, words: { x: 100, y: 700, width: 300, height: 30 } }
const hero = { x: 0, y: 0, width: 900, height: 600 }
const line = (y: number): Piece => ({
  ...{ x: 100, y, width: 300, height: 20, deep: 0, under: -1, on: 0, own: null, whole: false, step: 0 },
  cells: new Uint32Array(6000),
})
const lines = [100, 160, 220, 280, 340].map(line)
const items = itemsIn(lines, hero, new Map(), 1)
const besides = lines.map((each, at) => ({ ...each, x: 100 + at * 150, y: 200, width: 100, height: 20 }))
const inOneRow = itemsIn(
  besides,
  hero,
  new Map(besides.map((_, at) => [at, { pivot: [0, 0], along: 1, order: at, long: 20, lean: 64 }])),
  1,
)

test("the camera's views follow each other, in short shots too", () => {
  const typed = [places.words, null].flatMap((words) => [0.5, 1, 2, 4, 8, 16].map((beats) => ({ words, beats })))
  for (const { words, beats } of typed) {
    const staging = {
      ...places,
      words,
      hero,
      pieces: lines,
      stands: new Map(),
      width: 1440,
      height: 900,
      unit: 1,
      doing: null,
    }
    const views = viewsOf(staging, timesOf(beats, words === null), 16 / 9)
    const beatsAt = views.map(({ at }) => at)
    expect(views[0]!.el === 90, "with nothing typed the film opens on the whole screen").toBe(words === null)
    expect(beatsAt, `${beats}`).toEqual(beatsAt.toSorted((a, b) => a - b))
    expect(new Set(beatsAt).size, `${beats}`).toBe(beatsAt.length)
  }
})

test("whatever a press causes, every line moves and is home before the screen lands", () => {
  const far = ({ shift, lift, yaw, curl, slide }: Moved) => Math.hypot(...shift, lift, yaw * 100, ...curl, slide)
  const cases = [items, inOneRow].flatMap((all) => [6, 12, 20].map((beats) => ({ all, beats })))
  for (const verb of verbs.filter((each) => each !== "stand"))
    for (const { all, beats } of cases) {
      const times = timesOf(beats)
      const doing = doingOf(verb, { items: all, press: places.press, times, unit: 1 })!
      const most = items.all.map((_, item) =>
        Math.max(...Array.from({ length: 80 }, (_, at) => far(doing.moved(item, (at / 80) * times.lands)))),
      )
      expect(Math.min(...most), `${verb} ${beats}`).toBeGreaterThan(4)
      for (const item of items.all.keys())
        expect(far(doing.moved(item, times.lands)), `${verb} ${beats} ${item}`).toBeLessThan(1e-6)
    }
})

test("sorting ends with everything in its own place", () => {
  const { slots, steps } = shuffled(9)
  const now = [...slots]
  expect(now).not.toEqual(now.toSorted((a, b) => a - b))
  for (const { slot, from } of steps) [now[slot], now[from]] = [now[from]!, now[slot]!]
  expect(now).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
})

test("a screenshot of another size is laid from the top, or whole in the middle", () => {
  const sides = { width: 1440, height: 900 }
  expect(frameIn({ width: 2880, height: 1800 }, sides)).toEqual({ x: 0, y: 0, width: 1440, height: 900 })
  expect(frameIn({ width: 1440, height: 600 }, sides)).toEqual({ x: 0, y: 0, width: 1440, height: 600 })
  expect(frameIn({ width: 400, height: 800 }, sides)).toEqual({ x: 495, y: 0, width: 450, height: 900 })
})

test("nothing jumps while a long list sorts itself", () => {
  const rows = Array.from({ length: 16 }, (_, at) => line(40 + at * 34))
  const table = itemsIn(rows, hero, new Map(), 1)
  const times = timesOf(16)
  const step = 1 / 200
  const { moved } = doingOf("sort", { items: table, press: places.press, times, unit: 1 })!
  const jumps = table.all.flatMap((_, item) =>
    Array.from({ length: Math.floor(times.lands / step) }, (_none, at) =>
      Math.abs(moved(item, (at + 1) * step).shift[1] - moved(item, at * step).shift[1]),
    ),
  )
  expect(Math.max(...jumps)).toBeLessThan(20)
})
