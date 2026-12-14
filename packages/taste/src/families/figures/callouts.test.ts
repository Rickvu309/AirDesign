import { describe, expect, it } from "vitest"
import type { Flat } from "./camera.js"
import { arrange, type Callout } from "./callouts.js"

const room = { w: 1000, h: 400, pad: 0 }
const labels = (count: number) => ({
  w: 200,
  gap: 20,
  space: 8,
  line: 30,
  inset: 8,
  heights: Array.from({ length: count }, () => 30),
})
const drawing: readonly Flat[] = [
  [0, 0],
  [100, 100],
]
const ring = ([x, y]: Flat, reach: number): readonly Flat[] =>
  Array.from({ length: 2 * reach + 1 }, (_, i) => i - reach).flatMap((dy) =>
    Array.from({ length: 2 * reach + 1 }, (_, j): Flat => [x + j - reach, y + dy]),
  )
const apart = (a: Flat, b: Flat) => Math.hypot(a[0] - b[0], a[1] - b[1])
const off = ([x, y]: Flat, { point: [ax, ay], end: [bx, by] }: Callout) => {
  const [dx, dy] = [bx - ax, by - ay]
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}

describe("studio callouts", () => {
  it("moves a crowded dot to a clear spot of its own part and leaves a dot with no spots exact", () => {
    const anchors: readonly Flat[] = [
      [60, 50],
      [61, 51],
    ]
    const { place, callouts } = arrange(drawing, anchors, ["Gear", "Shaft"], room, labels(2), [
      undefined,
      ring([61, 51], 12),
    ])
    const [gear, shaft] = callouts
    expect(gear!.point).toEqual(place([60, 50]))
    expect(apart(gear!.point, shaft!.point)).toBeGreaterThanOrEqual(30)
    expect(ring([61, 51], 12).map(place)).toContainEqual(shaft!.point)
  })

  it("keeps two dots on one part where they are", () => {
    const anchors: readonly Flat[] = [
      [60, 50],
      [61, 51],
    ]
    const { place, callouts } = arrange(drawing, anchors, ["Gear", "Gear"], room, labels(2), [
      ring([60, 50], 12),
      ring([61, 51], 12),
    ])
    expect(callouts.map((c) => c.point)).toEqual(anchors.map(place))
  })

  it("lifts a dot off a leader that runs over it to reach a farther part", () => {
    const anchors: readonly Flat[] = [
      [55, 50],
      [75, 55],
      [65, 55],
    ]
    const { callouts } = arrange(
      drawing,
      anchors,
      ["Combustor", "Turbine", "Exhaust"],
      room,
      labels(3),
      anchors.map((anchor) => ring(anchor, 12)),
    )
    for (const callout of callouts)
      for (const other of callouts) if (other !== callout) expect(off(other.point, callout)).toBeGreaterThanOrEqual(15)
  })
})
