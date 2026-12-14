import { describe, expect, it } from "vitest"

import { meshBudget, trianglesOf } from "./studio-geometry.js"

type Shape = Readonly<Record<string, unknown>>
type P = readonly [number, number, number]
type Q = readonly [number, number]

const pitch = 15.875
const radiusOf = (teeth: number) => (pitch * teeth) / (2 * Math.PI)
const pitchRadius = (teeth: number) => pitch / (2 * Math.sin(Math.PI / teeth))
const drive = {
  kind: "chain",
  pitch,
  circles: [
    [0, 0, radiusOf(15)],
    [400, 0, radiusOf(42)],
  ],
}
const sprocket = (teeth: number, more: Shape = {}) => ({ kind: "gear", form: "sprocket", pitch, teeth, ...more })

function corners(shape: Shape): readonly P[] {
  const data = trianglesOf(shape, meshBudget.triangles)
  return Array.from({ length: data.length / meshBudget.vertex }, (_, at) => {
    const o = at * meshBudget.vertex
    return [data[o]!, data[o + 1]!, data[o + 2]!] as const
  })
}

function pins(shape: Shape): readonly Q[] {
  const points = corners(shape)
  const top = Math.max(...points.map(([, , z]) => z))
  const groups: Q[][] = []
  for (const [x, y, z] of points) {
    if (z < top - 1e-6) continue
    const near = groups.find((group) => Math.hypot(group[0]![0] - x, group[0]![1] - y) < pitch / 2)
    if (near) near.push([x, y])
    else groups.push([[x, y]])
  }
  return groups.map((group) => {
    const unique = [...new Map(group.map((p) => [p.map((v) => v.toFixed(4)).join(), p])).values()]
    return [
      unique.reduce((sum, [x]) => sum + x, 0) / unique.length,
      unique.reduce((sum, [, y]) => sum + y, 0) / unique.length,
    ] as const
  })
}

const offGap = (pin: Q, centre: Q, teeth: number) => {
  const angle = Math.atan2(pin[1] - centre[1], pin[0] - centre[0])
  const step = (2 * Math.PI) / teeth
  const rest = ((angle % step) + step) % step
  return Math.min(rest, step - rest) / step
}

const seatedOn = (all: readonly Q[], centre: Q, radius: number) =>
  all.filter(([x, y]) => Math.abs(Math.hypot(x - centre[0], y - centre[1]) - radius) < pitch * 0.03)

