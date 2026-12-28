import { expect, test } from "vitest"

import { momentsIn } from "./record/moments.ts"
import type { Box } from "./photo-wire.ts"

const [width, height, rate] = [320, 200, 12]
type Drawing = (paint: (box: readonly [number, number, number, number], grey: number) => void, second: number) => void

function filmed(seconds: number, draw: Drawing) {
  const frames = Array.from({ length: seconds * rate }, (_, at) => {
    const frame = new Uint8Array(width * height).fill(240)
    draw(([x, y, w, h], grey) => {
      for (let row = Math.max(0, y); row < Math.min(height, y + h); row += 1)
        frame.fill(grey, row * width + Math.max(0, x), row * width + Math.min(width, x + w))
    }, at / rate)
    return frame
  })
  return momentsIn({ width, height, rate, frames })
}
const between = (second: number, from: number, to: number) => Math.min(1, Math.max(0, (second - from) / (to - from)))
const holds = (outer: Box, [x, y, w, h]: readonly [number, number, number, number]) =>
  outer.x <= x && outer.y <= y && outer.x + outer.w >= x + w && outer.y + outer.h >= y + h

test("a pointer that only moves is not a new screen", () => {
  const { stills, events } = filmed(5, (paint, second) => {
    paint([20, 20, 100, 12], 60)
    paint([Math.round(30 + 200 * between(second, 1, 3)), Math.round(150 - 90 * between(second, 1, 3)), 10, 13], 0)
  })
  expect(stills).toHaveLength(1)
  expect(events).toEqual([])
})

test("a press on a button that opens a window gives two screens and says what was pressed", () => {
  const { stills, events } = filmed(6, (paint, second) => {
    paint([240, 20, 60, 20], second > 3 && second < 3.2 ? 60 : 120)
    if (second > 3.2) paint([80, 60, 140, 100], 20)
    paint([Math.round(40 + 220 * between(second, 0.5, 2)), Math.round(150 - 125 * between(second, 0.5, 2)), 10, 13], 0)
  })
  expect(stills).toHaveLength(2)
  expect(events).toMatchObject([{ did: "changed", waited: null }])
  expect(holds(events[0]!.box, [80, 60, 140, 100])).toBe(true)
  expect(events[0]!.pressed).toMatchObject({ x: 240, y: 20, w: 60, h: 20 })
})

const buttonLit = (second: number, from: number, to: number) => (second >= from && second < to ? 60 : 120)

test("a pointer that passes over a button, which lights up, is not a press", () => {
  const { events } = filmed(7, (paint, second) => {
    const x = Math.round(40 + 220 * between(second, 1, 2) - 200 * between(second, 4, 5))
    paint([240, 20, 60, 20], x >= 240 ? 60 : 120)
    paint([x, 25, 10, 13], 0)
  })
  expect(events.length).toBeGreaterThan(0)
  expect(events.map(({ pressed }) => pressed)).toEqual(events.map(() => null))
  expect(events[0]!.lit).toMatchObject({ x: 240, y: 20, w: 60, h: 20 })
})

test("a button that lights up as the pointer comes, with a hint beside it, is not a press", () => {
  const { events } = filmed(6, (paint, second) => {
    const x = Math.round(40 + 220 * between(second, 1, 2))
    paint([240, 20, 60, 20], x >= 240 ? 60 : 120)
    if (x >= 240) paint([230, 50, 80, 30], 40)
    paint([x, 25, 10, 13], 0)
  })
  expect(events).toMatchObject([{ did: "changed", pressed: null }])
})

test("figures that refresh by themselves, one of them under the pointer, are not a press", () => {
  const { events } = filmed(6, (paint, second) => {
    const grey = second < 3 ? 60 : 150
    for (const x of [30, 130, 230]) paint([x, 80, 60, 20], grey)
    paint([Math.round(40 + 110 * between(second, 0.5, 1.5)), 85, 8, 12], 0)
  })
  expect(events).toMatchObject([{ did: "changed", pressed: null }])
})

test("a bar that fills on a line is not typing", () => {
  const { events } = filmed(7, (paint, second) => {
    paint([40, 90, Math.round(10 + 150 * between(second, 2, 5)), 8], 40)
  })
  expect(events).toMatchObject([{ did: "changed" }])
})

test("a switch that turns under the resting pointer is told as a small change there", () => {
  const { stills, touches } = filmed(6, (paint, second) => {
    paint([150, 60, 24, 10], buttonLit(second, 4, 9))
    paint([Math.round(40 + 120 * between(second, 1, 2)), 64, 8, 12], 0)
  })
  expect(stills).toHaveLength(1)
  expect(touches).toHaveLength(1)
  expect(touches[0]!.at / rate).toBeCloseTo(4, 0)
})

test("a pointer that rests, and moves a little, touches nothing", () => {
  const { touches } = filmed(8, (paint, second) => {
    const x = 40 + 120 * between(second, 1, 2) + 2 * between(second, 4, 4.1)
    paint([Math.round(x), 64, 8, 12], 0)
  })
  expect(touches).toEqual([])
})

test("a window that opens with no sign of a press says none was seen", () => {
  const { events } = filmed(4, (paint, second) => {
    if (second > 2) paint([80, 60, 140, 100], 20)
  })
  expect(events).toMatchObject([{ did: "changed", pointer: null, pressed: null }])
})

test("letters that come one by one on a line are typing, also when some are taken back", () => {
  const { stills, events } = filmed(8, (paint, second) => {
    const letters =
      second < 2
        ? 0
        : second < 4
          ? Math.floor((second - 2) * 6)
          : second < 4.6
            ? 10
            : 10 + Math.floor((second - 4.6) * 6)
    for (let at = 0; at < Math.min(18, letters); at += 1) paint([40 + at * 8, 90, 5, 9], 40)
  })
  expect(stills).toHaveLength(2)
  expect(events).toMatchObject([{ did: "typed", pressed: null }])
})

test("a list that is scrolled says how far, and which way", () => {
  const greys = [20, 90, 50, 130, 30, 110, 70, 10, 100, 60, 120, 40, 80, 140, 25, 95]
  const { events } = filmed(8, (paint, second) => {
    const up = Math.round(70 * between(second, 2, 2.5) - 30 * between(second, 5, 5.4))
    greys.forEach((grey, at) => paint([60, 10 + at * 24 - up, 90 + ((at * 37) % 110), 14], grey))
  })
  expect(events).toMatchObject([
    { did: "scrolled", by: 70 },
    { did: "scrolled", by: -30 },
  ])
})

test("time spent looking at something that spins is called waiting", () => {
  const { events } = filmed(9, (paint, second) => {
    if (second > 2 && second < 6)
      for (let at = 0; at <= Math.floor(second * 6) % 4; at += 1) paint([150 + at * 9, 95, 6, 10], 60)
    if (second >= 6) paint([40, 40, 240, 120], 90)
  })
  expect(events).toHaveLength(1)
  expect(holds({ x: 145, y: 90, w: 45, h: 20 }, [150, 95, 1, 1])).toBe(true)
  expect(events[0]).toMatchObject({ did: "changed", waited: { y: 95, h: 10 } })
})

test("a screen that comes back is told as the same one", () => {
  const { stills } = filmed(8, (paint, second) => {
    paint([20, 20, 100, 12], 60)
    if (second > 2 && second < 5) paint([60, 60, 200, 100], 100)
  })
  expect(stills.map(({ like }) => like)).toEqual([null, null, 0])
})
