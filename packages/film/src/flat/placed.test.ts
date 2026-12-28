import { applyMatrix, identityMatrix, invertMatrix } from "@airdesign/doom"
import { expect, it } from "vitest"
import { layer } from "../testing/flat-film.js"
import { type Matrix, sightMatrix } from "./geometry.js"
import { moverOf } from "./motion.js"
import { placedIn } from "./placed.js"
import type { FlatShot, Track } from "./shot.js"
import { layersIn } from "./under.js"

const size = { w: 1000, h: 500 }
const shares: Matrix = [1 / size.w, 0, 0, 1 / size.w, 0, 0]
const shot = (more: Partial<FlatShot>): FlatShot => ({
  id: "one",
  beats: 4,
  size,
  ground: null,
  layers: [],
  motion: {},
  camera: [],
  ...more,
})
const placed = (own: FlatShot, beat = 1, out: readonly string[] = [], view = shares) =>
  placedIn({ shot: own, before: "before", mover: moverOf(own), out, viewOf: () => view }, beat)
const names = (own: FlatShot, x: number, y: number, out?: readonly string[]) =>
  layersIn(placed(own, 1, out))
    .under(x / size.w, y / size.h)
    .map(({ id }) => id)
const still = (pose: Omit<Track["keys"][number], "at">): readonly Track[] => [{ keys: [{ at: 0, ...pose }] }]

const word = layer("word", [20, 30, 100, 40])
const page = layer("page", [100, 100, 400, 200], { children: [word] })

it("names the layers under a point, the topmost and deepest first", () => {
  const own = shot({ layers: [page, layer("note", [110, 110, 50, 200])] })
  expect(names(own, 130, 140)).toEqual(["note", "word", "page"])
  expect(names(own, 200, 140)).toEqual(["word", "page"])
  expect(names(own, 90, 140)).toEqual([])
})

it("finds nothing outside the band that a shot of another format is cut to", () => {
  const own = shot({ layers: [page, layer("waits", [100, 400, 100, 80])] })
  expect(names(own, 150, 420)).toEqual(["waits"])
  const cut = { ...own, band: { x: 0, y: 0.25, w: 1, h: 0.5 } }
  expect(names(cut, 150, 420)).toEqual([])
  expect(names(cut, 150, 360)).toEqual([])
  expect(names(cut, 300, 240)).toEqual(["page"])
  expect(names(cut, 300, 110)).toEqual([])
})

it("follows moves, turns and the camera, and leads a drag back to where the layer is stored", () => {
  const motion = { page: still({ x: 200, scale: 2 }), word: still({ rotate: 90 }) }
  const view = sightMatrix({ x: 500, y: 250, w: 500, rotate: 0 }, 1, 0.5)
  const own = shot({ layers: [page], motion })
  const [frame, inner] = placed(own, 1, [], view)
  expect([frame!.id, inner!.id, inner!.parent]).toEqual(["page", "word", "page"])
  const middle = applyMatrix(inner!.matrix, { x: 50, y: 20 })
  const across = applyMatrix(inner!.matrix, { x: 100, y: 20 })
  expect([across.x - middle.x, across.y - middle.y].map((each) => Math.round(each * 1000))).toEqual([0, 400])
  const back = invertMatrix(inner!.within)
  const [from, to] = [applyMatrix(back, middle), applyMatrix(back, { x: middle.x + 0.4, y: middle.y })]
  expect([to.x - from.x, to.y - from.y].map(Math.round)).toEqual([100, 0])
})

it("leaves out what a frame cuts off, unless the layer has left its frame", () => {
  const far = layer("far", [380, 20, 100, 40])
  const own = shot({ layers: [{ ...page, clip: true, children: [far] }] })
  expect(names(own, 490, 140)).toEqual(["far", "page"])
  expect(names(own, 550, 140)).toEqual([])
  expect(names(own, 550, 140, ["far"])).toEqual(["far"])
})

