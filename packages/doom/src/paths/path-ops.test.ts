import { areaIdentities, pathArea } from "./testing/path-area.js"
import { describe, expect, it } from "vitest"
import { pathSegments } from "../layout/index.js"
import { subpathsOf, windingAt } from "./flatten.js"
import { clipPath, combinePaths, offsetPath, pathHolds, pathIslands, simplifyPath } from "./path-ops.js"

const square = (x: number, y: number, s: number) => `M${x} ${y}H${x + s}V${y + s}H${x}Z`
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`

describe("pathHolds", () => {
  it("tells points inside a curved outline from points outside it, holes included", () => {
    const holds = pathHolds(combinePaths("subtract", [circle(50, 50, 40), circle(50, 50, 20)]))
    expect([
      holds({ x: 50, y: 15 }),
      holds({ x: 50, y: 50 }),
      holds({ x: 95, y: 50 }),
      holds({ x: 21, y: 50 }),
    ]).toEqual([true, false, false, true])
    expect(pathHolds("")({ x: 0, y: 0 })).toBe(false)
  })
})

describe("combinePaths", () => {
  it("adds, cuts, overlaps and excludes two squares that share part of an edge", () => {
    const a = square(0, 0, 10)
    const b = square(5, 5, 10)
    expect(pathArea(combinePaths("union", [a, b]))).toBeCloseTo(175)
    expect(pathArea(combinePaths("intersect", [a, b]))).toBeCloseTo(25)
    expect(pathArea(combinePaths("subtract", [a, b]))).toBeCloseTo(75)
    expect(pathArea(combinePaths("exclude", [a, b]))).toBeCloseTo(150)
    expect(pathArea(combinePaths("union", [square(0, 0, 10), square(10, 0, 10)]))).toBeCloseTo(200)
    expect(pathIslands(combinePaths("union", [square(0, 0, 10), square(10, 0, 10)]))).toHaveLength(1)
    expect(pathArea(combinePaths("union", [square(0, 0, 10), square(0, 0, 10)]))).toBeCloseTo(100)
    expect(combinePaths("subtract", [square(0, 0, 10), square(0, 0, 10)])).toBe("")
    expect(combinePaths("subtract", [square(0, 0, 10), square(0.001, 0, 10)])).toBe("")
  })

  it("cuts a hole that stays a hole under the nonzero rule and keeps curves as curves", () => {
    const ring = combinePaths("subtract", [circle(50, 50, 40), circle(50, 50, 20)])
    expect(pathArea(ring)).toBeCloseTo(Math.PI * (1600 - 400), -1)
    expect(pathIslands(ring)).toHaveLength(1)
    expect(pathSegments(ring).filter((s) => s.kind === "cubic").length).toBeLessThan(40)
    const island = combinePaths("union", [ring, circle(50, 50, 5)])
    expect(pathIslands(island)).toHaveLength(2)
  })

  it("treats outlines that only touch at a corner as two pieces of one fill", () => {
    const touching = combinePaths("union", [square(0, 0, 10), square(10, 10, 10)])
    expect(pathArea(touching)).toBeCloseTo(200)
  })

  it("resolves a self-crossing outline by the nonzero rule", () => {
    const star = "M50 0L79 90L2 35H98L21 90Z"
    expect(pathArea(combinePaths("intersect", [star, square(45, 40, 10)]))).toBeCloseTo(100)
    expect(pathIslands(combinePaths("union", [star]))).toHaveLength(1)
  })

  it("keeps every piece where many edges meet near one corner", () => {
    const pairs = [
      ["M8 4L0 8L0 0L0 0Z", "M12 5L0 2L4 10L8 4L0 5L0 0Z"],
      ["M3 8L1 8L1 7ZM6 4L1 7L7 0L0 0L0 0L0 0Z", "M0 9L3 3L0 0L0 0L3 4ZM12 0L0 0L0 0L0 0Z"],
      ["M1 5L9 12L3 10L6 11ZM1 0L1 0L1 0Z", "M11 10L1 12L1 0L1 0L1 0ZM1 0L1 6L2 0Z"],
      ["M8 10L2 7L0 0L0 0ZM7 11L2 6L0 0L0 0L0 0Z", "M10 5L4 8L5 0L12 0Z"],
    ]
    for (const [a, b] of pairs) {
      const union = pathArea(combinePaths("union", [a!, b!]))
      const both = pathArea(combinePaths("intersect", [a!, b!]))
      expect(pathArea(combinePaths("exclude", [a!, b!]))).toBeCloseTo(union - both, 2)
    }
  })

  it("loses area only within the tolerance along a long thin corner", () => {
    const a = "M11 5L0 1L0 0Z"
    const b = "M0 10L6 3L6 0L12 11L5 2L0 0L0 0ZM0 0L0 0L0 0Z"
    for (const { gap, allowed } of areaIdentities(a, b, 1e-3)) expect(Math.abs(gap)).toBeLessThanOrEqual(allowed)
  })

  it("keeps the area identities where edges cross inside one step of the drawing grid", () => {
    const a = "M5 0L4 1L5 3L0 0L0 0Z"
    const b = "M3 2L5 0L7 0L4 1L7 4ZM0 0L0 12L0 0Z"
    for (const { gap, allowed } of areaIdentities(a, b, 1e-3)) expect(Math.abs(gap)).toBeLessThanOrEqual(allowed)
  })

  it("keeps the whole fill where two edges cross on another outline's corner", () => {
    const a = "M10 3L0 0L12 1L8 1Z"
    const b = "M11 0L5 2L0 0ZM11 2L0 0L5 0Z"
    expect(pathArea(combinePaths("union", [a, b]))).toBeGreaterThan(pathArea(a))
  })
})

describe("offsetPath", () => {
  it("grows and shrinks a square with round, miter and bevel joins", () => {
    const s = square(0, 0, 100)
    expect(pathArea(offsetPath(s, 10, { join: "miter" }))).toBeCloseTo(120 * 120, -1)
    expect(pathArea(offsetPath(s, 10, { join: "round" }))).toBeCloseTo(100 * 100 + 4 * 1000 + Math.PI * 100, -1)
    expect(pathArea(offsetPath(s, 10, { join: "bevel" }))).toBeCloseTo(120 * 120 - 4 * 50, -1)
    expect(pathArea(offsetPath(s, -10))).toBeCloseTo(80 * 80, -1)
    expect(offsetPath(s, -60)).toBe("")
  })

  it("outlines an open stroke into a fillable shape with its caps", () => {
    expect(pathArea(offsetPath("M0 0H100", 5, { cap: "square" }))).toBeCloseTo(1100, -1)
    expect(pathArea(offsetPath("M0 0H100", 5))).toBeCloseTo(1000 + Math.PI * 25, -1)
    const rim = combinePaths("subtract", [
      offsetPath(square(0, 0, 100), 5, { join: "miter" }),
      offsetPath(square(0, 0, 100), -5),
    ])
    expect(pathArea(rim)).toBeCloseTo(110 * 110 - 90 * 90, -1)
    expect(pathArea(offsetPath("M0 0H100", 5, { cap: "butt" }))).toBeCloseTo(1000, -1)
  })

  it("outlines a curved stroke without slivers at the joints", () => {
    const outline = offsetPath("M50 200C120 60 180 340 250 200S330 120 360 220", 18)
    expect(pathIslands(outline)).toHaveLength(1)
    const [ring] = subpathsOf(pathSegments(outline), 0.01)
    const points = ring!.points
    const reversals = points.filter((b, i) => {
      const a = points[(i + points.length - 1) % points.length]!
      const c = points[(i + 1) % points.length]!
      const turn = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)
      return turn < -0.9 * Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y)
    })
    expect(reversals).toEqual([])
  })

  it("outlines a wide stroke along a rough coast in little work", () => {
    const spots = Array.from({ length: 120 }, (_, i) => {
      const [turn, reach] = [(i * Math.PI) / 60, 330 + 26 * Math.sin(i * 2.4)]
      return { x: 600 + 1.6 * reach * Math.cos(turn), y: 400 + reach * Math.sin(turn) }
    })
    const spot = (i: number) => spots[(i + 120) % 120]!
    const lean = (i: number, k: number) =>
      `${spot(i).x + ((spot(i + 1).x - spot(i - 1).x) * k) / 6} ${spot(i).y + ((spot(i + 1).y - spot(i - 1).y) * k) / 6}`
    const curves = spots.map((_, i) => `C${lean(i, 1)} ${lean(i + 1, -1)} ${spot(i + 1).x} ${spot(i + 1).y}`)
    const coast = `M${spot(0).x} ${spot(0).y}${curves.join("")}`
    let work = 0
    const outline = offsetPath(coast, 60, { tolerance: 0.6, ribbons: true, spend: (more) => void (work += more) })
    expect(work).toBeLessThan(400_000_000)
    const rings = subpathsOf(pathSegments(outline), 0.1).map((s) => s.points)
    expect(windingAt(rings, { x: 600 + 1.6 * 330, y: 400 })).not.toBe(0)
    expect(windingAt(rings, { x: 600, y: 400 })).toBe(0)
  })

  it("outlines the same shape from ribbons as from single pieces, whatever the joins", () => {
    const wave = "M0 0C40 -60 80 60 120 0S200 60 240 0L300 90C250 160 220 60 160 120S40 90 0 160"
    for (const join of ["round", "miter", "bevel"] as const)
      for (const half of [2, 9, 40]) {
        const [plain, ribbon] = [false, true].map((ribbons) =>
          offsetPath(wave, half, { join, tolerance: 0.02, ribbons }),
        )
        const apart = pathArea(combinePaths("exclude", [plain!, ribbon!], 0.002))
        expect(apart / pathArea(plain!), `${join} ${String(half)}`).toBeLessThan(0.01)
      }
  })

  it("ends a wide curve square to the curve itself, not to its first flat piece", () => {
    const arc = "M100 0A100 60 0 0 1 0 60"
    const wide = (cap: "butt" | "square") =>
      subpathsOf(pathSegments(offsetPath(arc, 20, { cap, tolerance: 0.5, ribbons: true })), 0.1).flatMap(
        (s) => s.points,
      )
    const [butt, square] = [wide("butt"), wide("square")]
    expect(Math.min(...butt.map(({ x }) => x))).toBeCloseTo(0, 1)
    expect(Math.min(...butt.map(({ y }) => y))).toBeCloseTo(0, 1)
    expect(Math.min(...square.map(({ x }) => x))).toBeCloseTo(-20, 1)
    expect(Math.min(...square.map(({ y }) => y))).toBeCloseTo(-20, 1)
  })

  it("outlines a stroke far shorter than its width as a full dot", () => {
    const dot = (d: string, half: number) => subpathsOf(pathSegments(offsetPath(d, half)), 1e-3).map((s) => s.points)
    expect(windingAt(dot("M0 0L0 2.2569870805622116e-7L0 0L0 5e-324", 1.1284934287603332), { x: 0, y: 0 })).not.toBe(0)
    const slits = [
      ["M0 0L5e-324 0L0 4.919253543400616e-7", 2.5096262828003963, 0],
      ["M0 1.0743015371739162e-7L5e-324 0L0 0L0 0", 1.0743014301504024, 0.12789299047619046],
      ["M0 0.0000012870947156962131L0 0L0 5e-324L3.09784e-319 0", 8.514525127255782, 0.5228222289473684],
    ] as const
    for (const [d, width, x] of slits) expect(windingAt(dot(d, width / 2), { x, y: 0 }), d).not.toBe(0)
    const tiny = "M0 0L5e-324 0L0 1e-323L5.0000002305150566e-8 1.2500556192604509e-14"
    expect(windingAt(dot(tiny, 0.5), { x: 0, y: 2e-8 })).not.toBe(0)
    expect(pathArea(offsetPath(tiny, 0.5))).toBeCloseTo(Math.PI / 4, 2)
  })
})

describe("clipPath", () => {
  it("keeps a fill inside or outside an outline", () => {
    expect(pathArea(clipPath(square(0, 0, 10), square(5, 0, 10)))).toBeCloseTo(50)
    expect(pathArea(clipPath(square(0, 0, 10), square(5, 0, 10), { keep: "outside" }))).toBeCloseTo(50)
  })

  it("cuts open lines at the outline and keeps them open", () => {
    const lines = clipPath("M-10 5H30M-10 8H30", square(0, 0, 10), { lines: true })
    const segments = pathSegments(lines)
    expect(segments.some((s) => s.kind === "close")).toBe(false)
    const xs = segments.flatMap((s) => (s.kind === "close" ? [] : [Math.round(s.to.x)]))
    expect(xs).toEqual([0, 10, 0, 10])
    const outside = pathSegments(clipPath("M-10 5H30", square(0, 0, 10), { keep: "outside", lines: true }))
    expect(outside.filter((s) => s.kind === "move")).toHaveLength(2)
  })
})

describe("simplifyPath", () => {
  it("drops points within the tolerance and keeps corners", () => {
    const wobble =
      "M0 0" + Array.from({ length: 50 }, (_, i) => `L${i * 2 + 2} ${(i % 2) * 0.01}`).join("") + "L100 100"
    const simple = simplifyPath(wobble, 0.1)
    expect(pathSegments(simple).length).toBeLessThan(6)
    expect(simple.length).toBeLessThan(wobble.length / 5)
    expect(pathArea(simplifyPath(square(0, 0, 10), 0.1))).toBeCloseTo(100)
  })
})

describe("offsetPath at a coarse tolerance", () => {
  it("keeps a torso outline when it grows it at a coarse tolerance", () => {
    const torso =
      "M0.27594 -4.93835L0.24323 -4.81415L0.26131 -4.60262L0.19694 -4.30063L0.20384 -4.15713L0.19214 -3.61592L0.31394 -3.08127L-0.32941 -3.06196L-0.25369 -3.5885L-0.29841 -4.11091L-0.30005 -4.28709L-0.37018 -4.57147C-0.39114 -4.69192 -0.35357 -4.76687 -0.44874 -4.85212C-0.26222 -4.88685 -0.2319 -5.06352 -0.10833 -5.08514C0.04694 -5.1123 0.12602 -4.93828 0.27594 -4.93835Z"
    expect(offsetPath(torso, 0.09, { tolerance: 0.012 })).not.toBe("")
  })
})

describe("the work a caller can count", () => {
  const chords = (count: number, reach: number) => {
    const spot = (i: number) =>
      `${(reach * (1 + Math.cos(i * 2.6))).toFixed(1)} ${(reach * (1 + Math.sin(i * 2.6))).toFixed(1)}`
    return `M${spot(0)}${Array.from({ length: count }, (_, i) => `L${spot(i + 1)}`).join("")}`
  }
  const counted = (run: (spend: (work: number) => void) => unknown) => {
    let work = 0
    run((more) => void (work += more))
    return work
  }
  const box = square(0, 0, 1_000)

  it.each([
    ["clipPath", (d: string, spend: (work: number) => void) => clipPath(`${d}Z`, box, { spend })],
    ["offsetPath", (d: string, spend: (work: number) => void) => offsetPath(d, 9, { tolerance: 0.6, spend })],
    ["combinePaths", (d: string, spend: (work: number) => void) => combinePaths("union", [`${d}Z`, box], 0.1, spend)],
  ])("grows with the crossings, not with the points, in %s", (_, run) => {
    const [few, many] = [30, 120].map((lines) => counted((spend) => run(chords(lines, 500), spend)))
    expect(many! / few!).toBeGreaterThan(8)
  })

  it("stops in the middle when the caller has had enough", () => {
    let work = 0
    const most = 1_000_000
    const spend = (more: number) => {
      work += more
      if (work > most) throw new Error("Enough.")
    }
    expect(() => clipPath(`${chords(2_000, 500)}Z`, box, { spend })).toThrow("Enough.")
    expect(work).toBeLessThan(5 * most)
  })
})
