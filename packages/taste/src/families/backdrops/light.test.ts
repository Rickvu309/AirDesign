import { describe, expect, it } from "vitest"
import { viewOf } from "./camera.js"
import type { Face, Mark, Thing } from "./marks.js"
import { piecesOf } from "./objects.js"

const view = viewOf({ at: [0, 0], height: 1.6, turn: 0, tilt: 0, lens: 28 }, 600, 400)
const from = (degrees: number) => [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)] as const
const building: Thing = { kind: "building", name: "Block", at: [5, 4, 0], size: [10, 10, 12], windows: [4, 3] }
const faces = (marks: readonly Mark[]) => marks.filter((mark): mark is Face => mark.kind === "face")
const wallFacing = (marks: readonly Mark[], x: number) =>
  faces(marks).find(
    (mark) => mark.edges === "each" && mark.points.every(([px]) => px === x) && mark.points.length === 4,
  )!
const windowsOn = (marks: readonly Mark[], x: number) =>
  faces(marks).filter((mark) => mark.edges === "ring" && mark.points.every(([px]) => px === x))

describe("backdrop light", () => {
  it("tones every wall turned away from the light and keeps the lit walls paper", () => {
    const [piece] = piecesOf([building])
    const shaded = piece!.groups(view, from(90), "day").flat()
    expect(wallFacing(shaded, 5).fill).toBe("mist")
    const lit = piece!.groups(view, from(270), "day").flat()
    expect(wallFacing(lit, 5).fill).toBe("paper")
  })

  it("fills windows on a shaded wall lighter than the wall, as glass catching the sky", () => {
    const [piece] = piecesOf([building])
    const shaded = windowsOn(piece!.groups(view, from(90), "day").flat(), 5)
    const lit = windowsOn(piece!.groups(view, from(270), "day").flat(), 5)
    expect(new Set(shaded.map(({ fill }) => fill))).toEqual(new Set(["haze"]))
    expect(new Set(lit.map(({ fill }) => fill))).toEqual(new Set(["mist"]))
  })

  it("casts a shadow band from a building onto the road away from the light", () => {
    const road: Thing = { kind: "road", name: "Road", at: [-3.5, -5, 0], size: [7, 60, 0], lanes: 2 }
    const left: Thing = { kind: "building", name: "Left", at: [-16, 4, 0], size: [10, 8, 12] }
    const [ground] = piecesOf([road, left])
    const shadows = (light: readonly [number, number]) =>
      faces(ground!.groups(view, light, "day").flat()).filter((mark) => mark.cast === true)
    expect(shadows(from(240))).toHaveLength(1)
    expect(Math.max(...shadows(from(240))[0]!.points.map(([x]) => x))).toBeGreaterThan(-3.5)
    expect(shadows(from(60))).toHaveLength(0)
  })
})
