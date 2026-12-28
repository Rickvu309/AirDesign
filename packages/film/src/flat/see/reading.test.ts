import type { Hex, Resolved } from "@airdesign/doom"
import { beforeAll, expect, it } from "vitest"
import { emojiFace, geistFace, laidText } from "../../testing/laid-text.js"
import { hexOf } from "../hex.js"
import type { Directed } from "../plan/plan.js"
import type { Typeface } from "../type-pieces.js"
import { lostSigns } from "../wants.js"
import { stagedOf } from "./staged.js"
import { toldOf } from "./told.js"

let face: Typeface
beforeAll(async () => {
  face = await geistFace()
})

const words = (id: string, text: string): Resolved => {
  const laid = laidText(face, [[text]], { id, size: 90, color: hexOf([17, 17, 17]), wide: 1500 })
  return { ...laid, box: { ...laid.box, x: 200, y: 400, rotation: 0, flipH: false, flipV: false } }
}

const shotOf = (layer: Resolved, more: Partial<Directed> = {}): Directed => ({
  id: "s:1",
  size: { w: 1920, h: 1080 },
  ground: { kind: "solid", color: hexOf([255, 255, 255]), opacity: 1 },
  layers: [layer],
  timing: { beats: 8 },
  motion: {},
  names: {},
  color: (color) => color as Hex,
  ...more,
})

it("tells words that the camera cuts from words that go too soon", () => {
  const line = words("line", "Find the plan that fits")
  const shortIn = (shot: Directed) => toldOf(stagedOf([shot], 120), 120, [0])[0]!.short
  expect(shortIn(shotOf(line))).toEqual([])
  const close = shotOf(line, { timing: { beats: 8, camera: [{ at: 0, x: 900, y: 440, w: 800 }] } })
  expect(shortIn(close)).toMatchObject([{ layer: "line", seconds: 0, outside: 4 }])
  const [soon] = shortIn(shotOf(line, { timing: { beats: 1 } }))
  expect(soon).toMatchObject({ layer: "line", seconds: 0.5 })
  expect(soon).not.toHaveProperty("outside")
})

it("goes by the letters that stand there, not by the box of the design's words", () => {
  const high = words("line", "Find the plan that fits")
  const shortIn = (shot: Directed) => toldOf(stagedOf([shot], 120), 120, [0])[0]!.short
  expect(shortIn(shotOf({ ...high, box: { ...high.box, y: 2 - high.box.h * 0.05 } }))).toEqual([])
  const low = (text: string) => {
    const line = words("line", text)
    const { y, h, baseline } = line.text!.lines[0]!
    return shotOf({ ...line, box: { ...line.box, y: 1075 - y - (baseline ?? h) } })
  }
  expect(shortIn(low("Find the date that fits"))).toEqual([])
  expect(shortIn(low("Find a happy gypsy day"))).toMatchObject([{ outside: 4 }])
  const long = words("line", "Find the plan that fits you and all of them")
  const said = { line: { moves: [{ id: 1, at: 0, for: 0.5, to: { text: "Find a plan" } }] } }
  const right = { ...long, box: { ...long.box, x: 1300 } }
  expect(shortIn(shotOf(right))).toMatchObject([{ outside: 4 }])
  expect(shortIn(shotOf(right, { motion: said }))).toEqual([])
})

const check = "\u{2705}"
const glasses = "\u{1F453}"

it("names each sign that no typeface of the words can draw, whole and once, in the design and in later words", async () => {
  const both = await emojiFace()
  const family = "\u{1F468}\u200D\u{1F467}"
  const said = (text: string): Partial<Directed> => ({
    motion: { line: { moves: [{ id: 1, at: 2, for: 1, to: { text } }] } },
  })
  const signs = (layer: Resolved, more?: Partial<Directed>) =>
    lostSigns(stagedOf([shotOf(layer, more)], 120)[0]!.plan.shot, both)
  expect(signs(words("line", "Hi and bye"))).toEqual([])
  expect(signs(words("line", `Hi ${family} and ${check} ${check}`), said(`Bye ${glasses}`))).toEqual([
    { layer: "line", signs: [family, check] },
    { layer: "line", signs: [glasses], later: true },
  ])
  const mixed = laidText(both, [["Done ", { text: check, family: "Emoji" }]], { id: "line" })
  expect(signs(mixed, said(`Seen ${glasses}`))).toEqual([])
  expect(signs(mixed, said("Seen \u{1F34A}"))).toEqual([{ layer: "line", signs: ["\u{1F34A}"], later: true }])
})
