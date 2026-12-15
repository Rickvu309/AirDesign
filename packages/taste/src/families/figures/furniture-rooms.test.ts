import { describe, expect, it } from "vitest"
import { furniture } from "./studio-furniture.js"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

type Box = { role: string; at: number[]; size: number[]; turn: number }
const living = {
  name: "Living",
  outline: [
    [0, 0],
    [500, 0],
    [500, 400],
    [0, 400],
  ],
  doors: [{ wall: 3, at: 100, width: 90 }],
  windows: [{ wall: 2, at: 150, width: 200, sill: 30, height: 200 }],
}
const hall = {
  name: "Hall",
  outline: [
    [-120, 0],
    [-10, 0],
    [-10, 400],
    [-120, 400],
  ],
}
const boxes = (shape: object): Box[] =>
  furniture({ kind: "rooms", ...shape }).map((each) => {
    const form = each.shape as { kind: string; size?: number[] }
    return { role: each.role ?? "", at: [...each.at!], size: form.size ?? [], turn: each.rotate?.[2] ?? 0 }
  })
const covers = (list: Box[], [x, y, z]: [number, number, number], role = "") =>
  list.some((b) => {
    if (b.role !== role || !b.size.length) return false
    const t = (b.turn * Math.PI) / 180
    const dx = x - b.at[0]!,
      dy = y - b.at[1]!
    const u = dx * Math.cos(t) + dy * Math.sin(t),
      v = -dx * Math.sin(t) + dy * Math.cos(t)
    return (
      Math.abs(u) <= b.size[0]! / 2 + 0.01 &&
      Math.abs(v) <= b.size[1]! / 2 + 0.01 &&
      Math.abs(z - b.at[2]!) <= b.size[2]! / 2 + 0.01
    )
  })

describe("rooms in a studio figure", () => {
  it("walls a room outside its outline and leaves its door and window open", () => {
    const list = boxes({ rooms: [living] })
    expect(covers(list, [250, -6, 100])).toBe(true)
    expect(covers(list, [-6, 400 - 145, 100])).toBe(false)
    expect(covers(list, [-6, 400 - 145, 240])).toBe(true)
    expect(covers(list, [250, 406, 120])).toBe(false)
    expect(covers(list, [250, 406, 15])).toBe(true)
    expect(covers(list, [250, 406, 120], "glass")).toBe(true)
    expect(covers(list, [-6, -6, 100])).toBe(true)
    expect(list.filter((b) => b.role === "doors")).toHaveLength(1)
  })
  it("opens a neighbour's door through the shared wall and splits the gap between them", () => {
    const list = boxes({ rooms: [living, hall] })
    expect(covers(list, [-5, 255, 100])).toBe(false)
    expect(covers(list, [-5, 50, 100])).toBe(true)
    expect(covers(list, [-12, 50, 100])).toBe(false)
    expect(covers(list, [-130, 50, 100])).toBe(true)
  })
  it("cuts the walls that face the camera for a dollhouse and keeps the far ones", () => {
    const list = boxes({ rooms: [living], cut: 24, toward: -90 })
    expect(covers(list, [250, -6, 100])).toBe(false)
    expect(covers(list, [250, -6, 12], "cut")).toBe(true)
    expect(covers(list, [-6, 50, 200])).toBe(true)
    expect(covers(list, [250, 406, 250])).toBe(true)
  })
  it("shows one room of a home and keeps the doors its neighbours cut into it", () => {
    const door = { ...hall, doors: [{ wall: 1, at: 200, width: 80 }] }
    const list = boxes({ rooms: [living, door], show: ["Living"] })
    expect(covers(list, [-6, 240, 100])).toBe(false)
    expect(covers(list, [-6, 40, 100])).toBe(true)
    expect(covers(list, [-60, 40, 100])).toBe(false)
  })
  it("refuses a door past its wall and names the field and the fix", () => {
    expect(() => boxes({ rooms: [{ ...living, doors: [{ wall: 3, at: 380, width: 90 }] }] })).toThrow(
      "rooms[0].doors[0].at as the distance from the side's start point to the opening, from 0 to 310",
    )
    expect(() => boxes({ rooms: [{ ...living, doors: [{ wall: 7, at: 0, width: 90 }] }] })).toThrow(
      "rooms[0].doors[0].wall as the outline side it sits on, from 0 to 3",
    )
    expect(() => boxes({ rooms: [living], show: ["Kitchen"] })).toThrow('show as a list of room names from "Living"')
  })
  it("draws a furnished home in one figure part", () => {
    const scene = readStudio({
      camera: { azimuth: -55, elevation: 40 },
      studio: {
        materials: [
          { name: "Wall", finish: "plastic" },
          { name: "Oak", finish: "wood" },
        ],
      },
      parts: [
        { name: "Home", material: "Wall", shape: { kind: "rooms", rooms: [living, hall], finishes: { floor: "Oak" } } },
      ],
      pins: [{ on: "Home", label: "Living" }],
    })
    const view = rasterize(scene, "drag")
    expect(view.pins.map((p) => p.on)).toEqual(["Home"])
    expect(view.bitmap.pixels.some((value) => value > 0)).toBe(true)
  })
})
