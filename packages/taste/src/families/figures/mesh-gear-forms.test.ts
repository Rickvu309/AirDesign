import { describe, expect, it } from "vitest"
import { rotation } from "./studio-pose.js"
import { meshBudget, trianglesOf } from "./studio-geometry.js"

type Shape = Readonly<Record<string, unknown>>
type P = readonly [number, number, number]
type Q = readonly [number, number]
type Placed = { readonly shape: Shape; readonly at?: P; readonly rotate?: P }

const build = (shape: Shape) => trianglesOf(shape, meshBudget.triangles)
const degrees = Math.PI / 180

function triangles({ shape, at = [0, 0, 0], rotate = [0, 0, 0] }: Placed): readonly (readonly [P, P, P])[] {
  const data = build(shape)
  const turn = rotation(rotate)
  const out: [P, P, P][] = []
  const v = (k: number): P => {
    const [x, y, z] = turn(data[k]!, data[k + 1]!, data[k + 2]!)
    return [x + at[0], y + at[1], z + at[2]]
  }
  for (let k = 0; k < data.length; k += meshBudget.triangle) out.push([v(k), v(k + 6), v(k + 12)])
  return out
}

const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

function section(part: Placed, normal: P, offset: number, u: P, v: P): readonly (readonly [Q, Q])[] {
  const flat = (p: P): Q => [dot(p, u), dot(p, v)]
  const out: [Q, Q][] = []
  for (const t of triangles(part)) {
    const d = t.map((p) => dot(p, normal) - offset)
    const cut: Q[] = []
    for (let k = 0; k < 3; k++) {
      const a = t[k]!,
        b = t[(k + 1) % 3]!
      const da = d[k]!,
        db = d[(k + 1) % 3]!
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const s = da / (da - db)
        cut.push(flat([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]))
      }
    }
    if (cut.length === 2) out.push([cut[0]!, cut[1]!])
  }
  return out
}

const side = (a: Q, b: Q, c: Q) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

function crossings(one: readonly (readonly [Q, Q])[], other: readonly (readonly [Q, Q])[]) {
  let found = 0
  for (const [a, b] of one)
    for (const [c, d] of other) if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) found++
  return found
}

const near = (cut: readonly (readonly [Q, Q])[], centre: Q, reach: number) =>
  cut.filter(([a]) => Math.hypot(a[0] - centre[0], a[1] - centre[1]) < reach)

const flatCut = (part: Placed) => section(part, [0, 0, 1], 0.01, [1, 0, 0], [0, 1, 0])

const spur = (teeth: number) => ({ kind: "gear", module: 2, teeth, width: 10 })

