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

const dark = hexOf([17, 17, 17])
const words = (id: string, size: number, x = 200): Resolved => {
  const laid = laidText(face, [["Dear Ms Adeyemi"]], { id, size, color: dark, wide: 1500 })
  return { ...laid, box: { ...laid.box, x, y: 400, rotation: 0, flipH: false, flipV: false } }
}

function smallIn(
  layers: readonly Resolved[],
  [start, end]: readonly [number, number],
  {
    camera,
    motion = {},
  }: { readonly camera?: Directed["timing"]["camera"]; readonly motion?: Directed["motion"] } = {},
) {
  const shot: Directed = {
    id: "s:1",
    size: { w: 1920, h: 1080 },
    ground: { kind: "solid", color: hexOf([255, 255, 255]), opacity: 1 },
    layers,
    timing: { beats: 8, ...(camera === undefined ? {} : { camera }) },
    motion,
    names: {},
    color: (color) => color as Hex,
  }
  return toldOf(stagedOf([shot], 120), 120, [0], new Map([["s:1", [{ start, end }]]]))[0]!.small
}

it("names the largest words of a picture that rests when a phone can't show them", () => {
  expect(smallIn([words("body", 24), words("title", 36)], [2, 5])).toMatchObject({
    layer: "title",
    start: 2,
    end: 5,
    size: 36,
  })
})

it("is quiet when large words stand there, the camera is close, or the rest is short", () => {
  expect(smallIn([words("body", 24), words("title", 60)], [2, 5])).toBeUndefined()
  expect(smallIn([words("title", 36)], [2, 3.5])).toBeUndefined()
  expect(smallIn([words("title", 36)], [2, 5], { camera: [{ at: 0, x: 500, y: 420, w: 900 }] })).toBeUndefined()
  expect(smallIn([], [2, 5])).toBeUndefined()
})

it("does not count large words that are out of the picture or not there yet", () => {
  const later: Motion["moves"] = [{ id: 1, at: 6, for: 1, from: { typed: 0 } }]
  const layers = [words("body", 24), words("big", 90), words("outside", 90, 2400)]
  expect(smallIn(layers, [2, 5], { motion: { big: { moves: later } } })).toMatchObject({ layer: "body" })
})

const card = (id: string, x: number, wide: number, opacity = 1): Resolved => ({
  ...words(id, 24),
  text: null,
  fills: [{ kind: "solid", color: hexOf([255, 240, 220]), opacity }],
  box: { x, y: 300, w: wide, h: 300, rotation: 0, flipH: false, flipV: false },
})

it("judges each picture between two cuts alone", () => {
  const shows = (at: number): Motion => ({ moves: [{ id: 1, at, for: 0, feel: "cut", from: { opacity: 0 } }] })
  const hides = (at: number): Motion => ({ moves: [{ id: 1, at, for: 0, feel: "cut", to: { opacity: 0 } }] })
  const layers = [words("body", 24), words("big", 90)]
  expect(smallIn(layers, [0, 8], { motion: { big: shows(3) } })).toMatchObject({ layer: "body", start: 0, end: 3 })
  expect(smallIn(layers, [0, 8], { motion: { big: hides(3) } })).toMatchObject({ layer: "body", start: 3, end: 8 })
  expect(smallIn(layers, [0, 8], { motion: { big: hides(7) } })).toBeUndefined()
  const blinks = { start: 2, end: 5, layer: "body" }
  expect(smallIn([words("body", 24), card("dot", 1700, 40)], [2, 5], { motion: { dot: shows(3.5) } })).toMatchObject(
    blinks,
  )
})

it("does not count words that lie under a card or have the colour of the ground", () => {
  expect(smallIn([words("body", 24), card("card", 100, 1700)], [2, 5])).toBeUndefined()
  expect(smallIn([words("body", 24), card("card", 100, 1700, 0.2)], [2, 5])).toMatchObject({ layer: "body" })
  expect(smallIn([words("big", 90), card("card", 100, 1700), words("body", 24)], [2, 5])).toMatchObject({
    layer: "body",
  })
})

it("counts large words that are cut by the edge, half faint or on a colour of their own", () => {
  const body = words("body", 24)
  const white = hexOf([255, 255, 255])
  const title = laidText(face, [["Big title"]], { id: "big", size: 140, color: white, wide: 1500 })
  const big: Resolved = { ...title, box: { ...title.box, x: 200, y: 100, rotation: 0, flipH: false, flipV: false } }
  const still = [2, 5] as const
  const marks: Motion = { moves: [{ id: 1, at: 0, for: 0, to: { mark: 1, markFill: hexOf([0, 0, 0]) } }] }
  expect(smallIn([body, big], still)).toMatchObject({ layer: "body" })
  expect(
    smallIn([body, { ...big, fills: [{ kind: "solid", color: hexOf([200, 0, 0]), opacity: 1 }] }], still),
  ).toBeUndefined()
  expect(smallIn([body, big], still, { motion: { big: marks } })).toBeUndefined()
  expect(smallIn([body, { ...words("faint", 140), opacity: 0.6 }], still)).toBeUndefined()
  expect(smallIn([body, words("huge", 700)], still)).toBeUndefined()
})

it("does not count words that their window hides", () => {
  const below = { ...words("body", 24), box: { ...words("body", 24).box, y: 700 } }
  const window = { ...card("card", 100, 1700), clip: true, children: [below] }
  expect(smallIn([window], [2, 5])).toBeUndefined()
})
