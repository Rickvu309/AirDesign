import { expect, it } from "vitest"
import type { ResolvedPaint } from "@airdesign/doom"
import { layer } from "../testing/flat-film.js"
import { geistFace, laidText } from "../testing/laid-text.js"
import { hexOf } from "./hex.js"
import { momentIn } from "./moment.js"
import type { FlatShot, Track } from "./shot.js"

const typeface = await geistFace()
const size = { w: 1000, h: 500 }
const paint: ResolvedPaint = { kind: "solid", color: hexOf([20, 20, 20]), opacity: 1 }
const shot = (more: Partial<FlatShot>): FlatShot => ({
  id: "one",
  beats: 8,
  size,
  ground: null,
  layers: [],
  motion: {},
  camera: [{ at: 0, x: 500, y: 250, w: 1000 }],
  ...more,
})
const words = (id: string, x: number, y: number) => {
  const text = laidText(typeface, [["Hello there"]], { id, size: 80, wide: 500 })
  return { ...text, box: layer(id, [x, y, text.box.w, text.box.h]).box }
}
const over = (from: number, to: number, was: object, is: object): readonly Track[] => [
  {
    keys: [
      { at: 0, ...was },
      { at: from, ...was },
      { at: to, ...is },
    ],
  },
]
const picked = (...shots: readonly FlatShot[]) => momentIn(shots)!

it("waits until the last words have arrived and stand still", () => {
  const motion = { late: over(3, 4, { x: 900 }, { x: 0 }) }
  const { beat } = picked(shot({ layers: [words("first", 50, 50), words("late", 50, 250)], motion }))
  expect(beat).toBeGreaterThan(4)
})

it("takes the shot that shows the most, and leaves before its words go", () => {
  const full = shot({
    id: "full",
    layers: [words("one", 50, 20), words("two", 50, 180), words("three", 50, 340)],
    motion: { one: over(5, 6, { opacity: 1 }, { opacity: 0 }) },
  })
  const { shot: name, beat } = picked(shot({ layers: [words("alone", 50, 50)] }), full)
  expect(name).toBe("full")
  expect(beat).toBeLessThan(5)
})

it("passes over words that the edge cuts or a card covers", () => {
  const cut = shot({ id: "cut", layers: [words("wide", 700, 50), words("wider", 750, 250)] })
  const card = layer("card", [0, 0, 1000, 500], { fills: [paint] })
  const covered = shot({ id: "covered", layers: [words("one", 50, 50), words("two", 50, 250), card] })
  expect(picked(cut, covered, shot({ id: "clear", layers: [words("one", 50, 50)] })).shot).toBe("clear")
})

it("sees what a growing frame shows, and what a clear film on top does not hide", () => {
  const frame = (w: number) => layer("frame", [0, 0, w, 500], { clip: true, children: [words("in", 50, 50)] })
  const opens = shot({ layers: [frame(1000)], motion: { frame: over(3, 4, { w: 1 }, { w: 1000 }) } })
  expect(picked(opens).beat).toBeGreaterThan(4)
  const veil = layer("veil", [0, 0, 1000, 500], { fills: [{ ...paint, opacity: 0.04 }] })
  const veiled = shot({ id: "veiled", layers: [words("one", 50, 50), words("two", 50, 250), veil] })
  expect(picked(shot({ layers: [words("one", 50, 50)] }), veiled).shot).toBe("veiled")
})

it("waits for the last word under a camera that never stops, and stays out of a join", () => {
  const camera = [
    { at: 0, x: 500, y: 250, w: 1000 },
    { at: 8, x: 520, y: 250, w: 1000, ease: "even" as const },
  ]
  const late = over(1, 1.3, { opacity: 0 }, { opacity: 1 }).map((track) => ({ ...track, by: "word" as const, each: 3 }))
  expect(picked(shot({ camera, layers: [words("one", 50, 50)], motion: { one: late } })).beat).toBeGreaterThan(4.2)
  const before = shot({ id: "before", camera, layers: [] })
  const join = { how: "push" as const, beats: 2, ease: "soft" as const }
  expect(picked(shot({ camera, layers: [words("one", 50, 50)], join, before })).beat).toBeGreaterThan(1)
})

it("sees that masked, popping and flying words have not come yet", () => {
  const comes = [
    over(2, 3, { y: 90, mask: 1 }, { y: 0, mask: 1 }).map((track) => ({ ...track, by: "line" as const })),
    over(2, 2.5, { scale: 0 }, { scale: 1 }).map((track) => ({ ...track, by: "word" as const, each: 0.5 })),
    over(2, 2.2, { y: 600 }, { y: 0 }).map((track) => ({ ...track, by: "letter" as const, each: 0.05 })),
  ]
  for (const one of comes)
    expect(picked(shot({ layers: [words("one", 50, 50)], motion: { one } })).beat).toBeGreaterThan(3)
})

it("shows type that runs off the edge before it shows nothing", () => {
  const motion = { wide: over(3, 4, { opacity: 0 }, { opacity: 1 }) }
  expect(picked(shot({ layers: [words("wide", 700, 50)], motion })).beat).toBeGreaterThan(4)
})

it("finds quiet words too", () => {
  const small = laidText(typeface, [["Said very quietly"]], { id: "small", size: 15, wide: 500 })
  const quiet = { ...small, box: layer("small", [50, 50, 500, 20]).box }
  const comes = shot({ layers: [quiet], motion: { small: over(3, 4, { opacity: 0 }, { opacity: 1 }) } })
  expect(picked(comes).beat).toBeGreaterThan(4)
})

it("finds the fullest moment of a film without words, and of one that never rests", () => {
  const card = layer("card", [200, 100, 600, 300], { fills: [paint] })
  const comes = shot({ layers: [card], motion: { card: over(3, 4, { opacity: 0 }, { opacity: 1 }) } })
  expect(picked(comes).beat).toBeGreaterThan(4)
  const drifts = shot({
    layers: [words("one", 50, 50)],
    motion: {
      one: [
        {
          keys: [
            { at: 0, x: 0 },
            { at: 8, x: 300 },
          ],
        },
      ],
    },
  })
  expect(picked(drifts).shot).toBe("one")
  expect(momentIn([])).toBeNull()
})
