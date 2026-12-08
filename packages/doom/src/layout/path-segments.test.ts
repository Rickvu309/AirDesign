import { describe, expect, it } from "vitest"
import { pathSegments } from "./path-segments.js"

const ends = (d: string) =>
  pathSegments(d).map((segment) =>
    segment.kind === "close" ? "close" : `${segment.kind} ${segment.to.x} ${segment.to.y}`,
  )

describe("pathSegments", () => {
  it("follows relative moves, lines, repeated pairs and closes back to the subpath start", () => {
    expect(ends("m10 10 h80 v80 l-40 0 -40 0z M0 0 L5 5")).toEqual([
      "move 10 10",
      "line 90 10",
      "line 90 90",
      "line 50 90",
      "line 10 90",
      "close",
      "move 0 0",
      "line 5 5",
    ])
  })

  it("turns quadratics and smooth curves into cubics that keep their ends and mirrored handles", () => {
    expect(pathSegments("M0 0 Q30 60 60 0 T120 0")).toEqual([
      { kind: "move", to: { x: 0, y: 0 } },
      { kind: "cubic", c1: { x: 20, y: 40 }, c2: { x: 40, y: 40 }, to: { x: 60, y: 0 } },
      { kind: "cubic", c1: { x: 80, y: -40 }, c2: { x: 100, y: -40 }, to: { x: 120, y: 0 } },
    ])
    const [, , smooth] = pathSegments("M0 0 C0 10 10 10 10 0 S20 -10 20 0")
    expect(smooth).toEqual({ kind: "cubic", c1: { x: 10, y: -10 }, c2: { x: 20, y: -10 }, to: { x: 20, y: 0 } })
  })

  it("draws a half-circle arc as two quarter cubics through the arc's top, and a flat arc as a line", () => {
    const arc = pathSegments("M0 50 A50 50 0 0 1 100 50")
    expect(arc.map((segment) => segment.kind)).toEqual(["move", "cubic", "cubic"])
    const middle = arc[1]!
    expect(middle.kind === "cubic" && [Math.round(middle.to.x), Math.round(middle.to.y)]).toEqual([50, 0])
    expect(pathSegments("M0 0 A0 10 0 0 1 20 0")).toEqual([
      { kind: "move", to: { x: 0, y: 0 } },
      { kind: "line", to: { x: 20, y: 0 } },
    ])
    expect(pathSegments("M5 5 A10 10 0 0 1 5 5")).toEqual([{ kind: "move", to: { x: 5, y: 5 } }])
  })

  it("reads arc flags written without separators, as minified icons write them", () => {
    expect(pathSegments("M5 3a2 2 0 00-2 2v1")).toEqual(pathSegments("M5 3a2 2 0 0 0 -2 2v1"))
    expect(pathSegments("M0 0a1 1 0 1110 0")).toEqual(pathSegments("M0 0a1 1 0 1 1 10 0"))
  })
})
