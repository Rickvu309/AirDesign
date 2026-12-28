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
type At = {
  readonly x?: number
  readonly y?: number
  readonly size?: number
  readonly rotation?: number
  readonly color?: Hex
}
const words = (
  id: string,
  text: string,
  { x = 200, y = 400, size = 100, rotation = 0, color = hexOf([17, 17, 17]) }: At = {},
): Resolved => {
  const laid = laidText(face, [[text]], { id, size, color, wide: 1500 })
  return { ...laid, box: { ...laid.box, x, y, rotation, flipH: false, flipV: false } }
}
const plate = (id: string, opacity = 1): Resolved => ({
  ...words(id, ""),
  type: "frame",
  text: null,
  box: { x: 100, y: 300, w: 1700, h: 400, rotation: 0, flipH: false, flipV: false },
  fills: [{ kind: "solid", color: hexOf([255, 255, 255]), opacity }],
})

function told(layers: readonly Resolved[], motion: Moves) {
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
  return toldOf(stagedOf([shot], 120), 120, [0])[0]!
}
const goes = { id: 1, at: 4, for: 2, feel: "even", to: { opacity: 0 } } as const
const comes = { id: 1, at: 4, for: 2, feel: "even", from: { opacity: 0 } } as const

it("names words that lie on other words while one fades into the other", () => {
  const layers = [words("ask", "Any time works"), words("answer", "One hour left")]
  const [found, ...more] = told(layers, { ask: [goes], answer: [comes] }).overs
  expect(more).toEqual([])
  expect(found).toMatchObject({ over: "answer", under: "ask" })
  expect(found!.start).toBeGreaterThan(4)
  expect(found!.end).toBeLessThan(6)
  expect(told(layers, {}).overs).toMatchObject([{ start: 0, end: 8 }])
})

it("is quiet when words take turns, lie apart, are covered or are the same", () => {
  const [ask, answer] = [words("ask", "Any time works"), words("answer", "One hour left")]
  expect(told([ask, answer], { ask: [{ ...goes, for: 0.5 }], answer: [{ ...comes, at: 4.5 }] }).overs).toEqual([])
  expect(told([ask, words("answer", "One hour left", { y: 700 })], { ask: [goes], answer: [comes] }).overs).toEqual([])
  expect(told([ask, plate("card"), answer], { answer: [comes] }).overs).toEqual([])
  expect(told([ask, words("again", "Any time works")], { ask: [goes], again: [comes] }).overs).toEqual([])
})

it("takes a faint gradient for what it is, not for a card that covers", () => {
  const even = [0, 1].map((at) => ({ at, opacity: 1 }))
  const veil = (
    share: number,
    stops: readonly { readonly at: number; readonly opacity: number }[] = even,
  ): Resolved => ({
    ...plate("veil"),
    fills: [
      {
        kind: "gradient",
        shape: "linear",
        angle: 0,
        opacity: 1,
        stops: stops.map(({ at, opacity }) => ({ at, color: hexOf([255, 255, 255]), opacity: opacity * share })),
      },
    ],
  })
  const [ask, answer] = [words("ask", "Any time works"), words("answer", "One hour left")]
  expect(told([ask, veil(0.1), answer], {}).overs).toHaveLength(1)
  expect(told([ask, veil(1), answer], {}).overs).toEqual([])
  const late = [0, 0.02, 1].map((at) => ({ at, opacity: at === 0 ? 0 : 1 }))
  const early = [0, 0.96, 0.98, 1].map((at) => ({ at, opacity: at === 0 || at === 0.96 ? 0 : 1 }))
  expect(told([ask, veil(1, late), answer], {}).overs).toEqual([])
  expect(told([ask, veil(1, early), answer], {}).overs).toHaveLength(1)
})

it("sees a layer that left its frame above everything, at the place where it stands", () => {
  const note = words("note", "One hour left", { x: 0, y: 100 })
  const frame = { ...plate("frame"), clip: true, children: [note] }
  const ask = words("ask", "Any time works", { x: 100, y: 800 })
  const leaves = { id: 1, at: 1, for: 1, to: { y: 400 } } as const
  expect(told([frame, ask], { note: [leaves] }).overs).toEqual([])
  expect(told([frame, ask], { note: [{ ...leaves, out: true }] }).overs).toMatchObject([{ over: "note", under: "ask" }])
})

it("is quiet on slanted and tight titles, a list that scrolls in a frame, a ghost word and a veil", () => {
  const over = (layers: readonly Resolved[], motion: Moves = {}) => told(layers, motion).overs
  const line = (id: string, text: string, y: number, more: At = {}) => words(id, text, { y, size: 180, ...more })
  const title = [line("one", "Plan", 200), line("two", "your week", 360), line("three", "today", 520)]
  expect(over(title)).toEqual([])
  expect(over(title.map((each) => ({ ...each, box: { ...each.box, rotation: -8 } })))).toEqual([])
  const list = {
    ...plate("list"),
    clip: true,
    children: [{ ...plate("reel"), fills: [], children: [line("mon", "Monday", 0), line("tue", "Tuesday", 400)] }],
  }
  expect(over([line("under", "Your plan", 700), list], { reel: [{ id: 1, at: 1, for: 4, to: { y: -400 } }] })).toEqual(
    [],
  )
  const pale = line("ghost", "FOCUS", 380, { color: hexOf([240, 240, 240]) })
  expect(over([pale, words("front", "Find your focus")])).toEqual([])
  expect(over([words("text", "Any time works"), plate("glass", 0.9), words("menu", "One hour left")])).toEqual([])
})

it("names small words across a title, lines that run into each other, and words a plate does not cover yet", () => {
  const over = (layers: readonly Resolved[], motion: Moves = {}) => told(layers, motion).overs
  expect(
    over([words("big", "Plan your week", { size: 200 }), words("small", "in five minutes", { y: 480, size: 60 })]),
  ).toHaveLength(1)
  expect(over([words("left", "Plan your week"), words("right", "in five minutes", { x: 700 })])).toHaveLength(1)
  const covered = [words("ask", "Any time works"), plate("card"), words("answer", "One hour left")]
  expect(over(covered, { card: [{ id: 1, at: 5, for: 1, from: { reveal: 0 } }] })).toMatchObject([{ start: 0, end: 6 }])
})

it("names large words that touch both sides, not words with room or words that are clearly cut", () => {
  const { ink } = words("sum", "18.500.000").text!.lines[0]!
  const across = (wide: number) => {
    const size = (100 * wide) / ink
    return told([words("sum", "18.500.000", { x: (1920 - wide) / 2, size })], {}).edges
  }
  expect(across(1910)).toEqual(["sum"])
  expect(across(1760)).toEqual([])
  expect(across(2400)).toEqual([])
})
