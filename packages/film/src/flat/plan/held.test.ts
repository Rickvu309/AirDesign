import type { Hex, Motion, Move, Resolved } from "@airdesign/doom"
import { beforeAll, describe, expect, it } from "vitest"
import { geistFace, laidText } from "../../testing/laid-text.js"
import type { Typeface } from "../type-pieces.js"
import { type Directed, planOf } from "./plan.js"

let face: Typeface
beforeAll(async () => {
  face = await geistFace()
})

const layer = (id: string, x: number, y: number, w: number, h: number, children: Resolved[] = []): Resolved => ({
  id,
  type: "frame",
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
  opacity: 1,
  fills: [],
  strokes: [],
  stroke: null,
  radius: [0, 0, 0, 0],
  effects: [],
  geometry: null,
  text: null,
  clip: false,
  mask: false,
  children,
})
const card = layer("card", 600, 200, 800, 500, [layer("row", 100, 100, 200, 40)])
const pointer = layer("pointer", 1000, 900, 20, 20)
const on = (id: string) => id as never
const mark = (id: string) => ({ layer: on(id) })

type Told = Omit<Move, "id"> & { readonly depth?: number }
function planned(moves: Record<string, readonly Told[]>, more: Partial<Directed> = {}) {
  const plan = planOf({
    id: "s:1",
    size: { w: 1920, h: 1080 },
    ground: null,
    layers: [card, pointer],
    timing: { beats: 8 },
    motion: Object.fromEntries(
      Object.entries(moves).map(([id, own]): [string, Motion] => [
        id,
        {
          moves: own.map(({ depth: _, ...move }, at) => ({ id: at + 1, ...move })),
          ...(own[0]?.depth === undefined ? {} : { depth: own[0].depth }),
        },
      ]),
    ),
    names: {},
    color: (color) => color as Hex,
    ...more,
  })
  const middle = (id: string, beat: number) => {
    const { node, matrix } = plan.where(id, beat)!
    const [a, b, c, d, x, y] = matrix
    const [w, h] = [node.box.w / 2, node.box.h / 2]
    return [a * w + c * h + x, b * w + d * h + y].map((each) => Math.round(each * 10) / 10)
  }
  return { ...plan, middle }
}
const slides = { at: 3, for: 1, feel: "even", to: { x: 200 } } as const

describe("a layer that stays on another", () => {
  const reaches = { at: 1, for: 1, to: { on: on("row"), x: 10, stay: true } } as const

  it("goes with it from the moment it lands, and one that only visits does not", () => {
    const { middle } = planned({ card: [slides], pointer: [reaches] })
    expect([1, 2, 3.5, 5].map((beat) => middle("pointer", beat))).toEqual([
      [1010, 910],
      [810, 320],
      [910, 320],
      [1010, 320],
    ])
    const visit = planned({ card: [slides], pointer: [{ ...reaches, to: { on: on("row"), x: 10 } }] })
    expect(visit.middle("pointer", 5)).toEqual([810, 320])
  })

  it("lets go where it stands when it moves on", () => {
    const { middle } = planned({
      card: [slides],
      pointer: [reaches, { at: 6, for: 1, feel: "even", to: { x: 0, y: 0 } }],
    })
    expect([6, 6.5, 7].map((beat) => middle("pointer", beat))).toEqual([
      [1010, 320],
      [1010, 615],
      [1010, 910],
    ])
  })

  it("goes from one it holds to the next, and starts on one when it comes from there", () => {
    const next = { at: 4.5, for: 1, to: { on: on("card"), stay: true } } as const
    expect(planned({ card: [slides], pointer: [reaches, next] }).middle("pointer", 6)).toEqual([1200, 450])
    const starts = { at: 4, for: 1, feel: "even", from: { on: on("row"), stay: true } } as const
    const { middle } = planned({ card: [slides], pointer: [starts] })
    expect(middle("pointer", 3.5)).toEqual([900, 320])
    expect(middle("pointer", 5)).toEqual([1010, 910])
  })

  it.each([0.05, 0.3, 0.8])("goes on smoothly when the next move starts %s beats before it lands", (early) => {
    const next = { at: 2 - early, for: 1, to: { on: on("card"), stay: true } } as const
    const last = { at: 3 - 2 * early, for: 1, to: { x: 0, y: 0 } } as const
    const { middle, faults } = planned({ card: [slides], pointer: [reaches, next, last] })
    const way = Array.from({ length: 500 }, (_, at) => middle("pointer", at / 100))
    const steps = way.slice(1).map(([x, y], at) => Math.hypot(x! - way[at]![0]!, y! - way[at]![1]!))
    expect(Math.max(...steps)).toBeLessThan(40)
    expect(middle("pointer", 6)).toEqual([1010, 910])
    expect(faults.some(({ why }) => why === "clash")).toBe(early > 0.3)
  })

  it("lies on the glass above the camera and still meets what the camera shows", () => {
    const camera = [
      { at: 0, x: 960, y: 540, w: 1920 },
      { at: 0.5, for: 0.5, x: 800, y: 400, w: 960 },
    ]
    const timing = { beats: 8, camera }
    const seen = [960 + (800 - 800) * 2, 540 + (320 - 400) * 2]
    for (const stay of [true, false]) {
      const to = { on: on("row"), ...(stay ? { stay } : {}) }
      const { middle } = planned({ pointer: [{ at: 2, for: 1, to, depth: -1 }] }, { timing })
      expect(middle("pointer", 5)).toEqual(seen)
    }
  })
})

