import type { Hex, Move, Resolved, Timing } from "@airdesign/doom"
import { beforeAll, expect, it } from "vitest"
import { timesIn } from "../../layers.js"
import { geistFace, laidText } from "../../testing/laid-text.js"
import { hexOf } from "../hex.js"
import { type Directed, planOf } from "../plan/plan.js"
import { stagedOf } from "../see/staged.js"
import { toldOf } from "../see/told.js"
import type { Typeface } from "../type-pieces.js"

let face: Typeface
beforeAll(async () => {
  face = await geistFace()
})

const bpm = 120
const says = (text: string, moves: readonly Move[], timing: Timing): Directed => {
  const laid = laidText(face, [[text]], { id: "n:1", size: 90, color: hexOf([17, 17, 17]), wide: 1600 })
  const line: Resolved = { ...laid, box: { ...laid.box, x: 160, y: 400, rotation: 0, flipH: false, flipV: false } }
  return {
    id: "s:1",
    size: { w: 1920, h: 1080 },
    ground: { kind: "solid", color: hexOf([255, 255, 255]), opacity: 1 },
    layers: [line],
    timing,
    motion: moves.length === 0 ? {} : { [line.id]: { moves } },
    names: {},
    color: (color) => color as Hex,
  }
}
const atItsShortest = (own: Directed) => {
  const blank = says("", [], { beats: 2 })
  const { least, paced } = timesIn([own, blank], bpm)[0]!
  return { least, directed: paced(least, undefined).directed }
}

it("gives the words a move brings their own time to be read", () => {
  const turn: Move = { id: 1, at: 4, for: 1, to: { text: "Know where the shade falls first" } }
  const { least, directed } = atItsShortest(says("Hello", [turn], { beats: 14 }))
  const spans = planOf(directed).spans.get("n:1")!
  expect(least - spans.get(1)!.end).toBeGreaterThanOrEqual(2.78)
})

it("counts the words of writing that puts no spaces between them", () => {
  const { least } = atItsShortest(says("植える前に日陰になる場所を知っておきましょう", [], { beats: 14 }))
  expect(least).toBeGreaterThanOrEqual(4)
})

it("keeps words steady enough to read under a slow camera", () => {
  const camera = [{ at: 0.01, for: 13.9, w: 1700 }]
  const { least, directed } = atItsShortest(says("Know where the shade falls first", [], { beats: 14, camera }))
  expect(least).toBeLessThan(14)
  expect(toldOf(stagedOf([directed, says("", [], { beats: 2 })], bpm), bpm, [0])[0]!.short).toEqual([])
})
