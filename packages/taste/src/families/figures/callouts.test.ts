import { describe, expect, it } from "vitest"
import type { Flat } from "./camera.js"
import { arrange, type Callout } from "./callouts.js"
import { crosses } from "./callout-spread.js"
import { plainStep, stepsOf } from "./callout-steps.js"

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

  it("reads numbered steps in order, left column first, with no leaders crossing", () => {
    const anchors: readonly Flat[] = [
      [40, 64],
      [2, 82],
      [51, 98],
      [69, 96],
    ]
    const { callouts } = arrange(drawing, anchors, ["Intake", "Penstock", "Turbine", "Generator"], room, {
      ...labels(4),
      steps: [1, 2, 3, 4],
    })
    const read = callouts
      .toSorted((a, b) => (a.side === b.side ? a.label.y - b.label.y : a.side === "left" ? -1 : 1))
      .map((c) => c.on)
    expect(read).toEqual(["Intake", "Penstock", "Turbine", "Generator"])
    for (const a of callouts)
      for (const b of callouts) if (a !== b) expect(crosses([a.point, a.end], [b.point, b.end])).toBe(false)
  })

  it("keeps the height order when steps in order would need longer leaders", () => {
    const anchors: readonly Flat[] = [
      [58, 40],
      [65, 70],
      [80, 75],
      [82, 30],
    ]
    const names = ["Intake", "Penstock", "Turbine", "Generator"]
    const plain = arrange(drawing, anchors, names, room, labels(4))
    const stepped = arrange(drawing, anchors, names, room, { ...labels(4), steps: [1, 2, 3, 4] })
    expect(stepped.callouts).toEqual(plain.callouts)
  })

  it("never shrinks the figure to put steps in order", () => {
    const wide: readonly Flat[] = [
      [0, 0],
      [400, 100],
    ]
    const anchors: readonly Flat[] = [
      [258, 40],
      [265, 70],
      [380, 75],
      [382, 30],
    ]
    const names = ["Intake", "Penstock", "Turbine", "Generator"]
    const plain = arrange(wide, anchors, names, room, labels(4))
    const stepped = arrange(wide, anchors, names, room, { ...labels(4), steps: [1, 2, 3, 4] })
    expect(stepped.place([400, 0])).toEqual(plain.place([400, 0]))
    expect(stepped.callouts).toEqual(plain.callouts)
  })

  it("stacks unnumbered labels by height as before", () => {
    const anchors: readonly Flat[] = [
      [58, 40],
      [65, 70],
      [80, 75],
      [82, 30],
    ]
    const { callouts } = arrange(drawing, anchors, ["Intake", "Penstock", "Turbine", "Generator"], room, labels(4))
    expect(new Set(callouts.map((c) => c.side))).toEqual(new Set(["right"]))
    expect(callouts.toSorted((a, b) => a.label.y - b.label.y).map((c) => c.on)).toEqual([
      "Generator",
      "Intake",
      "Penstock",
      "Turbine",
    ])
  })
})

describe("step numbers", () => {
  it("reads a leading number or Step as the step, only when two or more labels count up from 0 or 1", () => {
    expect(stepsOf(["1 Intake", "2. Penstock", "Step 3: Turbine", "4) Generator", "Dam wall"])).toEqual([
      1,
      2,
      3,
      4,
      undefined,
    ])
    expect(stepsOf(["3D printed shell", "100 mm bore", "12V battery", "Lid"])).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    expect(stepsOf(["2 Bolts", "Cover"])).toEqual([undefined, undefined])
    expect(stepsOf(["1 Inlet", "1 Outlet"])).toEqual([undefined, undefined])
    expect(stepsOf(["38 x 89 studs", "12 mm plasterboard"])).toEqual([undefined, undefined])
    expect(stepsOf(["Step 0: idle", "Step 1: intake"])).toEqual([0, 1])
  })

  it("writes a numbered label as plain words, not a list", () => {
    expect(plainStep("1. Intake")).toBe("1\\. Intake")
    expect(plainStep("1 Intake")).toBe("1 Intake")
    expect(plainStep("Step 2. Penstock")).toBe("Step 2. Penstock")
  })
})