it("meets one word of a text, and says so when the text has no such word", () => {
  const laid = laidText(face, [["Ship it faster"]], { id: "title", size: 100, wide: 1500 })
  const title = { ...laid, box: { ...laid.box, x: 100, y: 100, rotation: 0, flipH: false, flipV: false } }
  const at = (words: string) =>
    planned({ pointer: [{ at: 1, for: 1, to: { on: on("title"), word: { words } } }] }, { layers: [title, pointer] })
  const [ship, faster, gone] = [at("Ship"), at("faster"), at("slower")]
  expect(ship.middle("pointer", 3)[0]).toBeLessThan(400)
  expect(faster.middle("pointer", 3)[0]).toBeGreaterThan(500)
  expect(ship.middle("pointer", 3)[1]).toBe(faster.middle("pointer", 3)[1])
  expect(gone.faults).toEqual([{ why: "gone-words", layer: "pointer", move: 1, names: "slower" }])
})

it("takes a layer out of its frame for as long as the move needs it, and to the end when it stays away", () => {
  const { shot } = planned({
    row: [{ at: 2, for: 1, to: { y: 600 }, back: true, out: true }],
    pointer: [{ at: 3, for: 1, to: { y: 60 }, out: true }],
  })
  expect(shot.out).toEqual([
    { layer: "row", from: 2, to: 4 },
    { layer: "pointer", from: 3, to: 8 },
  ])
})

it("bends a way through a curve, starts and ends where the straight one does, and comes back along it", () => {
  const goes = { at: 1, for: 2, feel: "even", to: { x: 400 }, back: true } as const
  const [straight, bent] = [planned({ pointer: [goes] }), planned({ pointer: [{ ...goes, bend: 0.5 }] })]
  for (const beat of [0, 1, 3, 5, 7]) expect(bent.middle("pointer", beat)).toEqual(straight.middle("pointer", beat))
  expect(bent.middle("pointer", 2)).toEqual([1210, 710])
  expect(bent.middle("pointer", 4)).toEqual(bent.middle("pointer", 2))
})

it("keeps its arc while something else about it changes, and leaves it smoothly when it is sent elsewhere", () => {
  const goes = { at: 1, for: 2, feel: "even", to: { x: 400 }, bend: 0.5 } as const
  const glows = { at: 1, for: 1, to: { lift: 30, scale: 1.1 } } as const
  expect(planned({ pointer: [goes, glows] }).middle("pointer", 2)).toEqual([1210, 710])
  const { middle } = planned({ pointer: [goes, { at: 2, for: 1, feel: "even", to: { x: 0 } }] })
  expect(middle("pointer", 2)).toEqual([1210, 710])
  expect(middle("pointer", 2.5)).toEqual([1110, 810])
  expect(middle("pointer", 4)).toEqual([1010, 910])
})

it("brings a layer back into its frame once it is home, and lets pointers and what opens later lie above it", () => {
  const menu = layer("menu", 0, 0, 100, 100)
  const goes = { at: 1, for: 1, to: { x: 500 }, out: true } as const
  const home = { at: 6, for: 1, to: { x: 0 } } as const
  const more = { layers: [card, menu, pointer] }
  const reaches = { at: 0, for: 1, to: { on: on("row") } } as const
  const opens = { at: 4, for: 1, from: { opacity: 0 } } as const
  const { shot } = planned({ row: [goes, home], menu: [opens], pointer: [reaches] }, more)
  expect(shot.out).toEqual([
    { layer: "row", from: 1, to: 7 },
    { layer: "menu", from: 4, to: 7 },
    { layer: "pointer", from: 1, to: 7 },
  ])
})

describe("a camera look", () => {
  const camera = (...looks: NonNullable<Directed["timing"]["camera"]>) => ({ timing: { beats: 8, camera: looks } })

  it("waits for a move, and starts as early as it is told", () => {
    const { shot } = planned(
      { card: [slides] },
      camera({ at: 0, after: mark("card"), plus: -0.5, see: on("card"), for: 1 }),
    )
    expect(shot.camera.map(({ at }) => at)).toEqual([3.5, 4.5])
    const before = planned({ card: [slides] }, camera({ at: 0, before: mark("card"), see: on("card"), for: 1 }))
    expect(before.shot.camera.map(({ at }) => at)).toEqual([2, 3])
  })

  it("still travels when it has to start at the first beat, and says when it comes after the last", () => {
    const early = planned({ card: [{ ...slides, at: 0.5 }] }, camera({ at: 0, before: mark("card"), see: on("card") }))
    expect(early.shot.camera.map(({ at }) => at)).toEqual([0, 0.5])
    expect(early.looks).toMatchObject([{ start: 0, end: 0.5 }])
    const late = planned({ card: [slides] }, camera({ at: 0, after: mark("card"), plus: 5, see: on("card") }))
    expect(late.faults).toContainEqual({ why: "late", layer: "" })
  })

  it("says so when the layer it waits for never moves", () => {
    const { faults } = planned({}, camera({ at: 2, after: mark("card"), see: on("card") }))
    expect(faults).toEqual([{ why: "still-layer", layer: "", names: "card" }])
  })

  it("holds several layers in one picture, and keeps up with one that moves", () => {
    const both = planned({}, camera({ at: 0, see: on("row"), also: [on("pointer")], fill: 1 }))
    expect(both.shot.camera).toMatchObject([{ x: 860, y: 610, w: expect.closeTo((620 * 16) / 9) }])
    const corner = { layers: [layer("corner", 0, 0, 192, 108)], ...camera({ at: 0, see: on("corner"), fill: 0.5 }) }
    const near = planned({}, corner)
    expect(near.shot.camera).toMatchObject([{ x: 192, y: 108, w: 384 }])
    const { shot } = planned({ card: [slides] }, camera({ at: 1, see: on("row"), follow: true }))
    expect(shot.camera.at(-1)).toMatchObject({ see: ["row"], follow: true, within: "s:1" })
  })
})
