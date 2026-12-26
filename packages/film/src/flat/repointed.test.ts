import { applyMatrix } from "@airdesign/doom"
import { expect, it } from "vitest"
import { layer } from "../testing/flat-film.js"
import { geistFace, laidText } from "../testing/laid-text.js"
import { type Carried, carriedOver } from "./carried.js"
import { hexOf } from "./hex.js"
import { moverOf } from "./motion.js"
import { loosened } from "./riding.js"
import type { FlatShot } from "./shot.js"
import { foundAt, pathTo } from "./stood.js"

const typeface = await geistFace()
const said = (id: string, x: number, y: number, size: number) => {
  const text = laidText(typeface, [["Kept"]], { id, size, wide: 600, color: hexOf([0, 0, 0]) })
  return { ...text, box: { ...text.box, x, y, rotation: 0, flipH: false, flipV: false } }
}
const shot = (id: string, layers: FlatShot["layers"], more: Partial<FlatShot> = {}): FlatShot => ({
  id,
  beats: 3,
  size: { w: 1920, h: 1080 },
  ground: null,
  camera: [],
  motion: {},
  layers,
  ...more,
})
const pointer = layer("pointer", [1500, 900, 40, 40])

function tipAt({ shot: { layers, ...rest }, steered }: Pick<Carried, "shot" | "steered">, id: string, beat: number) {
  const mover = moverOf({ layers, ...rest }, steered)
  return applyMatrix(foundAt(pathTo(layers, id)!, mover, beat).matrix, { x: 0, y: 0 })
}

it("keeps a pointer on words that cross into the next shot", () => {
  const motion = { pointer: [{ keys: [{ at: 0, on: { layer: "one", x: 0.5, y: 0.5 } }] }] }
  const before = shot("a", [said("one", 100, 200, 80), pointer], { motion })
  const after = shot("b", [said("two", 900, 600, 120)])
  const carried = carriedOver(before, after, { pairs: [{ from: "one", to: "two" }], beats: 1, ease: "soft" })
  const [last, first] = [tipAt({ shot: before, steered: new Map() }, "pointer", 3), tipAt(carried, "before:pointer", 0)]
  expect([first.x, first.y].map(Math.round)).toEqual([last.x, last.y].map(Math.round))
  expect(tipAt(carried, "before:pointer", 0.5).x).toBeGreaterThan(last.x + 100)
})

it("keeps a layer that was out of its frame above its old neighbours when it crosses", () => {
  const list = layer("list", [100, 100, 400, 400], { clip: true, children: [layer("row", [0, 0, 400, 100])] })
  const before = shot("a", [list, layer("beside", [300, 100, 400, 400]), pointer], {
    out: [{ layer: "row", from: 1 }],
    motion: { pointer: [{ keys: [{ at: 0, on: { layer: "row", x: 0.5, y: 0.5 } }] }] },
  })
  const { shot: made } = carriedOver(before, shot("b", [layer("card", [600, 300, 500, 500])]), {
    pairs: [{ from: "row", to: "card" }],
    beats: 1,
    ease: "soft",
  })
  expect(loosened(made)(0)).toEqual(["free:card", "before:row", "before:pointer"])
  expect(loosened(made)(1)).toEqual(["before:pointer"])
})