describe("bevel, internal and rack gears", () => {
  const sun: Placed = { shape: spur(12), rotate: [0, 0, 15] }
  const ring: Placed = { shape: { kind: "gear", form: "internal", module: 2, teeth: 48, width: 10, outside: 56 } }
  const planet = (turn: number, extra = 0): Placed => ({
    shape: spur(18),
    at: [30 * Math.cos(turn * degrees), 30 * Math.sin(turn * degrees), 0],
    rotate: [0, 0, turn + extra],
  })

  it("meshes a planetary set of sun, three planets and a ring without overlap", () => {
    const sunCut = flatCut(sun)
    const ringCut = flatCut(ring)
    for (const turn of [0, 120, 240]) {
      const planetCut = flatCut(planet(turn))
      const contact = (r: number): Q => [r * Math.cos(turn * degrees), r * Math.sin(turn * degrees)]
      expect(near(planetCut, contact(12), 8).length).toBeGreaterThan(20)
      expect(crossings(near(planetCut, contact(12), 8), near(sunCut, contact(12), 8))).toBe(0)
      expect(near(ringCut, contact(48), 8).length).toBeGreaterThan(20)
      expect(crossings(near(planetCut, contact(48), 8), near(ringCut, contact(48), 8))).toBe(0)
    }
    const deepest = Math.max(
      ...flatCut(planet(0))
        .flat()
        .map(([x, y]) => Math.hypot(x, y)),
    )
    const ringTip = Math.min(...ringCut.flat().map(([x, y]) => Math.hypot(x, y)))
    expect(deepest).toBeGreaterThan(ringTip + 1.5)
    const wrong = flatCut(planet(0, 10))
    expect(crossings(near(wrong, [48, 0], 8), near(ringCut, [48, 0], 8))).toBeGreaterThan(0)
  })

  it("meshes a bevel pair at 90 degrees along its whole face", () => {
    const cone = Math.atan2(16, 24) / degrees
    const pinion = (turn: number): Placed => ({
      shape: { kind: "gear", form: "bevel", module: 2, teeth: 16, width: 8, cone, bore: 3 },
      rotate: [0, 0, turn],
    })
    const wheel: Placed = {
      shape: { kind: "gear", form: "bevel", module: 2, teeth: 24, width: 8, cone: 90 - cone, bore: 5 },
      rotate: [0, 90, 0],
    }
    const reach = 16 / Math.sin(cone * degrees)
    const along: P = [-Math.sin(cone * degrees), 0, -Math.cos(cone * degrees)]
    const across: P = [Math.cos(cone * degrees), 0, -Math.sin(cone * degrees)]
    for (const s of [reach - 0.5, reach - 4, reach - 7.5]) {
      const cut = (part: Placed) => near(section(part, along, s, [0, 1, 0], across), [0, 0], 3)
      const mine = cut(pinion(180 / 16))
      const theirs = cut(wheel)
      expect(mine.length).toBeGreaterThan(10)
      expect(theirs.length).toBeGreaterThan(10)
      expect(crossings(mine, theirs)).toBe(0)
      expect(crossings(cut(pinion(0)), theirs)).toBeGreaterThan(0)
    }
  })

  it("meshes a rack under a gear turned a quarter", () => {
    const rack: Placed = { shape: { kind: "gear", form: "rack", module: 2, teeth: 10, width: 10 } }
    const gear = (turn: number): Placed => ({ shape: spur(20), at: [0, 20, 0], rotate: [0, 0, turn] })
    const rackCut = near(flatCut(rack), [0, 0], 10)
    expect(rackCut.length).toBeGreaterThan(10)
    expect(crossings(near(flatCut(gear(-90)), [0, 0], 10), rackCut)).toBe(0)
    expect(crossings(near(flatCut(gear(-90 + 9)), [0, 0], 10), rackCut)).toBeGreaterThan(0)
    const xs = flatCut(rack)
      .flat()
      .map(([x]) => x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(10 * 2 * Math.PI, 6)
  })

  it.each([
    { kind: "gear", form: "internal", module: 2, teeth: 48, width: 10, outside: 56 },
    { kind: "gear", form: "internal", module: 1, teeth: 24, width: 6, pressure: 25 },
    { kind: "gear", form: "bevel", module: 2, teeth: 16, width: 8, cone: 33.7, bore: 3 },
    { kind: "gear", form: "bevel", module: 1.5, teeth: 41, width: 10, cone: 75 },
    { kind: "gear", form: "rack", module: 2, teeth: 10, width: 10 },
    { kind: "gear", form: "spur", module: 2, teeth: 20, width: 6, bore: 5, hub: [20, 5] },
  ])("closes the surface of the $form gear of $teeth teeth", (shape) => {
    const key = (p: P) => p.map((v) => (Math.round(v * 1e6) / 1e6 || 0).toFixed(6)).join(",")
    const edges = new Map<string, number>()
    for (const t of triangles({ shape }))
      for (let k = 0; k < 3; k++) {
        const a = key(t[k]!)
        const b = key(t[(k + 1) % 3]!)
        if (a === b) continue
        const edge = a < b ? `${a}|${b}` : `${b}|${a}`
        edges.set(edge, (edges.get(edge) ?? 0) + (a < b ? 1 : -1))
      }
    expect([...edges.values()].filter((v) => v !== 0).length).toBe(0)
  })

  it("keeps the largest of each form inside a share of the triangle budget", () => {
    for (const shape of [
      { kind: "gear", form: "internal", module: 1, teeth: 200, width: 20 },
      { kind: "gear", form: "bevel", module: 1, teeth: 200, width: 20, cone: 60 },
      { kind: "gear", form: "rack", module: 1, teeth: 200, width: 20 },
    ])
      expect(build(shape).length / meshBudget.triangle).toBeLessThan(meshBudget.triangles / 2)
  })

  it("refuses a field a form does not take and names the fix", () => {
    const refused = (shape: Shape) => () => build({ kind: "gear", module: 2, teeth: 20, width: 6, ...shape })
    expect(refused({ form: "worm" })).toThrow(/form as one of "spur", "bevel", "internal", "rack"/)
    expect(refused({ form: "bevel" })).toThrow(/cone as a number from 5 to 85/)
    expect(refused({ form: "bevel", cone: 45, helix: 10 })).toThrow(/bevel gear takes .* not helix/)
    expect(refused({ form: "bevel", cone: 45, width: 30 })).toThrow(/bevel gear's width can be at most 9.4/)
    expect(refused({ form: "internal", bore: 5 })).toThrow(/internal gear takes .*outside.* not bore/)
    expect(refused({ form: "internal", helix: 10 })).toThrow(/internal gear takes .* not helix/)
    expect(refused({ form: "internal", outside: 21 })).toThrow(/outside as a number from 24.5/)
    expect(refused({ form: "internal", teeth: 12 })).toThrow(/teeth as a number from 20 to 200/)
    expect(refused({ form: "rack", hub: [10, 4] })).toThrow(/rack gear takes .* not hub/)
    expect(refused({ cone: 30 })).toThrow(/spur gear takes .* not cone/)
  })
})
