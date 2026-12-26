import type { Hex, Resolved, Timing } from "@airdesign/doom"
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

type At = { readonly x?: number; readonly y?: number; readonly size?: number }
const [ink, paper] = [hexOf([17, 17, 17]), hexOf([255, 255, 255])]
const words = (id: string, text: string, { x = 100, y = 800, size = 90 }: At = {}): Resolved => {
  const laid = laidText(face, [[text]], { id, size, color: ink, wide: 1500 })
  return { ...laid, box: { ...laid.box, x, y, rotation: 0, flipH: false, flipV: false } }
}
const plate = (id: string, y: number, h: number, w = 900): Resolved => ({
  ...words(id, ""),
  type: "frame",
  text: null,
  box: { x: 90, y, w, h, rotation: 0, flipH: false, flipV: false },
  fills: [{ kind: "solid", color: ink, opacity: 1 }],
})

const upright = { w: 1080, h: 1920 }
function told(layers: readonly Resolved[], camera?: Timing["camera"], size = upright) {
  const shot: Directed = {
    id: "s:1",
    size,
    ground: { kind: "solid", color: paper, opacity: 1 },
    layers,
    timing: { beats: 8, ...(camera === undefined ? {} : { camera }) },
    motion: {},
    names: {},
    color: (color) => color as Hex,
  }
  return toldOf(stagedOf([shot], 120), 120, [0])[0]!
}
const why = (layers: readonly Resolved[], camera?: Timing["camera"], size = upright) =>
  told(layers, camera, size).framed.map((found) => found.why)

it("names words that rest where phone apps draw their buttons, only in an upright film", () => {
  expect(why([words("a", "One hour", { y: 60 })])).toEqual(["top"])
  expect(why([words("a", "One hour", { y: 1600 })])).toEqual(["bottom"])
  expect(why([words("a", "One hour left", { x: 420, y: 1250 })])).toEqual(["right"])
  expect(why([words("a", "One hour left", { x: 420, y: 800 })])).toEqual([])
  expect(why([words("a", "One hour", { y: 60 })], undefined, { w: 1080, h: 1080 })).toEqual([])
})

it("is quiet when the camera shows the words clear of the buttons long enough to read them", () => {
  const low = words("a", "One hour", { y: 1600 })
  const down = [
    { at: 0, x: 540, y: 960, w: 1080 },
    { at: 2, for: 1, x: 540, y: 1700, w: 1080 },
  ]
  expect(why([low], down)).toEqual([])
  expect(told([low], [down[0]!, { ...down[1]!, at: 6.5 }]).framed).toMatchObject([{ why: "bottom", beat: 0.125 }])
})

it("names words that stay too small to read on a phone, unless the camera comes close", () => {
  const small = words("a", "Small print", { size: 18 })
  const [found] = told([small]).framed
  expect(found).toMatchObject({ why: "tiny" })
  expect(found!.high * upright.w).toBeCloseTo(18, 0)
  expect(why([small], [{ at: 0, x: 200, y: 810, w: 400 }])).toEqual([])
  expect(why([small], undefined, { w: 1920, h: 1080 })).toEqual([])
  expect(told([small, words("b", "One hour", { y: 500 })]).smallest * upright.w).toBeCloseTo(18, 0)
  expect(told([]).smallest).toBe(1)
})

it("names words that the edge cuts for as long as they stand still", () => {
  expect(why([words("a", "One hour for all of us", { x: 500, size: 120 })])).toEqual(["cut"])
})

it("measures how much of the height a shot uses, and how much closer its camera comes", () => {
  expect(told([plate("a", 700, 480)]).used).toBeCloseTo(0.25, 2)
  expect(told([plate("a", 100, 400), plate("b", 1200, 500)]).used).toBeCloseTo(0.83, 2)
  const inside = { ...plate("frame", 700, 480), clip: true, children: [{ ...plate("long", -600, 1800) }] }
  expect(told([inside]).used).toBeCloseTo(0.25, 2)
  const near = [
    { at: 0, x: 540, y: 960, w: 360 },
    { at: 4, for: 1, x: 540, y: 960, w: 1080 },
  ]
  expect(told([plate("a", 700, 480)], near).nearer).toBeCloseTo(3, 1)
  expect(told([plate("a", 700, 480)]).nearer).toBeCloseTo(1, 2)
})
