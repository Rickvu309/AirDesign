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
