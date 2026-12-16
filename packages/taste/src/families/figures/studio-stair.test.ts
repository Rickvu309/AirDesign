import { describe, expect, it } from "vitest"

import { readStudio } from "./studio-scene.js"
import { studioRead } from "./studio-checks.js"

type Part = {
  name: string
  material: string
  shape: Record<string, unknown>
  at?: number[]
  rotate?: number[]
  repeat?: Record<string, unknown>
}

const materials = [
  { name: "Oak", finish: "rubber" },
  { name: "Wall", finish: "steel" },
]
const floor: Part = { name: "Floor", material: "Wall", shape: { kind: "box", size: [700, 500, 10] }, at: [0, 0, -5] }
const loft: Part = {
  name: "Loft floor",
  material: "Oak",
  shape: { kind: "box", size: [260, 500, 20] },
  at: [-220, 0, 260],
}
const post: Part = {
  name: "Post",
  material: "Wall",
  shape: { kind: "box", size: [20, 20, 250] },
  at: [-100, -200, 125],
}

const stair = (height: number, steps: number, turn = 90, x = 105): Part => ({
  name: "Stair",
  material: "Wall",
  shape: { kind: "stair", width: 90, steps, height, tread: 26, finishes: { treads: "Oak" } },
  at: [x, 205, 0],
  rotate: [0, 0, turn],
})

const said = (parts: readonly Part[]) => {
  const read = readStudio({ camera: { azimuth: -125, elevation: 36 }, studio: { materials }, parts })
  return studioRead(
    read,
    read,
    parts.map(({ shape }) => String(shape.kind)),
  )
    .geometry.map(({ code, says }) => `${code}: ${says}`)
    .filter((line) => line.includes('"Stair"'))
}

describe("a stair's top tread", () => {
  it("is quiet when the top tread meets the loft floor's edge", () => {
    expect(said([floor, loft, post, stair(270, 15)])).toEqual([])
  })

  it("is quiet when an open stair's top tread meets the loft floor's edge", () => {
    const open = stair(270, 15)
    expect(said([floor, loft, post, { ...open, shape: { ...open.shape, open: true } }])).toEqual([])
  })

  it("names the height that reaches the floor past a stair that stops short", () => {
    expect(said([floor, loft, post, stair(252, 14)])).toEqual([
      'figure-floating: "Stair" climbs to 252 but nothing stands level with its top tread, so it ends in mid-air. Set its height to 270, the top of "Loft floor" past its top tread, with 15 steps.',
    ])
  })

  it("says to turn or move a stair whose top faces away from the loft", () => {
    expect(said([floor, loft, post, stair(270, 15, -90, -50)])).toEqual([
      'figure-floating: "Stair" climbs to 270 but nothing stands level with its top tread, so it ends in mid-air. Turn or move it so its top tread meets the edge of "Loft floor", whose top is at 270.',
    ])
  })

  it("reads each copy of a repeated stair on its own", () => {
    const twin = { ...stair(270, 15), repeat: { count: 2, step: [0, -120, 0] } }
    expect(said([floor, loft, post, twin])).toEqual([])
    const short = { ...stair(270, 15), repeat: { count: 2, step: [200, 0, 0] } }
    expect(said([floor, loft, post, short])).toHaveLength(1)
  })

  it("asks for the floor it climbs to when there is none", () => {
    expect(said([floor, post, stair(270, 15)])).toEqual([
      'figure-floating: "Stair" climbs to 270 but nothing stands level with its top tread, so it ends in mid-air. Add the floor it climbs to, with its top at 270 against its top tread, or lower the stair.',
    ])
  })
})
