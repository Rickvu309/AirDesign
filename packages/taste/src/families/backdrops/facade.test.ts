import { describe, expect, it } from "vitest"
import { viewOf } from "./camera.js"
import type { Face, Line, Mark, Thing } from "./marks.js"
import { piecesOf } from "./objects.js"

const view = viewOf({ at: [0, 0], height: 1.6, turn: 0, tilt: 0, lens: 28 }, 600, 400)
const from = (degrees: number) => [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)] as const
const rings = (marks: readonly Mark[]) =>
  marks.filter((mark): mark is Face => mark.kind === "face" && mark.edges === "ring")
const span = (face: Face, axis: 0 | 1 | 2) => [
  Math.min(...face.points.map((point) => point[axis])),
  Math.max(...face.points.map((point) => point[axis])),
]
const overlaps = (a: Face, b: Face) =>
  ([0, 2] as const).every((axis) => {
    const [[a0, a1], [b0, b1]] = [span(a, axis), span(b, axis)]
    return a0! < b1! - 1e-9 && b0! < a1! - 1e-9
  })

describe("backdrop facades", () => {
  it.each([3, 4, 5, 8])("gives a door its own bay among %i columns of windows", (columns) => {
    const building: Thing = {
      kind: "building",
      name: "Shop",
      at: [-5, 6, 0],
      size: [10, 8, 12],
      windows: [columns, 4],
      door: "near",
    }
    const near = rings(piecesOf([building])[0]!.groups(view, from(210), "day").flat()).filter((mark) =>
      mark.points.every(([, y]) => y === 6),
    )
    const door = near.find((mark) => span(mark, 2)[0] === 0)!
    expect(door).toBeDefined()
    expect(near.filter((mark) => mark !== door && overlaps(mark, door))).toEqual([])
  })

  it("puts windows only on the front of a building that names one", () => {
    const building: Thing = {
      kind: "building",
      name: "Row",
      at: [5, 4, 0],
      size: [10, 10, 12],
      windows: [4, 3],
      front: "left",
    }
    const windows = rings(piecesOf([building])[0]!.groups(view, from(210), "day").flat())
    expect(windows.length).toBeGreaterThan(0)
    expect(windows.every((mark) => mark.points.every(([x]) => x === 5))).toBe(true)
  })

  it("shades the side of a pole turned away from the light", () => {
    const pole: Thing = { kind: "pole", name: "Pole", at: [4, 10, 0], size: [0.3, 0.3, 8] }
    const shadeX = (light: readonly [number, number]) => {
      const marks = piecesOf([pole])[0]!.groups(view, light, "day").flat()
      const strip = marks.find((mark): mark is Face => mark.kind === "face" && mark.edges === "none")!
      return Math.max(...strip.points.map(([x]) => x))
    }
    expect(shadeX(from(270))).toBeGreaterThan(4.15)
    expect(shadeX(from(90))).toBeLessThanOrEqual(4.15 + 1e-9)
  })

  it("draws cables one weight lighter than edges, by distance", () => {
    const poles: readonly Thing[] = [
      { kind: "pole", name: "One", at: [4, 3, 0], size: [0.3, 0.3, 8] },
      { kind: "pole", name: "Two", at: [4, 19, 0], size: [0.3, 0.3, 8] },
    ]
    const cables = piecesOf(poles)[0]!
      .groups(view, from(210), "day")
      .flat()
      .filter((mark): mark is Line => mark.kind === "line" && mark.points.length > 2)
    expect(cables.length).toBeGreaterThan(0)
    expect(cables.every((cable) => cable.fine === true)).toBe(true)
  })
})
