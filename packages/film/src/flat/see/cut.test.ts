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

type At = { readonly size?: number; readonly x?: number; readonly y?: number; readonly said?: string }
const words = (id: string, { size = 200, x = 200, y = 400, said = "Thursday" }: At = {}): Resolved => {
  const laid = laidText(face, [[said]], { id, size, color: hexOf([17, 17, 17]), wide: 6000 })
  return { ...laid, box: { ...laid.box, x, y, rotation: 0, flipH: false, flipV: false } }
}

function cutIn(
  layers: readonly Resolved[],
  motion: Directed["motion"] = {},
  still: readonly [number, number] = [2, 5],
) {
  const shot: Directed = {
    id: "s:1",
    size: { w: 1920, h: 1080 },
    ground: { kind: "solid", color: hexOf([255, 255, 255]), opacity: 1 },
    layers,
    timing: { beats: 8 },
    motion,
    names: {},
    color: (color) => color as Hex,
  }
  const [start, end] = still
  return toldOf(stagedOf([shot], 120), 120, [0], new Map([["s:1", [{ start, end }]]]))[0]!.cut
}

it("names the largest words when the edge cuts them while the picture rests", () => {
  expect(cutIn([words("answer", { x: 1400 })])).toMatchObject({ layer: "answer", start: 2, end: 5 })
  expect(cutIn([words("answer", { x: -300 }), words("body", { size: 30, y: 800 })])).toMatchObject({ layer: "answer" })
  expect(cutIn([words("answer", { y: 940 })])).toMatchObject({ layer: "answer" })
})

it("is quiet for whole words, small ones, faint ones and a rest too short to see", () => {
  expect(cutIn([words("answer")])).toBeUndefined()
  expect(cutIn([words("answer"), words("body", { size: 30, x: 1850 })])).toBeUndefined()
  expect(cutIn([{ ...words("answer", { x: 1400 }), opacity: 0.2 }])).toBeUndefined()
  expect(cutIn([words("answer", { x: 1400 })], {}, [2, 2.8])).toBeUndefined()
})

it("is quiet for a list and a band of words that go on past the edge", () => {
  const list = ["Aiko", "Greta", "Yusuf", "Lina"].map((said, at) => words(said, { said, y: 100 + at * 290 }))
  expect(cutIn(list)).toBeUndefined()
  const band = [-500, 600, 1700].map((x, at) => words(`band${String(at)}`, { x }))
  expect(cutIn(band)).toBeUndefined()
})

it("measures the words that stand there now, not the longer ones of the design", () => {
  const says = (to: NonNullable<Motion["moves"][number]["to"]>): Motion => ({ moves: [{ id: 1, at: 0, for: 1, to }] })
  const number = words("number", { x: 1300, said: "18,500,000" })
  expect(cutIn([number])).toMatchObject({ layer: "number" })
  expect(cutIn([number], { number: says({ text: "0" }) })).toBeUndefined()
  expect(cutIn([number], { number: says({ count: 7 }) })).toBeUndefined()
  expect(cutIn([words("one", { x: 1500, said: "1" })], { one: says({ text: "Thursday" }) })).toMatchObject({
    layer: "one",
  })
})

it("is quiet when a frame inside the picture cuts the words, and not the edge", () => {
  const long = words("answer", { x: 900, said: "Thursday or Friday" })
  const { box } = words("frame")
  const frame = (w: number): Resolved => ({
    ...long,
    id: "frame",
    type: "frame",
    text: null,
    clip: true,
    box: { ...box, x: 300, y: 0, w, h: 1080 },
    children: [long],
  })
  expect(cutIn([frame(1200)])).toBeUndefined()
  expect(cutIn([frame(2400)])).toMatchObject({ layer: "answer" })
  const panel = {
    ...frame(1020),
    id: "panel",
    box: { ...box, x: 900, y: 0, w: 1020, h: 1080 },
    children: [],
    clip: false,
  }
  const under = words("answer", { x: 500, said: "Covered on Thursday by" })
  const solid = { ...panel, fills: [{ kind: "solid" as const, color: hexOf([20, 90, 60]), opacity: 1 }] }
  expect(cutIn([under])).toMatchObject({ layer: "answer" })
  expect(cutIn([under, solid])).toBeUndefined()
})
