import { applyMatrix } from "@airdesign/doom"
import { expect, it } from "vitest"
import { layer } from "../testing/flat-film.js"
import { moverOf } from "./motion.js"
import { loosened } from "./riding.js"
import type { FlatShot, Track } from "./shot.js"
import { foundAt, pathTo } from "./stood.js"

const card = layer("card", [200, 100, 400, 300])
const page = layer("page", [300, 200, 900, 700], { children: [card] })
const pointer = layer("pointer", [1500, 900, 30, 40])
const slid: readonly Track[] = [
  {
    keys: [
      { at: 0, x: 0 },
      { at: 4, x: 400, ease: "even" },
    ],
  },
]
const reached: Track = {
  keys: [
    { at: 1, x: 0, y: 0 },
    { at: 2, on: { layer: "card", x: 0.5, y: 1, own: [0, 0] } },
  ],
}

function tipAt(motion: FlatShot["motion"], beat: number, layers = [page, pointer]) {
  const mover = moverOf({ layers, motion })
  const { x, y } = applyMatrix(foundAt(pathTo(layers, "pointer")!, mover, beat).matrix, { x: 0, y: 0 })
  return [x, y].map((each) => Math.round(each * 100) / 100)
}

it("travels to a layer that moves, and stays on it wherever it goes", () => {
  const motion = { card: slid, pointer: [reached] }
  expect(tipAt(motion, 1)).toEqual([1500, 900])
  expect([2, 3, 4, 9].map((beat) => tipAt(motion, beat))).toEqual([
    [900, 600],
    [1000, 600],
    [1100, 600],
    [1100, 600],
  ])
})

it("follows a layer that grows inside a page that moves, and one it lives beside", () => {
  const grows: Track = { keys: [{ at: 0, scale: 2 }] }
  expect(tipAt({ card: [grows], page: slid, pointer: [reached] }, 4)).toEqual([1100, 750])
  const inside = { ...page, children: [card, pointer] }
  expect(tipAt({ card: slid, page: slid, pointer: [reached] }, 4, [inside])).toEqual([1500, 600])
})

it("rests when its layer is gone, or when two layers wait for each other", () => {
  const lost: Track = { keys: [{ at: 0, on: { layer: "nobody", x: 0, y: 0 } }] }
  expect(tipAt({ pointer: [lost] }, 1)).toEqual([1500, 900])
  const back: Track = { keys: [{ at: 0, on: { layer: "pointer", x: 0, y: 0 } }] }
  const found = foundAt([card], moverOf({ layers: [card, pointer], motion: { card: [back], pointer: [reached] } }), 3)
  expect(applyMatrix(found.matrix, { x: 0, y: 0 }).x).not.toBeNaN()
})

it("keeps a pointer above the card it holds while the card is out of its page", () => {
  const under = layer("under", [0, 0, 10, 10])
  const shot = {
    id: "drag",
    beats: 4,
    size: { w: 1920, h: 1080 },
    ground: null,
    layers: [under, page, pointer],
    camera: [],
    motion: { pointer: [reached], under: [reached] },
    out: [{ layer: "card", from: 1, to: 3 }],
  } satisfies FlatShot
  expect([0.9, 1, 2.9, 3].map(loosened(shot))).toEqual([[], ["card", "pointer"], ["card", "pointer"], []])
  expect(loosened({ ...shot, out: [{ layer: "nobody", from: 0 }] })(1)).toEqual([])
})

it("keeps what rides a pointer above the card too, and paints an inner layer after its frame", () => {
  const tag = layer("tag", [0, 0, 10, 10])
  const shot = {
    id: "chain",
    beats: 4,
    size: { w: 1920, h: 1080 },
    ground: null,
    layers: [page, tag, pointer],
    camera: [],
    motion: { pointer: [reached], tag: [{ keys: [{ at: 0, on: { layer: "pointer", x: 0, y: 0 } }] }] },
    out: [
      { layer: "card", from: 1 },
      { layer: "page", from: 1 },
    ],
  } satisfies FlatShot
  expect(loosened(shot)(2)).toEqual(["page", "card", "tag", "pointer"])
})

it("meets its target on the screen when the camera moves and the two are not equally far", () => {
  const shot = {
    id: "near",
    beats: 4,
    size: { w: 1920, h: 1080 },
    ground: null,
    layers: [page, pointer],
    camera: [{ at: 0, x: 700, y: 500, w: 960 }],
    depth: { pointer: -1 },
    motion: { pointer: [reached] },
  } satisfies FlatShot
  const { x, y } = applyMatrix(foundAt([pointer], moverOf(shot), 3).matrix, { x: 0, y: 0 })
  expect([x, y]).toEqual([(700 - 700) * 2 + 960, (600 - 500) * 2 + 540])
})

it("stays somewhere real while its own frame has no size yet", () => {
  const popping = { ...page, children: [card, pointer] }
  const motion = { page: [{ keys: [{ at: 0, scale: 0 }] }], pointer: [reached] }
  expect(moverOf({ layers: [popping], motion }).now("pointer", 3)).toMatchObject({ x: 0, y: 0 })
})

it("keeps a layer out through a join when it is out from the first or until the last beat", () => {
  const shot = {
    id: "joined",
    beats: 4,
    size: { w: 1920, h: 1080 },
    ground: null,
    layers: [page],
    camera: [],
    motion: {},
  } satisfies FlatShot
  expect([-0.5, 1, 2].map(loosened({ ...shot, out: [{ layer: "card", from: 0, to: 2 }] }))).toEqual([
    ["card"],
    ["card"],
    [],
  ])
  expect(loosened({ ...shot, out: [{ layer: "card", from: 1, to: 4 }] })(4.5)).toEqual(["card"])
})
