import type { Hex, Motion, Resolved } from "@airdesign/doom"
import { beforeAll, expect, it } from "vitest"
import { geistFace, laidText } from "../../testing/laid-text.js"
import { hexOf } from "../hex.js"
import type { Directed } from "../plan/plan.js"
import type { Typeface } from "../type-pieces.js"
import { stagedOf } from "./staged.js"
import { toldOf } from "./told.js"

let face: Typeface
beforeAll(async () => {
  face = await geistFace()
})

type Moves = Readonly<Record<string, Motion["moves"]>>
const words = (id: string, text: string, y = 400, size = 100): Resolved => {
  const laid = laidText(face, [[text]], { id, size, color: hexOf([17, 17, 17]), wide: 1500 })
  return { ...laid, box: { ...laid.box, x: 200, y, rotation: 0, flipH: false, flipV: false } }
}
const plate = (id: string, box: Partial<Resolved["box"]> = {}, opacity = 1): Resolved => ({
  ...words(id, ""),
  type: "frame",
  text: null,
  box: { x: 100, y: 440, w: 900, h: 200, rotation: 0, flipH: false, flipV: false, ...box },
  fills: [{ kind: "solid", color: hexOf([30, 120, 70]), opacity }],
})

function covered(layers: readonly Resolved[], motion: Moves = {}) {
  const shot: Directed = {
    id: "s:1",
    size: { w: 1920, h: 1080 },
    ground: { kind: "solid", color: hexOf([255, 255, 255]), opacity: 1 },
    layers,
    timing: { beats: 8 },
    motion: Object.fromEntries(Object.entries(motion).map(([layer, moves]) => [layer, { moves }])),
    names: {},
    color: (color) => color as Hex,
  }
  return toldOf(stagedOf([shot], 120), 120, [0])[0]!.covered
}
const said = { layer: "order", said: "Three baguettes" }
const order = () => words("order", "Three baguettes")

it("names words that stand half under a button, and what lies on them", () => {
  expect(covered([order(), plate("close")])).toEqual({ words: [said], by: ["close"], start: 0, end: 8 })
  const comes = { id: 1, at: 4, for: 0.5, feel: "even", from: { opacity: 0 } } as const
  const late = covered([order(), plate("close")], { close: [comes] })!
  expect(late.start).toBeGreaterThan(4)
  expect(late.end).toBe(8)
})

it("names words that one thing after another crosses", () => {
  const bubbles = [0, 1, 2, 3, 4, 5].map((at) => plate(`bubble ${String(at)}`, { x: -900, w: 700, y: 380, h: 140 }))
  const motion = Object.fromEntries(
    bubbles.map(({ id }, at) => [id, [{ id: 1, at: 1 + at / 2, for: 2, feel: "even", to: { x: 3000 } } as const]]),
  )
  const found = covered([order(), ...bubbles], motion)!
  expect(found.words).toEqual([said])
  expect(found.by.length).toBeGreaterThan(2)
  expect(found.end - found.start).toBeLessThan(6)
})

it("is quiet when a thing passes once, lies under, covers all, is seen through or only strikes the words out", () => {
  const passes = { id: 1, at: 2, for: 1, feel: "even", to: { x: 3000 } } as const
  expect(covered([order(), plate("one", { x: -1000 })], { one: [passes] })).toBeUndefined()
  expect(covered([plate("card"), order()])).toBeUndefined()
  expect(covered([order(), plate("lid", { y: 300, h: 400 })])).toBeUndefined()
  expect(covered([order(), plate("shade", {}, 0.4)])).toBeUndefined()
  expect(covered([order(), plate("stroke", { y: 450, h: 14 })])).toBeUndefined()
})

it("is quiet on a list that scrolls under a button, on tiny words and on a name built from strips", () => {
  const scrolls = { id: 1, at: 0, for: 8, feel: "even", to: { y: -900 } } as const
  const row = words("row", "Three baguettes", 900)
  expect(covered([row, plate("close")], { row: [scrolls] })).toBeUndefined()
  expect(covered([words("tiny", "Three baguettes", 440, 30), plate("close", { y: 455 })])).toBeUndefined()
  expect(covered([order(), plate("strip"), words("again", "Three baguettes")])).toBeUndefined()
})

it("takes words that changed for what they are now, and leaves words alone that the edge cuts off", () => {
  const long = words("long", "Three baguettes and two more loaves")
  const far = plate("far", { x: 900, y: 380, w: 900, h: 200 })
  const becomes = { id: 1, at: 0, for: 0.5, to: { text: "Three" } } as const
  expect(covered([long, far])).toMatchObject({ start: 0, end: 8 })
  expect(covered([long, far], { long: [becomes] })).toBeUndefined()
  const outside = { ...order(), box: { ...order().box, x: 1750 } }
  expect(covered([outside, plate("close", { x: 1700, w: 220 })])).toBeUndefined()
})

it("is quiet under the finger that presses the words", () => {
  const button = { ...plate("button", { y: 350, h: 200 }), children: [words("label", "Close orders", 50)] }
  const finger = plate("finger", { x: 1500, y: 900, w: 400, h: 120 })
  const press = { id: 1, at: 1, for: 1, to: { on: "button" as never }, press: true } as const
  expect(covered([button, finger], { finger: [press] })).toBeUndefined()
})
