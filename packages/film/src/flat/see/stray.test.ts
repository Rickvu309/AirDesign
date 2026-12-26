import type { Hex, Motion, Resolved, Timing } from "@airdesign/doom"
import { expect, it } from "vitest"
import { hexOf } from "../hex.js"
import type { Directed } from "../plan/plan.js"
import { stagedOf } from "./staged.js"
import { toldOf } from "./told.js"

const [white, blue] = [hexOf([255, 255, 255]), hexOf([0, 153, 255])]
const plate = (id: string, [x, y, w, h]: readonly [number, number, number, number], color: Hex = blue): Resolved => ({
  id,
  type: "frame",
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
  opacity: 1,
  fills: [{ kind: "solid", color, opacity: 1 }],
  strokes: [],
  stroke: null,
  radius: [0, 0, 0, 0],
  effects: [],
  geometry: null,
  text: null,
  clip: false,
  mask: false,
  children: [],
})
type Moves = Readonly<Record<string, Motion["moves"]>>
const parks = { id: 1, at: 2, for: 1, feel: "even" } as const

function strays(layers: readonly Resolved[], motion: Moves, camera?: Timing["camera"]) {
  const shot: Directed = {
    id: "s:1",
    size: { w: 1920, h: 1080 },
    ground: { kind: "solid", color: white, opacity: 1 },
    layers,
    timing: { beats: 8, ...(camera === undefined ? {} : { camera }) },
    motion: Object.fromEntries(Object.entries(motion).map(([layer, moves]) => [layer, { moves }])),
    names: {},
    color: (color) => color as Hex,
  }
  return toldOf(stagedOf([shot], 120), 120, [0])[0]!.strays
}
const wall = plate("wall", [1000, 0, 900, 1080])
const leaves = (x: number) => ({ wall: [{ ...parks, to: { x } }] })

it("names a layer that has left, but for a thin strip at the edge", () => {
  const [found, ...more] = strays([wall], leaves(910))
  expect(more).toEqual([])
  expect(found).toMatchObject({ layer: "wall", side: "right", end: 8 })
  expect(found!.start).toBeCloseTo(3, 0)
  expect(strays([plate("wall", [0, 100, 1920, 900])], { wall: [{ ...parks, to: { y: -990 } }] })).toMatchObject([
    { side: "top" },
  ])
})

it("sees the strip that a camera close to the edge brings into the picture", () => {
  const camera = [{ at: 4, for: 1, x: 1458, y: 540, w: 940 }]
  expect(strays([wall], leaves(920), camera)).toMatchObject([{ layer: "wall", side: "right" }])
  expect(strays([wall], leaves(920))).toEqual([])
})

it("stays quiet on what is gone, peeks in on purpose, lies under something or never moves", () => {
  expect(strays([wall], leaves(1000))).toEqual([])
  expect(strays([wall], leaves(840))).toEqual([])
  expect(strays([wall, plate("top", [1700, 0, 220, 1080], white)], leaves(910))).toEqual([])
  expect(strays([plate("wall", [1910, 0, 900, 1080])], {})).toEqual([])
  expect(strays([plate("wall", [1000, 0, 900, 1080], white)], leaves(910))).toEqual([])
  const fades = { wall: [{ ...parks, to: { x: 910, opacity: 0 } }] }
  expect(strays([wall], fades)).toEqual([])
  expect(strays([wall], { wall: [{ id: 1, at: 0, for: 8, feel: "even", to: { x: 960 } }] })).toEqual([])
})

it("stays quiet on a row of cards that rests with its neighbours showing at both sides", () => {
  const cards = Array.from({ length: 7 }, (_, at) => plate(`card${String(at)}`, [100 + at * 600, 200, 540, 600]))
  const row = { ...plate("row", [0, 0, 4300, 1080]), fills: [], children: cards }
  expect(strays([row], { row: [{ ...parks, to: { x: -1200 } }] })).toEqual([])
})

it("names the group that was moved, once, and not every row in it", () => {
  const rows = [0, 1, 2, 3].map((at) => plate(`row${String(at)}`, [0, at * 200, 800, 150]))
  const list = { ...plate("list", [1000, 100, 800, 800]), fills: [], children: rows }
  expect(strays([list], { list: [{ ...parks, to: { x: 908 } }] })).toMatchObject([{ layer: "list", side: "right" }])
})

it("stays quiet on cards that move one by one while others of the row are in the picture, and on a designed edge", () => {
  const cards = Array.from({ length: 6 }, (_, at) => plate(`card${String(at)}`, [100 + at * 600, 200, 540, 600]))
  const moves = Object.fromEntries(cards.map(({ id }) => [id, [{ ...parks, to: { x: -1200 } }]]))
  expect(strays(cards, moves)).toEqual([])
  expect(strays([plate("bar", [-300, 0, 330, 1080])], { bar: [{ ...parks, from: { x: -330 } }] })).toEqual([])
})

it("names the group that left, also when its rows came in one by one", () => {
  const rows = [0, 1, 2].map((at) => plate(`row${String(at)}`, [0, at * 200, 800, 150]))
  const list = { ...plate("list", [1000, 100, 800, 800]), fills: [], children: rows }
  const comes = Object.fromEntries(rows.map(({ id }) => [id, [{ id: 1, at: 0, for: 1, from: { y: 140 } }]]))
  expect(strays([list], { ...comes, list: [{ ...parks, to: { x: 895 } }] })).toMatchObject([{ layer: "list" }])
})
