import { describe, expect, it } from "vitest"

import { type Flat, type View, project, viewOf } from "./camera.js"
import type { Tally } from "./depth.js"
import { prismsOf } from "./prisms.js"
import { readScene } from "./scene.js"
import { contactShadows } from "./shadows.js"

type Raw = Readonly<Record<string, unknown>>

const box = (name: string, at: readonly number[], size: readonly number[], tone = "structure"): Raw => ({
  name,
  kind: "box",
  tone,
  at,
  size,
})
const cyl = (name: string, at: readonly number[], radius: number, height: number, tone = "structure"): Raw => ({
  name,
  kind: "cylinder",
  tone,
  at,
  radius,
  height,
})

const view = viewOf({ azimuth: 40, elevation: 30 })
const plate = box("Plate", [0, 0, 0], [100, 100, 10])
const lit = box("Marker", [500, 500, 0], [5, 5, 5], "lit")

function shadowsOn(parts: readonly Raw[], on = "Plate", seen: View = view) {
  const prisms = prismsOf(readScene({ parts: [...parts, lit] }))
  const tally: Tally = { work: 0, limit: Number.POSITIVE_INFINITY }
  const receiver = prisms.find(({ name }) => name === on)!
  const shadows = contactShadows(receiver, prisms, seen, tally, 0.3)
  return { shadows, tally }
}

const inside = (point: Flat, polygon: readonly Flat[], by = 1e-6) => {
  const turns = polygon.map(([ax, ay], at) => {
    const [bx, by2] = polygon[(at + 1) % polygon.length]!
    return (bx - ax) * (point[1] - ay) - (by2 - ay) * (point[0] - ax)
  })
  return turns.every((each) => each >= -by) || turns.every((each) => each <= by)
}

const topOf = (x: number, y: number, size: number, z: number, seen: View = view) =>
  (
    [
      [x, y],
      [x + size, y],
      [x + size, y + size],
      [x, y + size],
    ] as const
  ).map(([px, py]) => project([px, py, z], seen))

describe("contactShadows", () => {
  it("casts one closed shadow toward screen right for a box standing on a box", () => {
    const { shadows, tally } = shadowsOn([plate, box("Block", [40, 40, 10], [20, 20, 20])])
    expect(shadows).toHaveLength(1)
    const [shadow] = shadows
    expect(shadow!.closed).toBe(true)
    const foot = topOf(40, 40, 20, 10)
    const footRight = Math.max(...foot.map(([x]) => x))
    const shadowRight = Math.max(...shadow!.points.map(([x]) => x))
    expect(shadowRight).toBeGreaterThan(footRight)
    expect(shadowRight - footRight).toBeLessThan(10)
    expect(Math.max(...shadow!.points.map(([, y]) => y))).toBeGreaterThan(Math.max(...foot.map(([, y]) => y)))
    expect(tally.work).toBeGreaterThan(0)
  })

  it("keeps the shadow inside the receiving top", () => {
    const { shadows } = shadowsOn([plate, box("Edge block", [85, 40, 10], [15, 20, 30])])
    const top = topOf(0, 0, 100, 10)
    expect(shadows).toHaveLength(1)
    expect(shadows[0]!.points.every((point) => inside(point, top))).toBe(true)
  })

  it("casts nothing when the caster's foot already hides the receiving top", () => {
    const { shadows } = shadowsOn([box("Post", [0, 0, 0], [10, 10, 10]), box("Cap", [-5, -5, 10], [20, 20, 5])], "Post")
    expect(shadows).toEqual([])
  })

  it("scales the shadow with the parts", () => {
    const reachOf = (scale: number) => {
      const { shadows } = shadowsOn([
        box("Plate", [0, 0, 0], [100 * scale, 100 * scale, 10 * scale]),
        box("Block", [40 * scale, 40 * scale, 10 * scale], [20 * scale, 20 * scale, 20 * scale]),
      ])
      const foot = topOf(40 * scale, 40 * scale, 20 * scale, 10 * scale)
      return Math.max(...shadows[0]!.points.map(([x]) => x)) - Math.max(...foot.map(([x]) => x))
    }
    expect(reachOf(10)).toBeCloseTo(reachOf(1) * 10, 6)
  })

  it("casts from a cylinder on a cylinder", () => {
    const { shadows } = shadowsOn([cyl("Drum", [0, 0, 0], 40, 10), cyl("Hub", [0, 0, 10], 8, 12)], "Drum")
    expect(shadows).toHaveLength(1)
  })

  it("casts nothing for a lifted part, a part beside the top or a rod", () => {
    const { shadows } = shadowsOn([
      plate,
      box("Lifted", [40, 40, 12], [10, 10, 10]),
      box("Beside", [120, 40, 10], [10, 10, 10]),
      { name: "Bar", kind: "rod", tone: "structure", axis: "x", at: [10, 70, 16], length: 50, radius: 6 },
    ])
    expect(shadows).toEqual([])
  })

  it("casts nothing from a part lifted by its group", () => {
    const apart = readScene({
      pose: { apart: 1 },
      groups: [{ name: "Lid", apart: [0, 0, 30] }],
      parts: [plate, lit, { ...box("Block", [40, 40, 10], [20, 20, 20]), group: "Lid" }],
    })
    const prisms = prismsOf(apart)
    const receiver = prisms.find(({ name }) => name === "Plate")!
    expect(contactShadows(receiver, prisms, view, { work: 0, limit: 1e9 }, 0.3)).toEqual([])
  })

  it("casts one shadow per part, however many cars stand on the top", () => {
    const cars = Array.from({ length: 4 }, (_, at) => box(`Car ${String(at)}`, [10 + at * 22, 40, 10], [12, 12, 12]))
    expect(shadowsOn([plate, ...cars]).shadows).toHaveLength(4)
  })
})
