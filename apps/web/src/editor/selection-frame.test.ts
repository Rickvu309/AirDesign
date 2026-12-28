import { describe, expect, it } from "vitest"
import { grow, paint, spot } from "./testing/doom-fixtures"
import { framed } from "./canvas-gestures/index"

const straightLine = (x1: number, y1: number, x2: number, y2: number) => ({
  strokes: paint,
  stroke: { weight: 2, align: "center" as const, dash: "solid" as const },
  geometry: {
    kind: "line" as const,
    start: { x: x1, y: y1 },
    end: { x: x2, y: y2 },
    route: "straight" as const,
    arrows: ["none", "none"] as const,
  },
})

describe("selection frame", () => {
  const built = grow([
    { type: "shape", name: "a", props: { box: spot(100, 100, 200, 100), fills: paint } },
    { type: "shape", name: "b", props: { box: spot(400, 100, 200, 100), fills: paint } },
    { type: "shape", name: "divider", props: straightLine(100, 260, 600, 260) },
    { type: "shape", name: "second", props: straightLine(100, 320, 600, 320) },
  ])
  const { ids, geometry, view } = built

  it("frames a single box", () => {
    const frame = framed(geometry, [ids.a!], view)
    expect(frame).not.toBeNull()
    expect(frame).toMatchObject({ center: { x: 200, y: 150 }, w: 200, h: 100, rotation: 0 })
  })

  it("returns null for a single line so endpoint handles remain active", () => {
    expect(framed(geometry, [ids.divider!], view)).toBeNull()
  })

  it("frames a multi-selection that includes boxes and a divider line", () => {
    const frame = framed(geometry, [ids.a!, ids.b!, ids.divider!], view)
    expect(frame).not.toBeNull()
    expect(frame!.w).toBe(500)
    expect(frame!.h).toBeGreaterThanOrEqual(160)
    expect(frame!.rotation).toBe(0)
  })

  it("frames a multi-selection of multiple lines", () => {
    const frame = framed(geometry, [ids.divider!, ids.second!], view)
    expect(frame).not.toBeNull()
    expect(frame!.w).toBe(500)
    expect(frame!.h).toBeGreaterThanOrEqual(60)
  })
})
