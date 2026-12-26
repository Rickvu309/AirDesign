import { expect, it } from "vitest"
import { layer } from "../testing/flat-film.js"
import { feelAt } from "./feel.js"
import { moverOf, rankOf, sayingAt } from "./motion.js"
import { sighterOf } from "./sight.js"
import type { Track } from "./shot.js"
import { hexOf } from "./hex.js"

const moverFor = (tracks: readonly Track[], children = 0) =>
  moverOf({
    layers: [
      layer("card", [0, 0, 10, 10], {
        children: Array.from({ length: children }, (_, at) => layer(`row${String(at)}`, [0, 0, 1, 1])),
      }),
    ],
    motion: { card: tracks },
  })

it("starts every feel at rest and ends it in place", () => {
  for (const feel of ["soft", "snappy", "heavy", "bouncy", "whip", "even"] as const) {
    expect(feelAt(feel, 0), feel).toBeCloseTo(0, 3)
    expect(feelAt(feel, 1), feel).toBeCloseTo(1, 3)
  }
  expect(feelAt("cut", 0.99)).toBe(0)
  expect(Math.max(...Array.from({ length: 50 }, (_, at) => feelAt("bouncy", at / 50)))).toBeGreaterThan(1.02)
})

it("keeps each property on its own line, and holds it before its first and after its last key", () => {
  const mover = moverFor([
    {
      keys: [
        { at: 1, x: 100, opacity: 0 },
        { at: 2, opacity: 1, ease: "even" },
        { at: 3, x: 0, ease: "even" },
      ],
    },
  ])
  expect(mover.now("card", 0)).toMatchObject({ x: 100, opacity: 0 })
  expect(mover.now("card", 1.5)).toMatchObject({ x: 75, opacity: 0.5 })
  expect(mover.now("card", 9)).toMatchObject({ x: 0, opacity: 1 })
})

it("adds places, multiplies sizes and lets the last colour win when tracks meet", () => {
  const mover = moverFor([
    { keys: [{ at: 0, x: 10, scale: 2, fill: hexOf([255, 0, 0]) }] },
    { keys: [{ at: 0, x: 5, scale: 0.5, fill: hexOf([0, 0, 255]) }] },
  ])
  expect(mover.now("card", 0)).toMatchObject({ x: 15, scale: 1, fill: hexOf([0, 0, 255]) })
})

it("starts children one after another, in the asked order", () => {
  const keys = [
    { at: 0, y: 40 },
    { at: 1, y: 0, ease: "even" as const },
  ]
  const mover = moverFor([{ by: "child", each: 0.5, order: "last", keys }], 3)
  expect([0, 1, 2].map((at) => mover.now(`row${String(at)}`, 1).y)).toEqual([40, 20, 0])
  expect([0, 1, 2, 3, 4].map((at) => rankOf("middle", at, 5))).toEqual([2, 1, 0, 1, 2])
  expect([0, 1, 2, 3, 4].map((at) => rankOf("mixed", at, 5)).toSorted()).toEqual([0, 1, 2, 3, 4])
})

it("shows one number for the whole of a frame while the layer itself still moves", () => {
  const mover = moverFor([
    {
      keys: [
        { at: 0, count: 0, x: 0 },
        { at: 1, count: 100, x: 100, ease: "even" },
      ],
    },
  ])
  expect(sayingAt(mover, 0.5).now("card", 0.25)).toMatchObject({ count: 50, x: 25 })
})

it("keeps the point it zooms to in place, however far the camera goes in", () => {
  const camera = [
    { at: 0, x: 960, y: 540, w: 1920 },
    { at: 1, x: 300, y: 200, w: 192, ease: "even" as const },
  ]
  const still = { x: 960 + ((300 - 960) * 1920) / (1920 - 192), y: 540 + ((200 - 540) * 1920) / (1920 - 192) }
  const shot = { camera, size: { w: 1920, h: 1080 }, layers: [], ground: null, motion: {}, beats: 4 }
  const sight = sighterOf({ id: "a", ...shot }, moverOf(shot))
  const placeOf = (beat: number) => {
    const { x, w } = sight(null, beat)
    return (still.x - x) / w
  }
  expect(sight(null, 0.5).w).toBeCloseTo(Math.sqrt(1920 * 192), 3)
  for (const beat of [0.2, 0.5, 0.8, 1]) expect(placeOf(beat)).toBeCloseTo(placeOf(0), 6)
})
