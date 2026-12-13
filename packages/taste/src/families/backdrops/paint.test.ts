import { describe, expect, it } from "vitest"
import { viewOf } from "./camera.js"
import { inkShot } from "./ink.js"
import type { Face, Thing } from "./marks.js"
import { piecesOf } from "./objects.js"

const view = viewOf({ at: [0, 0], height: 1.6, turn: 0, tilt: 0, lens: 28 }, 900, 500)
const from = (degrees: number) => [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)] as const
const lines = [2.4, 1.5, 1, 0.6]
const shot = (things: readonly Thing[], light = from(210)) =>
  inkShot({ pieces: piecesOf(things), view, light, time: "day", outdoor: true, lines })

describe("backdrop paint", () => {
  it("draws a pole's cables before its body so the nearer pole covers them", () => {
    const poles: readonly Thing[] = [
      { kind: "pole", name: "One", at: [4, 3, 0], size: [0.3, 0.3, 8] },
      { kind: "pole", name: "Two", at: [4, 19, 0], size: [0.3, 0.3, 8] },
    ]
    const [cables, body] = piecesOf(poles)[0]!.groups(view, from(210), "day")
    expect(cables!.every((mark) => mark.kind === "line")).toBe(true)
    expect(body!.some((mark) => mark.kind === "face")).toBe(true)
  })

  it("shades the half of a pole turned away from the light", () => {
    const pole: Thing = { kind: "pole", name: "Pole", at: [4, 10, 0], size: [0.3, 0.3, 8] }
    const marks = piecesOf([pole])[0]!.groups(view, from(270), "day").flat()
    const strip = marks.find((mark): mark is Face => mark.kind === "face" && mark.edges === "none")!
    const [a, b] = [strip.points[0]!, strip.points[1]!]
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(0.15, 2)
  })

  it("gives a box lit on every seen face a lighter and a darker side", () => {
    const sign: Thing = { kind: "box", name: "Sign", at: [5.3, 18, 3.5], size: [0.7, 0.25, 2.6] }
    const walls = piecesOf([sign])[0]!
      .groups(view, from(210), "day")
      .flat()
      .filter(
        (mark): mark is Face =>
          mark.kind === "face" && mark.points.some(([, , z]) => z === 3.5) && mark.points.some(([, , z]) => z > 6),
      )
    expect(new Set(walls.map(({ fill }) => fill))).toEqual(new Set(["paper", "haze"]))
  })

  it("lays a cast shadow over the crossing stripes, not under them", () => {
    const things: readonly Thing[] = [
      { kind: "road", name: "Road", at: [-3.5, -5, 0], size: [7, 60, 0], lanes: 2, crossing: 9 },
      { kind: "building", name: "Left", at: [-16, 6, 0], size: [10, 10, 14] },
    ]
    const fills = shot(things, from(240))
      .filter(({ name }) => name.startsWith("Road"))
      .map(({ fill }) => fill)
    expect(fills.lastIndexOf("haze")).toBeGreaterThan(fills.lastIndexOf("paper"))
  })

  it("drops road marks too small to read near the vanishing point", () => {
    const road: Thing = { kind: "road", name: "Road", at: [-3.5, -5, 0], size: [7, 160, 0], lanes: 2 }
    const specks = shot([road])
      .filter(({ fill }) => fill !== undefined)
      .flatMap(({ rings }) => rings)
      .filter(({ points }) => {
        const xs = points.map(([x]) => x)
        const ys = points.map(([, y]) => y)
        return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 6
      })
    expect(specks).toEqual([])
  })
})

describe("backdrop receding lines", () => {
  const road: Thing = { kind: "road", name: "Road", at: [-3.5, -5, 0], size: [7, 160, 0], lanes: 1 }
  const strokes = () => shot([road]).filter(({ fill }) => fill === undefined)

  it("weights a long receding curb heavy near the camera and hairline far away", () => {
    const weights = strokes().map(({ weight }) => weight!)
    const scale = Math.hypot(900, 500) / 700
    expect(Math.max(...weights)).toBeGreaterThanOrEqual(lines[1]! * scale)
    expect(Math.min(...weights)).toBeCloseTo(lines[3]! * scale)
  })

  it("ends a kerb pair before its two lines merge toward the vanishing point", () => {
    const vanish = [view.w / 2, view.h / 2] as const
    const rings = strokes().flatMap(({ rings: each }) => each)
    const ends = rings.flatMap(({ points }) => [points[0]!, points.at(-1)!])
    const toward = (point: readonly number[]) => Math.hypot(point[0]! - vanish[0], point[1]! - vanish[1])
    const open = (point: readonly number[]) =>
      ends.filter((other) => Math.hypot(other[0] - point[0]!, other[1] - point[1]!) < 0.5).length === 1
    const farEnds = rings
      .map(({ points }) => (toward(points[0]!) < toward(points.at(-1)!) ? points[0]! : points.at(-1)!))
      .filter(open)
    const merged = farEnds.flatMap((a, i) =>
      farEnds.slice(i + 1).filter((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 3),
    )
    expect(merged).toEqual([])
  })
})