describe("sprocket and chain", () => {
  it.each([
    ["in order", drive.circles],
    ["listed clockwise", [...drive.circles].reverse()],
  ])("seats every pin on each sprocket circle in a tooth gap when no phase is given, circles %s", (_, circles) => {
    const all = pins({ ...drive, circles })
    const front = seatedOn(all, [0, 0], radiusOf(15))
    const rear = seatedOn(all, [400, 0], radiusOf(42))
    expect(front.length).toBeGreaterThan(5)
    expect(rear.length).toBeGreaterThan(18)
    expect(Math.max(...front.map((pin) => offGap(pin, [0, 0], 15)))).toBeLessThan(0.01)
    expect(Math.max(...rear.map((pin) => offGap(pin, [400, 0], 42)))).toBeLessThan(0.01)
  })

  it("keeps links within a few percent of one pitch when it seats them", () => {
    const all = pins(drive)
    const ordered = [...all].sort((a, b) => a[0] - b[0])
    const spans = all.map((pin) => {
      const others = ordered.filter((other) => other !== pin)
      return Math.min(...others.map(([x, y]) => Math.hypot(x - pin[0], y - pin[1])))
    })
    expect(Math.min(...spans)).toBeGreaterThan(pitch * 0.95)
    expect(Math.max(...spans)).toBeLessThan(pitch * 1.05)
  })

  it("keeps every pin off the sprocket teeth where the chain leaves and meets each sprocket", () => {
    const all = pins(drive)
    const inside = all.filter(
      ([x, y]) => Math.hypot(x, y) < pitchRadius(15) - 0.01 || Math.hypot(x - 400, y) < pitchRadius(42) - 0.01,
    )
    expect(inside).toEqual([])
  })

  it("gives a seated roller chain an even number of links so its inner and outer plates alternate", () => {
    for (const centre of [110, 120, 400, 401, 402]) {
      const shape = {
        kind: "chain",
        pitch,
        circles: [
          [0, 0, radiusOf(11)],
          [centre, 0, radiusOf(17)],
        ],
      }
      expect(pins(shape).length % 2).toBe(0)
    }
  })

  it("lays links along a circle too small for a six-tooth sprocket as it always has", () => {
    const small = {
      ...drive,
      circles: [
        [0, 0, radiusOf(4)],
        [200, 0, radiusOf(30)],
      ],
    }
    expect(pins(small)).toEqual(pins({ ...small, phase: 0 }))
  })

  it("lets an explicit phase place the links along the path instead", () => {
    const given = pins({ ...drive, phase: 0 })
    const front = seatedOn(given, [0, 0], radiusOf(15))
    expect(Math.max(...front.map((pin) => offGap(pin, [0, 0], 15)))).toBeGreaterThan(0.05)
  })

  it("cuts a roller seat at each gap that the chain's own rollers fill", () => {
    for (const teeth of [9, 15, 42]) {
      const rp = pitchRadius(teeth)
      const roller = (pitch * 0.625) / 2
      const points = corners(sprocket(teeth))
      for (let gap = 0; gap < teeth; gap++) {
        const angle = (2 * Math.PI * gap) / teeth
        const seat: Q = [rp * Math.cos(angle), rp * Math.sin(angle)]
        const least = Math.min(...points.map(([x, y]) => Math.hypot(x - seat[0], y - seat[1])))
        expect(least).toBeGreaterThan(roller * 0.99)
        expect(least).toBeLessThan(roller * 1.05)
      }
      const reach = Math.max(...points.map(([x, y]) => Math.hypot(x, y)))
      expect(reach).toBeCloseTo((pitch * (0.6 + 1 / Math.tan(Math.PI / teeth))) / 2, 1)
    }
  })

  it("draws one tooth tip between each pair of gaps", () => {
    const points = corners(sprocket(15))
    const reach = Math.max(...points.map(([x, y]) => Math.hypot(x, y)))
    const tips = new Set(
      points
        .filter(([x, y]) => Math.hypot(x, y) > reach - 0.01)
        .map(([x, y]) => Math.floor((Math.atan2(y, x) / (2 * Math.PI)) * 15 + 15) % 15),
    )
    expect(tips.size).toBe(15)
    const z = points.map(([, , depth]) => depth)
    expect(Math.max(...z) - Math.min(...z)).toBeCloseTo(pitch * 0.45, 6)
  })

  it("sizes the seat from a given roller diameter and opens a bore", () => {
    const points = corners(sprocket(20, { roller: 12, bore: 15, width: 8 }))
    const rp = pitchRadius(20)
    const least = Math.min(...points.map(([x, y]) => Math.hypot(x - rp, y)))
    expect(least).toBeGreaterThan(6 * 0.99)
    expect(least).toBeLessThan(6 * 1.05)
    expect(Math.min(...points.map(([x, y]) => Math.hypot(x, y)))).toBeCloseTo(15, 6)
  })

  it.each([
    [sprocket(15, { roller: 2 }), "a gear needs roller as a number from 4.77 to 12.7"],
    [sprocket(15, { module: 2 }), "a sprocket gear takes pitch, teeth, width, roller, bore, not module"],
    [sprocket(15, { bore: 40 }), "a sprocket's bore can be at most 29.19, a quarter pitch inside its root"],
    [sprocket(3), "a gear needs teeth as a number from 6 to 200"],
    [{ kind: "gear", form: "sprocket", teeth: 15 }, "a gear needs pitch as a number from"],
    [sprocket(200, { pitch: 80 }), "a sprocket's outside diameter can be at most"],
  ])("refuses %j", (shape, words) => {
    expect(() => corners(shape)).toThrow(words)
  })
})
