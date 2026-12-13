import { describe, expect, it } from "vitest"
import { routeDistance, routeSpots } from "./line-ends.js"
import { spotAlong } from "./line-label.js"
import { routePath } from "./outline.js"

const points = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 200, y: 100 },
]

describe("routePath", () => {
  it("draws a straight line or an elbow through its route's points", () => {
    expect(routePath({ route: "straight", points: [points[0]!, points[3]!] })).toBe("M0 0L200 100")
    expect(routePath({ route: "elbow", points })).toBe("M0 0L100 0L100 100L200 100")
  })

  it("draws both ends of a route of no length, so its caps and arrowheads still paint", () => {
    expect(routePath({ route: "elbow", points: [points[1]!, points[1]!] })).toBe("M100 0L100 0")
  })

  it("draws a curve as one cubic through its two pulls", () => {
    expect(routePath({ route: "curve", points })).toBe("M0 0C100 0 100 100 200 100")
  })

  it("rounds each bend of an elbow with a radius, and a short leg takes a smaller curve", () => {
    const elbow = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 6 },
      { x: 200, y: 6 },
    ]
    expect(routePath({ route: "elbow", points: elbow }, 16)).toBe(
      "M0 0L97 0C98.657 0 100 1.343 100 3C100 4.657 101.343 6 103 6L200 6",
    )
    expect(routePath({ route: "elbow", points }, 16)).toBe(
      "M0 0L84 0C92.837 0 100 7.163 100 16L100 84C100 92.837 107.163 100 116 100L200 100",
    )
  })

  it("keeps straight lines, curves and a radius of zero sharp", () => {
    expect(routePath({ route: "elbow", points }, 0)).toBe("M0 0L100 0L100 100L200 100")
    expect(routePath({ route: "straight", points: [points[0]!, points[3]!] }, 16)).toBe("M0 0L200 100")
    expect(routePath({ route: "curve", points }, 16)).toBe("M0 0C100 0 100 100 200 100")
    expect(routePath({ route: "elbow", points: [points[1]!, points[1]!] }, 16)).toBe("M100 0L100 0")
  })

  it("walks the rounded bend, so hit testing and the label spot sit on the drawn curve", () => {
    const onCurve = { x: 84 + 8 * Math.SQRT2, y: 16 - 8 * Math.SQRT2 }
    expect(routeDistance(points, false, onCurve)).toBeGreaterThan(4)
    expect(routeDistance(points, false, onCurve, 16)).toBeLessThan(0.1)
    const middle = spotAlong(routeSpots(points, false, 16), 0.5)
    expect(middle.x).toBeCloseTo(100)
    expect(middle.y).toBeCloseTo(50)
    const near = spotAlong(routeSpots(points, false, 16), 0.337)
    expect(routeDistance(points, false, near, 16)).toBeLessThan(0.1)
    expect(routeDistance(points, false, near)).toBeGreaterThan(1)
  })
})
