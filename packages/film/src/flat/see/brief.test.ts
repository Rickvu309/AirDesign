import type { Hex, Motion, Resolved, Timing } from "@airdesign/doom"
import { expect, it } from "vitest"
import { hexOf } from "../hex.js"
import type { Directed } from "../plan/plan.js"
import { stagedOf } from "./staged.js"
import { toldOf } from "./told.js"

const blue = hexOf([0, 153, 255])
const plate = (id: string, [x, y, w, h]: readonly [number, number, number, number], more = {}): Resolved => ({
  id,
  type: "frame",
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
  opacity: 1,
  fills: [{ kind: "solid", color: blue, opacity: 1 }],
  strokes: [],
  stroke: null,
  radius: [0, 0, 0, 0],
  effects: [],
  geometry: null,
  text: null,
  clip: false,
  mask: false,
  children: [],
  ...more,
})
type Moves = Readonly<Record<string, Motion["moves"]>>
const on = "button" as never
const button = plate("button", [800, 500, 300, 100])
const hand = plate("hand", [1600, 900, 40, 40])
const page = plate("page", [0, 0, 1920, 1080])
const press: Moves = {
  hand: [
    { id: 1, at: 1, for: 1, to: { on } },
    { id: 2, at: 2.12, for: 0.1, press: true, back: true, to: { scale: 0.84 } },
  ],
  button: [{ id: 1, at: 2.12, for: 0.1, back: true, to: { scale: 0.95 } }],
}

const shotOf = (motion: Moves, layers: readonly Resolved[], timing: Partial<Timing> = {}, id = "one"): Directed => ({
  id,
  size: { w: 1920, h: 1080 },
  ground: { kind: "solid", color: hexOf([255, 255, 255]), opacity: 1 },
  layers,
  timing: { beats: 8, ...timing },
  motion: Object.fromEntries(Object.entries(motion).map(([layer, moves]) => [layer, { moves }])),
  names: {},
  color: (color) => color as Hex,
})
const briefs = (...film: readonly Directed[]) => toldOf(stagedOf(film, 120), 120, [0])[0]!.briefs
const leaves = (at: number, to: object): Moves => ({
  ...press,
  button: [...press.button!, { id: 2, at, for: 0.5, to }],
})

it("names a button that fades, slides away or is covered before its press can be seen", () => {
  const gone = [{ layer: "button", why: "leaves" }]
  const layers = [button, hand]
  expect(briefs(shotOf(press, layers))).toEqual([])
  expect(briefs(shotOf(leaves(2.1, { opacity: 0 }), layers))).toMatchObject(gone)
  expect(briefs(shotOf(leaves(2, { x: 1500 }), layers))).toMatchObject(gone)
  expect(briefs(shotOf(leaves(2.1, { opacity: 0.5 }), layers))).toEqual([])
  expect(briefs(shotOf(leaves(2.7, { opacity: 0 }), layers))).toEqual([])
  expect(briefs(shotOf(leaves(2.1, { scale: 1.6, fill: blue }), layers))).toEqual([])
  const covers = (at: number) => ({ ...press, page: [{ id: 1, at, for: 0, from: { opacity: 0 } }] })
  expect(briefs(shotOf(covers(2.3), [button, page, hand]))).toMatchObject(gone)
  expect(briefs(shotOf(covers(2.8), [button, page, hand]))).toEqual([])
})

it("names a press without a pointer layer, and a camera that cuts away from it", () => {
  const alone: Moves = {
    button: [{ id: 1, at: 2, for: 0.1, press: "own", back: true, to: { scale: 0.96 } }],
  }
  const camera = [
    { at: 0, x: 960, y: 540, w: 1920 },
    { at: 2.2, feel: "cut" as const, x: 300, y: 200, w: 400 },
  ]
  expect(briefs(shotOf(alone, [button]))).toEqual([])
  expect(briefs(shotOf(alone, [button], { camera }))).toMatchObject([{ layer: "button", why: "leaves" }])
})

