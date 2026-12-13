import { describe, expect, it } from "vitest"
import { viewOf } from "./camera.js"
import type { Thing } from "./marks.js"
import { piecesOf } from "./objects.js"
import { behind, paintOrder } from "./order.js"

const box = (name: string, at: readonly [number, number, number], size: readonly [number, number, number]): Thing => ({
  kind: "box",
  name,
  at,
  size,
})
const view = (x = 0, y = 0, height = 1.6) => viewOf({ at: [x, y], height, turn: 0, tilt: 0, lens: 28 }, 600, 400)
const names = (things: readonly Thing[], seen = view()) => paintOrder(piecesOf(things), seen).map(({ name }) => name)

describe("backdrop paint order", () => {
  it("paints the farther of two boxes in a line first, from either end", () => {
    const things = [box("Near", [-1, 5, 0], [2, 2, 2]), box("Far", [-1, 12, 0], [2, 2, 2])]
    expect(names(things)).toEqual(["Far", "Near"])
    expect(names(things, viewOf({ at: [0, 30], height: 1.6, turn: 180, tilt: 0, lens: 28 }, 600, 400))).toEqual([
      "Near",
      "Far",
    ])
  })

  it("orders a tall near tower before a short wide block it hides behind by plane, not by centre distance", () => {
    const [low, tall] = piecesOf([box("Low", [-20, 10, 0], [40, 2, 1]), box("Tall", [-1, 13, 0], [2, 2, 30])])
    expect(behind(tall!, low!, view().eye)).toBe(true)
  })

  it("paints the floor under a desk before the desk and a roof before the towers below it last", () => {
    const desk: Thing = { kind: "desk", name: "Desk", at: [-0.5, 3, 0], size: [1, 0.6, 0.7] }
    const tiles: Thing = { kind: "tiles", name: "Tiles", at: [-5, -1, 0], size: [10, 10, 0], every: 1 }
    const order = names([desk, tiles])
    expect(order.indexOf("Tiles")).toBeLessThan(order.indexOf("Desk top"))
    const sunk = box("Tower", [-5, 30, -40], [10, 10, 30])
    const roof = names([tiles, sunk], view(0, 0, 1.6))
    expect(roof).toEqual(["Tower", "Tiles"])
  })

  it("draws the room shell before everything inside it", () => {
    const room: Thing = { kind: "room", name: "Room", at: [-3, -2, 0], size: [6, 8, 3] }
    expect(names([box("Shelf", [-1, 4, 0], [1, 0.4, 1.8]), room])[0]).toBe("Room")
  })
})
