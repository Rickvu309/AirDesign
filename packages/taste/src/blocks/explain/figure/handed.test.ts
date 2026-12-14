import { describe, expect, it } from "vitest"

import { paintFigure, readScene } from "../../../families/figures/index.js"
import { room } from "./testing/zbuffer.js"

type Flat = readonly [number, number]

const cube = (name: string, at: readonly number[], tone = "structure") => ({
  name,
  kind: "box",
  tone,
  at: at.map((each) => each - 5),
  size: [10, 10, 10],
})
const marks = [
  cube("Core", [0, 0, 0], "lit"),
  cube("East", [60, 0, 0]),
  cube("North", [0, 60, 0]),
  cube("Up", [0, 0, 60]),
]

function centresOf(raw: Record<string, unknown>, azimuth: number, elevation: number) {
  const painted = paintFigure(readScene({ ...raw, camera: { azimuth, elevation } }), room)
  const centres = new Map<string, Flat>()
  for (const layer of painted.layers) {
    const { geometry, plot } = layer.props as unknown as { geometry: { d: string }; plot: { x: number[]; y: number[] } }
    const top = painted.h - plot.y[1]!
    const points = [...geometry.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, a, b]): Flat => [
      Number(a) * (plot.x[1]! - plot.x[0]!) + plot.x[0]!,
      Number(b) * (plot.y[1]! - plot.y[0]!) + top,
    ])
    if (points.length === 0 || centres.has(layer.name)) continue
    const xs = points.map(([x]) => x)
    const ys = points.map(([, y]) => y)
    centres.set(layer.name, [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2])
  }
  return centres
}

function across(azimuth: number) {
  const centres = centresOf({ parts: marks }, azimuth, 30)
  const [cx, cy] = centres.get("Core")!
  return (name: string) => ({ right: centres.get(name)![0] - cx, down: centres.get(name)![1] - cy })
}

describe("classic figure axes", () => {
  it("draws a right-handed world with z up, like the studio", () => {
    const fromEast = across(0)
    expect(fromEast("North").right).toBeGreaterThan(20)
    const fromNorth = across(90)
    expect(fromNorth("East").right).toBeLessThan(-20)
    const fromWest = across(180)
    expect(fromWest("North").right).toBeLessThan(-20)
    for (const view of [fromEast, fromNorth, fromWest]) expect(view("Up").down).toBeLessThan(-20)
  })

  it("sweeps a needle clockwise seen from above, as a dial reads", () => {
    const dial = {
      parts: [
        { name: "Dial", kind: "cylinder", tone: "structure", at: [0, 0, 0], radius: 40, height: 4 },
        { name: "Hand", kind: "needle", on: "Dial", tone: "lit", at: [0, 0, 4], length: 30, turn: 0.25 },
      ],
    }
    const centres = centresOf(dial, -90, 80)
    const [dx] = centres.get("Dial")!
    const [hx] = centres.get("Hand")!
    expect(hx - dx).toBeLessThan(-5)
  })
})
