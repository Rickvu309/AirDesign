import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { sampleDeck } from "@/samples/sample-slides"
import { shapeView } from "./shape-view"
import { ownsPlace, placeAgain, startAgain } from "./start-again"

function edited(view: doom.Doom, writes: readonly object[]): doom.Doom {
  const landed = doom.applyEdit(view, {
    once: `edit-${String(view.rev)}`,
    author: { kind: "person", id: "one" },
    writes: writes as readonly doom.Write[],
    rev: doom.rev(view.rev + 1),
  })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  return landed
}

const place = (x: number) => ({ x, y: 100, w: 400, h: 300, rotation: 0, flipH: false, flipV: false })
const layer = (id: string, parent: string, motion: object) => [
  { node: id, prop: "type", value: "frame" },
  { node: id, prop: "parent", value: { id: parent, at: doom.orderKeyBetween(null, null) } },
  { node: id, prop: "name", value: id },
  { node: id, prop: "box", value: place(100) },
  { node: id, prop: "motion", value: motion },
]

function film() {
  const { doom: view } = doom.doomFromTree({
    name: "Kite",
    theme: doom.deckOf(sampleDeck.doom).theme,
    size: { w: 1920, h: 1080, product: "motion" },
    slides: [{ children: [] }, { children: [] }],
  })
  const [one, two] = doom.slidesOf(view).map(({ id }) => id) as [doom.NodeId, doom.NodeId]
  const looks = [{ at: 0, x: 960, y: 540, w: 1920 }]
  const move = { id: 1, at: 1, for: 1, to: { x: 200 } }
  const made = edited(view, [
    { node: one, prop: "timing", value: { beats: 4, shapes: { tall: { camera: looks }, square: { camera: looks } } } },
    { node: two, prop: "timing", value: { beats: 4 } },
    ...layer("a:1", one, { moves: [move], shapes: { tall: { hidden: true, moves: [{ id: 1, to: { x: 9 } }] } } }),
    ...layer("a:2", "a:1", { moves: [], shapes: { tall: { scale: 2, box: { x: 4 } } } }),
    ...layer("a:3", two, { moves: [move] }),
  ])
  return { view: made, one, two }
}

it("starts one shape again from the wide video, in every shot, and leaves the other shape alone", () => {
  const { view, one, two } = film()
  const wide = (each: doom.Doom) => doom.inShape(each, "square")
  const again = edited(view, startAgain(view, "tall"))
  expect(doom.shapesIn(again)).toEqual(["square"])
  expect(doom.propOf(again.nodes.get(one), "timing")).toEqual({
    beats: 4,
    shapes: { square: { camera: [{ at: 0, x: 960, y: 540, w: 1920 }] } },
  })
  expect(doom.propOf(again.nodes.get("a:1" as doom.NodeId), "motion")).toEqual({
    moves: [{ id: 1, at: 1, for: 1, to: { x: 200 } }],
  })
  expect(doom.propOf(again.nodes.get("a:2" as doom.NodeId), "motion")).toBeUndefined()
  expect(again.nodes.get(two)).toBe(view.nodes.get(two))
  expect(startAgain(again, "tall")).toEqual([])
  expect(wide(again).nodes.get(one)).toEqual({ ...wide(view).nodes.get(one), rev: again.rev })
})

it("shows a shape without laying a shot out again that nobody touched", () => {
  const { view, one, two } = film()
  const seen = shapeView("tall")
  const was = seen(view)
  expect(doom.deckOf(was).size).toMatchObject({ w: 1080, h: 1920 })
  expect(seen(view)).toBe(was)
  const now = seen(edited(view, [{ node: "a:3", prop: "box", value: place(300) }]))
  expect(doom.descendantsOf(now, one)).toEqual(doom.descendantsOf(was, one))
  for (const { id } of doom.descendantsOf(was, one)) expect(now.nodes.get(id)).toBe(was.nodes.get(id))
  expect(now.nodes.get(two)).not.toBe(was.nodes.get(two))
  expect(doom.deckNode(now)).toBe(doom.deckNode(was))
  expect(doom.propOf(now.nodes.get("a:3" as doom.NodeId), "box")!.x).toBe(300 * (1080 / 1920))
  expect(shapeView(null)(view)).toBe(view)
})

it("takes one thing back to the wide place, with what it holds and the camera look that was held for it", () => {
  const { view, one } = film()
  const other = { at: 2, for: 1, x: 100, y: 100, w: 500 }
  const camera = [{ at: 0, see: "a:1" }, other]
  const tall = {
    camera: [
      { at: 0, x: 7, y: 7, w: 700 },
      { ...other, x: 9 },
    ],
  }
  const held = edited(view, [{ node: one, prop: "timing", value: { beats: 4, camera, shapes: { tall } } }])
  const card = "a:1" as doom.NodeId
  expect(ownsPlace(held, [card], "tall")).toBe(true)
  const again = edited(held, placeAgain(held, [card], "tall"))
  expect(ownsPlace(again, [card], "tall")).toBe(false)
  expect(doom.shapesIn(again)).toEqual(["tall"])
  const looks = doom.propOf(again.nodes.get(one), "timing")!.shapes!.tall!.camera
  expect(looks).toEqual([camera[0], tall.camera[1]])
})

it("keeps a line on the thing it is tied to, whatever place one format held for that end", () => {
  const { view, one } = film()
  const tied = { node: "a:1", site: "r" }
  const line = { kind: "line", start: tied, end: { x: 900, y: 300 }, route: "straight", arrows: ["none", "none"] }
  const own = { moves: [], shapes: { tall: { line: { start: { x: 1, y: 1 }, end: { x: 2, y: 2 } } } } }
  const drawn = edited(view, [
    { node: "l:1", prop: "type", value: "shape" },
    { node: "l:1", prop: "parent", value: { id: one, at: doom.orderKeyBetween(null, null) } },
    { node: "l:1", prop: "geometry", value: line },
    { node: "l:1", prop: "motion", value: own },
  ])
  const seen = doom.propOf(doom.inShape(drawn, "tall").nodes.get("l:1" as doom.NodeId), "geometry")
  expect(seen).toMatchObject({ start: tied, end: { x: 2, y: 2 } })
})
