import { applyMatrix, invertMatrix } from "@airdesign/doom"
import { expect, it } from "vitest"
import { asPlayed } from "../film.js"
import { layer } from "../testing/flat-film.js"
import type { Tools } from "./brush.js"
import { playedOf, playerOf } from "./played.js"
import type { Carry, FlatShot, Track } from "./shot.js"
import { layersIn } from "./under.js"

const nothing = () => {
  throw new Error("nothing is drawn here")
}
const tools: Tools = { sheet: nothing, path: nothing }
const assets = {
  typeface: { shape: nothing, outline: nothing } as unknown as Parameters<typeof playerOf>[2]["typeface"],
  pictures: () => undefined,
  icons: () => undefined,
}
type Link = NonNullable<FlatShot["join"]>
const size = { w: 1000, h: 500 }
const shot = (id: string, layers: FlatShot["layers"], more: Partial<FlatShot> = {}): FlatShot => ({
  id,
  beats: 4,
  size,
  ground: null,
  layers,
  motion: {},
  camera: [],
  ...more,
})
const seenIn = (shots: readonly FlatShot[], at: number, beat: number) => {
  const played = asPlayed({ bpm: 120, fps: 30, shots }, shots[at]!) as FlatShot
  const { layers, under } = layersIn(playerOf(playedOf(played), tools, assets).placed(beat))
  const names = (x: number, y: number) => under(x / size.w, y / size.h).map((each) => `${each.shot} ${each.id}`)
  return { layers, names }
}
const joined = (join: Partial<Link>, beat: number) => {
  const one = shot("one", [layer("old", [0, 0, 1000, 200])])
  const two = shot("two", [layer("new", [0, 0, 1000, 200])], {
    join: { how: "wipe", beats: 1, ease: "even", ...join },
  })
  return seenIn([one, two], 1, beat).names
}
const carried = (same: Partial<Carry>, beat: number) => {
  const one = shot("one", [layer("old", [100, 100, 200, 100])])
  const card = layer("card", [300, 0, 100, 50])
  const page = layer("page", [500, 50, 400, 400], { children: [card], clip: true })
  const turned = { ...page, box: { ...page.box, rotation: 90 } }
  return seenIn(
    [one, shot("two", [turned], { same: { pairs: [{ from: "old", to: "card" }], beats: 2, ease: "even", ...same } })],
    1,
    beat,
  )
}

it("finds the shot that shows on each side of a wipe", () => {
  const names = joined({ side: "right" }, 0)
  expect([names(100, 100), names(900, 100)].flat().toSorted()).toEqual(["one old", "two new"])
})

it("finds the shot that is seen most while one fades into the other", () => {
  expect(joined({ how: "fade" }, -0.3)(500, 100)).toEqual(["one old"])
  expect(joined({ how: "fade" }, 0.3)(500, 100)).toEqual(["two new"])
})

it("moves with both shots of a push, and finds nothing past their edges", () => {
  const names = joined({ how: "push", side: "right" }, 0.1)
  expect([names(100, 100), names(900, 100), names(500, 300)]).toEqual([["one old"], ["two new"], []])
})

it("names a travelling layer once, says that it travels, and leads a drag to where it is stored", () => {
  const { layers } = carried({}, 1.5)
  const all = layers.filter(({ id }) => id === "card")
  expect(all.map(({ travels, opacity }) => [travels, opacity > 0.5])).toEqual([[true, true]])
  const back = invertMatrix(all[0]!.within)
  const [from, to] = [applyMatrix(back, { x: 0.5, y: 0.5 }), applyMatrix(back, { x: 0.6, y: 0.5 })]
  expect([to.x - from.x, to.y - from.y].map((each) => Math.round(each) + 0)).toEqual([0, -100])
  expect(carried({}, 3).layers.map(({ id, travels }) => [id, travels])).toEqual([
    ["page", false],
    ["card", false],
  ])
})

it("finds a landing layer where only its free copy is still seen", () => {
  const one = shot("one", [layer("old", [100, 100, 200, 100])])
  const page = layer("page", [500, 50, 200, 400], { children: [layer("card", [100, 0, 200, 50])], clip: true })
  const same = { pairs: [{ from: "old", to: "card" }], beats: 2, ease: "even" } as const
  const { names, layers } = seenIn([one, shot("two", [page], { same })], 1, 1.85)
  expect(names(740, 80)).toEqual(["two card"])
  expect(layers.filter(({ id }) => id === "card")).toHaveLength(1)
})

const travelling = (keys: Track["keys"], beat: number, more: Partial<FlatShot> = {}) => {
  const layers = [layer("card", [0, 0, 100, 100]), layer("tag", [0, 0, 10, 10])]
  const own = shot("one", layers, { motion: { tag: [{ keys }] }, ...more })
  return seenIn([own], 0, beat).layers.flatMap(({ id, travels }) => (travels ? [id] : []))
}
const on = { layer: "card", x: 0.5, y: 0.5 }

it("says that a layer riding on another does not follow its own place, until it has left", () => {
  expect(travelling([{ at: 0, on }], 1)).toEqual(["tag"])
  const leaves = [
    { at: 1, on },
    { at: 2, ease: "bouncy", x: 0, y: 0 },
  ] as const
  expect([1.2, 1.9, 2.1].map((beat) => travelling(leaves, beat))).toEqual([["tag"], ["tag"], []])
  const jumps = [
    { at: 0, x: 0, y: 0 },
    { at: 3, ease: "cut", on },
  ] as const
  expect([2.9, 3].map((beat) => travelling(jumps, beat))).toEqual([[], ["tag"]])
})

it("says that a layer the camera looks for does not move by itself", () => {
  const camera = [
    { at: 0, x: 500, y: 250, w: 1000 },
    { at: 2, see: ["card"], follow: true },
    { at: 3, x: 500, y: 250, w: 1000 },
    { at: 3.5, x: 500, y: 250, w: 1000 },
  ]
  expect([1, 3.2].map((beat) => travelling([], beat, { camera, motion: {} }))).toEqual([["card"], []])
})
