import { expect, test } from "vitest"

import { clearedAt } from "./record/clear.ts"
import { momentsIn } from "./record/moments.ts"

const [width, height, rate] = [320, 200, 12]
const pattern = (x: number, y: number) =>
  140 + (Math.abs(Math.imul(Math.floor(x / 4) + 1, 73_856_093) ^ Math.imul(Math.floor(y / 4) + 1, 19_349_663)) % 100)

function recorded(
  seconds: number,
  pointerAt: (second: number) => readonly [number, number],
  scrolledAt: (second: number) => number = () => 0,
  tickedAt = seconds,
  tick = 12,
) {
  const page = (second: number) =>
    Uint8Array.from({ length: width * height }, (_, at) =>
      pattern(at % width, Math.floor(at / width) + scrolledAt(second)),
    )
  const frames = Array.from({ length: seconds * rate }, (_, at) => {
    const frame = page(at / rate)
    const [x, y] = pointerAt(at / rate)
    if (at / rate >= tickedAt)
      for (let row = y - 6; row < y - 6 + tick; row += 1)
        frame.fill(20, row * width + x - 6, row * width + x - 6 + tick)
    for (let row = y; row < y + 13; row += 1) frame.fill(0, row * width + x, row * width + x + 10)
    return frame
  })
  const reel = { width, height, rate, frames }
  const moments = momentsIn(reel)
  const shot = async (frame: number) => ({
    rgb: Uint8Array.from({ length: width * height * 3 }, (_, at) => frames[frame]![Math.floor(at / 3)]!),
    width,
    height,
  })
  return {
    page,
    moments,
    cleared: (at: number) => clearedAt(reel, moments, at, shot),
  }
}

const greyOf = ({ rgb }: { readonly rgb: Uint8Array }) => rgb.filter((_, at) => at % 3 === 0)
const moved = (second: number, from: number, to: number) => Math.min(1, Math.max(0, (second - from) / (to - from)))

test("a pointer that rests in two places leaves the picture without it", async () => {
  const { page, cleared } = recorded(5, (second) => [Math.round(40 + 200 * moved(second, 2, 3)), 60])
  const { shot, pointer } = await cleared(0)
  expect(pointer).toBeNull()
  expect(Buffer.from(greyOf(shot)).equals(Buffer.from(page(0)))).toBe(true)
})

test("a pointer that rests on a list while it is scrolled is replaced with what the list shows", async () => {
  const { page, moments, cleared } = recorded(
    6,
    (second) => [Math.round(40 + 100 * moved(second, 0.5, 1)), 90],
    (second) => Math.round(60 * moved(second, 3, 3.5)),
  )
  expect(moments.events).toMatchObject([{ did: "scrolled", by: 60 }])
  const { shot, pointer } = await cleared(1)
  expect(pointer).toBeNull()
  expect(Buffer.from(greyOf(shot)).equals(Buffer.from(page(5)))).toBe(true)
})

test("a pointer over something that is never seen without it stays, and its place is told", async () => {
  const { cleared } = recorded(
    6,
    (second) => [Math.round(40 + 100 * moved(second, 1, 1.5)), 60],
    (second) => (second < 3 ? 0 : 1_000),
  )
  const { pointer } = await cleared(1)
  expect(pointer).not.toBeNull()
  expect(pointer!.x <= 140 && pointer!.x + pointer!.w >= 150 && pointer!.y <= 60).toBe(true)
  expect(pointer!.y + pointer!.h).toBeGreaterThanOrEqual(73)
})

test("a box that is ticked under the resting pointer is never painted over with the empty one", async () => {
  const { cleared, page } = recorded(6, (second) => [Math.round(40 + 100 * moved(second, 1, 1.5)), 60], undefined, 4)
  const { shot, pointer } = await cleared(0)
  expect(pointer).not.toBeNull()
  const corner = 55 * width + 135
  expect([greyOf(shot)[corner], page(0)[corner] === 20]).toEqual([20, false])
})

test("a small tick beside the pointer's tip keeps the older picture out too", async () => {
  const { cleared } = recorded(6, (second) => [Math.round(40 + 100 * moved(second, 1, 1.5)), 60], undefined, 4, 7)
  const { shot, pointer } = await cleared(0)
  expect(pointer).not.toBeNull()
  expect(greyOf(shot)[55 * width + 135]).toBe(20)
})