it("a mask cuts the layers after it, and gives its own place too", () => {
  const mask = layer("mask", [0, 0, 100, 100], { mask: true })
  const own = shot({ layers: [layer("under", [0, 0, 300, 300]), mask, layer("cut", [50, 50, 200, 200])] })
  expect(names(own, 70, 70)).toEqual(["cut", "mask", "under"])
  expect(names(own, 170, 170)).toEqual(["under"])
})

it("does not find what has faded away or shrunk to nothing, and finds a thin line close by", () => {
  const [gone, tiny] = [layer("gone", [0, 0, 100, 100]), layer("tiny", [0, 0, 100, 100])]
  const motion = { gone: still({ opacity: 0 }), tiny: still({ scale: 0 }) }
  const own = shot({ layers: [gone, tiny, layer("line", [0, 50, 100, 0])], motion })
  expect(names(own, 50, 54)).toEqual(["line"])
  expect(names(own, 50, 70)).toEqual([])
})

it("a lifted layer lies on top", () => {
  const own = shot({
    layers: [layer("one", [0, 0, 100, 100]), layer("two", [0, 0, 100, 100])],
    motion: { one: still({ lift: 5 }) },
  })
  expect(names(own, 50, 50)).toEqual(["one", "two"])
})

it("names travelling copies by the layer and the shot they come from, and never a made-up group", () => {
  const copies = ["free:card", "before:a:1:words", "free:before:a:2", "before:rest1", "before:over."]
  const own = shot({
    layers: copies.map((id) => layer(id, [0, 0, 100, 100], { children: [layer(`${id}-in`, [0, 0, 9, 9])] })),
  })
  const seen = placed(own).filter(({ id }) => !id.endsWith("-in"))
  expect(seen.map(({ shot: from, id }) => `${from} ${id}`)).toEqual(["one card", "before a:1", "before a:2"])
  expect(placed(own).filter(({ parent }) => parent === null)).toHaveLength(5)
})

it("gives a layer at rest the place it is stored at", () => {
  const [found] = placed(shot({ layers: [page] }), 1, [], identityMatrix)
  expect([found!.w, found!.h, found!.opacity]).toEqual([400, 200, 1])
  expect([...found!.matrix]).toEqual([1, 0, 0, 2, 100, 200])
})

it("a layer cut to its own box, or shown in part, is found only where it is drawn", () => {
  const motion = { sent: still({ mask: 1, x: 300 }), half: still({ reveal: 0.5 }), back: still({ reveal: 0.5 }) }
  const [sent, half] = [layer("sent", [100, 0, 400, 100]), layer("half", [0, 200, 400, 100])]
  const back = layer("back", [0, 350, 400, 100])
  const own = shot({ layers: [sent, half, { ...back, box: { ...back.box, flipH: true } }], motion })
  const at = [450, 700].map((x) => names(own, x, 50))
  expect(at).toEqual([["sent"], []])
  expect([100, 300].map((x) => names(own, x, 250))).toEqual([["half"], []])
  expect([100, 300].map((x) => names(own, x, 400))).toEqual([[], ["back"]])
})

it("a frame that is still empty lets the point through to what lies under it", () => {
  const motion = { page: still({ body: 0 }) }
  const own = shot({ layers: [layer("under", [0, 0, 900, 400]), page], motion })
  expect(names(own, 400, 250)).toEqual(["under"])
  expect(names(own, 130, 140)).toEqual(["word", "under"])
})

it("cuts along the round edge of a frame", () => {
  const inner = layer("inner", [0, 0, 400, 200])
  const round = (more: Partial<typeof page>) => shot({ layers: [{ ...page, clip: true, children: [inner], ...more }] })
  expect(names(round({ geometry: { kind: "ellipse" } }), 110, 105)).toEqual(["page"])
  expect(names(round({ radius: [50, 50, 50, 50] }), 105, 105)).toEqual(["page"])
  expect(names(round({ radius: [50, 50, 50, 50] }), 160, 105)).toEqual(["inner", "page"])
})
