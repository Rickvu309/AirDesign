import { describe, expect, it } from "vitest"

import { paintFigure, readScene } from "../../../families/figures/index.js"
import { viseScene } from "./sample.js"
import { trayScene } from "./testing/scenes.js"

type Flat = readonly [number, number]
type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Raw = { readonly parts: readonly { readonly name: string; readonly kind: string }[] } & Record<string, unknown>

const room = {
  w: 1680,
  h: 680,
  pad: 6,
  shade: [
    "{opacity.figure.shade.0}",
    "{opacity.figure.shade.1}",
    "{opacity.figure.shade.2}",
    "{opacity.figure.shade.3}",
  ] as const,
  litBody: 0.85,
  litShade: [0.55, 0.64, 0.72, 0.79],
  marks: { tail: 0.2, dot: 0.18 },
}
const azimuths = Array.from({ length: 12 }, (_, at) => at * 30 - 165)
const elevations = [15, 35, 60]
const heights = [32, 64, 96, 32, 64, 32, 96]

type Solid = {
  readonly name: string
  readonly kind: string
  readonly size?: readonly number[]
  readonly radius?: number
  readonly height?: number
  readonly length?: number
}
const bulk = ({ kind, size = [], radius = 0, height = 0, length = 0 }: Solid) =>
  kind === "box" ? size.reduce((a, b) => a * b, 1) : radius * radius * (kind === "rod" ? length : height) * 3

function pinsOf(raw: Raw, count: number) {
  return (raw.parts as readonly Solid[])
    .filter(({ kind }) => ["box", "cylinder", "rod"].includes(kind))
    .toSorted((a, b) => bulk(b) - bulk(a))
    .slice(0, count)
    .map(({ name }) => ({ on: name, label: name }))
}

function paths(d: string, x: readonly number[], y: readonly number[], h: number): Flat[] {
  const top = h - y[1]!
  return [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(
    ([, a, b]) => [Number(a) * (x[1]! - x[0]!) + x[0]!, Number(b) * (y[1]! - y[0]!) + top] as const,
  )
}

function inside([x, y]: Flat, ring: readonly Flat[]) {
  let hit = false
  for (let at = 0, back = ring.length - 1; at < ring.length; back = at++) {
    const [xa, ya] = ring[at]!
    const [xb, yb] = ring[back]!
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) hit = !hit
  }
  return hit
}

const apart = (a: Box, b: Box) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y
const turn = (p: Flat, q: Flat, r: Flat) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
const crosses = (a: readonly [Flat, Flat], b: readonly [Flat, Flat]) =>
  turn(a[0], a[1], b[0]) * turn(a[0], a[1], b[1]) < 0 && turn(b[0], b[1], a[0]) * turn(b[0], b[1], a[1]) < 0

const shownLabels = { shown: 0, asked: 0 }

function faultsOf(raw: Raw, count: number, azimuth: number, elevation: number, spread: number) {
  const pins = pinsOf(raw, count)
  const scene = readScene({ ...raw, camera: { azimuth, elevation }, pose: { apart: spread }, pins })
  const labels = { w: 280, gap: 24, space: 16, line: 32, inset: 8, heights: heights.slice(0, count) }
  const painted = paintFigure(scene, { ...room, labels })
  const drawn = painted.layers.flatMap((layer) => {
    const { geometry, plot } = layer.props as unknown as { geometry: { d: string }; plot: { x: number[]; y: number[] } }
    return [{ name: layer.name, points: paths(geometry.d, plot.x, plot.y, painted.h) }]
  })
  const xs = drawn.flatMap(({ points }) => points.map(([x]) => x))
  const ys = drawn.flatMap(({ points }) => points.map(([, y]) => y))
  const machine = {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  }
  const faults: string[] = []
  shownLabels.shown += painted.callouts.length
  shownLabels.asked += count
  const leaders = painted.callouts.map(({ end, point }) => [end, point] as const)
  painted.callouts.forEach(({ on, label, point }, at) => {
    if (label.x < 0 || label.y < 0 || label.x + label.w > room.w || label.y + label.h > room.h)
      faults.push(`${on} label leaves the figure`)
    if (!apart(label, machine)) faults.push(`${on} label crosses the machine`)
    const [endX] = leaders[at]![0]
    if (endX > label.x && endX < label.x + label.w) faults.push(`${on} leader runs into its words`)
    painted.callouts.slice(at + 1).forEach((other) => {
      if (!apart(label, other.label)) faults.push(`${on} label crosses ${other.on}`)
    })
    leaders.slice(at + 1).forEach((other, k) => {
      if (crosses(leaders[at]!, other)) faults.push(`${on} leader crosses ${painted.callouts[at + 1 + k]!.on}`)
    })
    const hulls = drawn.filter(({ name }) => name === on || name.startsWith(`${on} (`))
    if (!hulls.some(({ points }) => inside(point, points))) faults.push(`${on} leader ends off its part`)
  })
  return faults
}

describe("a figure's labels stand beside the machine", () => {
  for (const [name, raw] of [
    ["vise", viseScene],
    ["tray", trayScene],
  ] as const)
    for (const count of [3, 5, 7])
      it(
        `never cross each other, the machine or the edge, and end on their part, for ${String(count)} names on the ${name} at every angle, put together and apart`,
        { timeout: 60_000 },
        () => {
          const faults = azimuths.flatMap((azimuth) =>
            elevations.flatMap((elevation) =>
              [0, 1].flatMap((spread) =>
                faultsOf(raw as unknown as Raw, count, azimuth, elevation, spread).map(
                  (fault) => `${String(azimuth)}/${String(elevation)}/${String(spread)}: ${fault}`,
                ),
              ),
            ),
          )
          expect(faults).toEqual([])
          expect(shownLabels.shown / shownLabels.asked).toBeGreaterThan(0.9)
        },
      )

  it("counts each label's point, words and line against the figure's layer cap", () => {
    const pins = pinsOf(viseScene as unknown as Raw, 7)
    const painted = paintFigure(readScene({ ...viseScene, pins }), {
      ...room,
      labels: { w: 280, gap: 24, space: 16, line: 32, inset: 8, heights: heights.slice(0, 7) },
    })
    expect(painted.callouts).toHaveLength(7)
    expect(painted.count).toBe(painted.layers.length + 28)
  })

  it("gives the drawing the whole room when it names no part", () => {
    const painted = paintFigure(readScene(viseScene), {
      ...room,
      labels: { w: 280, gap: 24, space: 16, line: 32, inset: 8, heights: [] },
    })
    expect(painted.callouts).toEqual([])
    expect([painted.w, painted.h]).toEqual([room.w, room.h])
  })

  it("moves labels to the other side when one side cannot hold them all", () => {
    const pins = pinsOf(viseScene as unknown as Raw, 7)
    const scene = readScene({ ...viseScene, pins })
    const tall = { w: 280, gap: 24, space: 16, line: 32, inset: 8, heights: pins.map(() => 150) }
    const painted = paintFigure(scene, { ...room, labels: tall })
    const sides = painted.callouts.map(({ side }) => side)
    expect(sides.filter((side) => side === "left").length).toBeLessThanOrEqual(4)
    expect(sides.filter((side) => side === "right").length).toBeLessThanOrEqual(4)
  })
})