it("stays quiet while the button grows, is lifted, lies half under a menu or is seen by a closer camera", () => {
  const menu = plate("menu", [700, 550, 500, 400])
  const near = [
    { at: 0, x: 960, y: 540, w: 1920 },
    { at: 2.2, for: 0.5, x: 950, y: 550, w: 100 },
  ]
  const still = { ...press, menu: [{ id: 1, at: 2.2, for: 0, from: { opacity: 0 } }] }
  expect(briefs(shotOf(still, [button, menu, hand]))).toEqual([])
  expect(briefs(shotOf(leaves(2.2, { scale: 20 }), [button, hand]))).toEqual([])
  expect(briefs(shotOf(press, [button, hand], { camera: near }))).toEqual([])
  const raised = { ...leaves(2.1, { x: -600, lift: 30 }), page: [{ id: 1, at: 2.2, for: 0, from: { opacity: 0 } }] }
  const covers = plate("page", [0, 0, 1920, 1080])
  const over = {
    ...leaves(1, { lift: 0.01 }),
    page: [{ id: 1, at: 2.2, for: 0, from: { opacity: 0 }, to: { lift: 0.02 } }],
  }
  expect(briefs(shotOf(over, [button, covers, hand]))).toMatchObject([{ why: "leaves" }])
  expect(briefs(shotOf(raised, [button, plate("page", [100, 400, 900, 300]), hand]))).toEqual([])
})

it("asks what lies on top where two layers part, not how high they are lifted inside", () => {
  const row = plate("row", [100, 100, 300, 100])
  const list = plate("list", [700, 400, 500, 300], { children: [row] })
  const drags = { ...press, row: [{ id: 1, at: 2.2, for: 0, to: { lift: 30 } }] }
  expect(briefs(shotOf(drags, [list, button, hand]))).toEqual([])
  const holder = plate("holder", [700, 400, 500, 300], { children: [plate("button", [100, 100, 300, 100])] })
  const covers = { ...leaves(1, { lift: 9 }), page: [{ id: 1, at: 2.2, for: 0, from: { opacity: 0 } }] }
  expect(briefs(shotOf(covers, [holder, page, hand]))).toMatchObject([{ why: "leaves" }])
})

it("sees a button slide out of its frame, and asks nothing when a pointer went to no layer", () => {
  const frame = plate("frame", [700, 400, 500, 300], { clip: true, children: [plate("button", [100, 100, 300, 100])] })
  expect(briefs(shotOf(leaves(2.05, { x: 1100 }), [frame, hand]))).toMatchObject([{ why: "leaves" }])
  const [, dips] = press.hand!
  const aside: Moves = {
    hand: [
      { id: 1, at: 0, for: 0.5, to: { on } },
      { id: 3, at: 1, for: 1, to: { x: -900, y: -500 } },
      dips!,
      { id: 4, at: 2.2, for: 0, to: { opacity: 0 } },
    ],
    button: [{ id: 1, at: 2.2, for: 0, to: { opacity: 0 } }],
  }
  expect(briefs(shotOf(aside, [button, hand]))).toEqual([])
})

it("names a shot that cuts on the press, unless something is in the button's place or the film ends", () => {
  const next = (layer: Resolved, motion: Moves = {}) => shotOf(motion, [layer], {}, "two")
  const card = plate("card", [100, 100, 900, 700])
  const ends = [{ layer: "button", why: "ends" }]
  const [short, long] = [shotOf(press, [button, hand], { beats: 2.3 }), shotOf(press, [button, hand], { beats: 2.8 })]
  expect(briefs(short, next(card))).toMatchObject(ends)
  expect(briefs(shotOf(press, [button, hand], { beats: 2.15 }), next(card))).toMatchObject(ends)
  expect(briefs(long, next(card))).toEqual([])
  expect(briefs(short, next(card, { card: [{ id: 1, at: 0, for: 1, from: { as: on } }] }))).toEqual([])
  expect(briefs(short, next(plate("again", [800, 500, 300, 100])))).toEqual([])
  expect(briefs(short)).toEqual([])
})
