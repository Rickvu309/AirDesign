import { Vector3 } from "three"
import { describe, expect, it } from "vitest"
import { bodyOf, facesUs, formOf } from "./body.js"
import { cells, distanceInside, maskOf, outlineOf } from "./distance.js"
import { sidesOf } from "./sides.js"
import { solidMesh, solidMeshes } from "./solid-mesh.js"
import { viewIn } from "./view.js"

const drawn = (inside: (x: number, y: number) => boolean) => {
  const data = new Uint8ClampedArray(cells * cells * 4)
  for (let at = 0; at < cells * cells; at++)
    if (inside((at % cells) - cells / 2, Math.floor(at / cells) - cells / 2)) data.fill(255, at * 4, at * 4 + 4)
  return maskOf({ data })
}

const box = drawn((x, y) => Math.abs(x) < 180 && Math.abs(y) < 110)
const rounded = (wide: number, high: number, corner: number) =>
  drawn((x, y) => {
    const [across, down] = [Math.abs(x) - wide + corner, Math.abs(y) - high + corner]
    return Math.max(across, down) < corner && (Math.min(across, down) < 0 || Math.hypot(across, down) < corner)
  })
const phone = (corner: number) => rounded(110, 226, 220 * corner)
const can = drawn((x, y) => Math.abs(x) < 80 && y > -130 && y < 130 + 16 * Math.sqrt(Math.max(0, 1 - (x / 80) ** 2)))
const tilted = drawn((x, y) => Math.max(Math.abs(x + y * 0.09), Math.abs(y - x * 0.09)) < 170)
const apple = drawn((x, y) => {
  const lobes = [-1, 1].some((side) => Math.hypot(x - side * 50, y * 0.95) < 125)
  return lobes || (Math.abs(x + 4) < 7 && y < 0 && y > -170)
})
const bag = drawn((x, y) => Math.abs(y) < 200 && x > -120 && x < (y < -60 ? 68 : 140))
const mug = drawn((x, y) => Math.abs(x) < 90 && Math.abs(y) < 110 && !(Math.hypot(x - 60, y) < 24))
const boot = drawn((x, y) => Math.abs(x) < 200 && y < 100 && y > (x < 0 ? -100 : 20))
const fruit = drawn((x, y) => Math.hypot(x, y * 1.05) < 180)
const roller = drawn((x, y) => (y < -110 ? Math.abs(x) < 180 && y > -200 : Math.abs(x) < 35 && y < 220))
const goblet = drawn((x, y) =>
  y < -20 ? y > -200 && Math.abs(x) < 130 * Math.sqrt(1 - ((y + 200) / 185) ** 2) : Math.abs(x) < 14 && y < 220,
)
const bottle = drawn((x, y) =>
  y < -90 ? Math.abs(x) < 30 && y > -230 : Math.abs(x) < 90 && y < 200 + 14 * Math.sqrt(Math.max(0, 1 - (x / 90) ** 2)),
)

describe("the form of a product", () => {
  it.each([
    { thing: "a box", mask: box, form: "flat" },
    { thing: "a phone", mask: phone(0.08), form: "flat" },
    { thing: "a phone with rounder corners", mask: phone(0.16), form: "flat" },
    { thing: "a phone with very round corners", mask: phone(0.3), form: "flat" },
    { thing: "a square box", mask: rounded(180, 180, 1), form: "flat" },
    { thing: "a square box with round corners", mask: rounded(180, 180, 80), form: "flat" },
    { thing: "a can", mask: can, form: "turned" },
    { thing: "a thing with a hole", mask: mug, form: "flat" },
    { thing: "a round fruit", mask: fruit, form: "soft" },
    { thing: "an apple", mask: apple, form: "soft" },
    { thing: "a lemon", mask: drawn((x, y) => Math.hypot(x, y * 1.45) < 190), form: "soft" },
    { thing: "a tilted square box", mask: tilted, form: "flat" },
    { thing: "a bottle", mask: bottle, form: "turned" },
    { thing: "a glass on a stem", mask: goblet, form: "turned" },
    { thing: "a tool with a bar across its handle", mask: roller, form: "flat" },
  ])("is $form for $thing", ({ mask, form }) => {
    expect(formOf(mask)).toBe(form)
  })

  const bodyFor = (mask: Uint8Array, thick = 0.4) =>
    bodyOf({ mask, inside: distanceInside(mask), thick }, formOf(mask), () => 0)
  const middle = (cells / 2) * cells + cells / 2

  it("keeps a flat front flat, with a real side", () => {
    const { height, rim } = bodyFor(box, 0.2)
    expect(height[middle]).toBeCloseTo(0.2, 3)
    expect(height[middle + 150]).toBeCloseTo(height[middle]!, 3)
    expect(rim[middle + 178]).toBeGreaterThan(0.15)
  })

  it("lets the back of a thing seen at an angle curve away, and keeps a box a box", () => {
    expect(facesUs(boot)).toBe(false)
    expect(facesUs(box)).toBe(true)
    const edge = middle + 60 * cells - 198
    const { rim, back } = bodyFor(boot, 0.2)
    expect(rim[edge]).toBeGreaterThan(0.15)
    expect(back.rim[edge]).toBeLessThan(0)
    const straight = bodyFor(box, 0.2)
    expect(straight.back.rim).toEqual(straight.rim)
  })

  it("makes a bottle as deep as it is wide, row by row", () => {
    const { height } = bodyFor(bottle)
    const [belly, neck] = [height[middle]!, height[middle - 160 * cells]!]
    expect(belly).toBeCloseTo((90 * 2) / cells, 1)
    expect(neck).toBeCloseTo((30 * 2) / cells, 1)
  })

  it("says how far the camera may go", () => {
    expect(viewIn(box)).toEqual({ form: "flat", around: 30, above: 25 })
    expect(viewIn(boot)).toEqual({ form: "flat", around: 12, above: 12 })
    expect(viewIn(bag)).toEqual({ form: "flat", around: 12, above: 12 })
    expect(viewIn(bottle)).toEqual({ form: "turned", around: 35, above: 25 })
    expect(viewIn(fruit)).toEqual({ form: "soft", around: 40, above: 40 })
  })

  it.each([
    { thing: "a box", mask: box },
    { thing: "a thing with a hole", mask: mug },
    { thing: "a boot", mask: boot },
    { thing: "a bottle", mask: bottle },
    { thing: "a round fruit", mask: fruit },
  ])("closes $thing, with every side facing out", ({ mask }) => {
    const inside = distanceInside(mask)
    const form = formOf(mask)
    const { height, rim, back, rows } = bodyFor(mask)
    const shape = { height, back, outline: outlineOf(mask, inside), rim, ...(form === "turned" && { rows }) }
    const mesh = solidMesh(shape, 4)
    const place = mesh.getAttribute("position")
    const corner = (at: number) =>
      [place.getX(at), place.getY(at), place.getZ(at)].map((value) => value.toFixed(5)).join(" ")
    const ways = new Map<string, number>()
    const index = mesh.getIndex()!
    let volume = 0
    for (let at = 0; at < index.count; at += 3) {
      const [a, b, c] = [0, 1, 2].map((side) => new Vector3().fromBufferAttribute(place, index.getX(at + side)))
      volume += a!.dot(b!.cross(c!)) / 6
      for (let side = 0; side < 3; side++) {
        const [from, to] = [corner(index.getX(at + side)), corner(index.getX(at + ((side + 1) % 3)))]
        if (from === to) continue
        const [key, way] = from < to ? [`${from}|${to}`, 1] : [`${to}|${from}`, -1]
        ways.set(key, (ways.get(key) ?? 0) + way)
      }
    }
    expect([...ways.values()].filter((way) => way !== 0)).toHaveLength(0)
    expect(volume).toBeGreaterThan(0.05)
  })

  it("keeps the far copies of a thing light, and whole", () => {
    const { height, rim, back } = bodyFor(boot)
    const levels = solidMeshes({ height, rim, back, outline: outlineOf(boot, distanceInside(boot)) })
    const most = [12000, 5000, 5000, 2500, 2500, 2500]
    expect(levels).toHaveLength(most.length + 1)
    for (const [at, mesh] of levels.slice(1).entries())
      expect(mesh.getIndex()!.count / 3).toBeLessThanOrEqual(most[at]!)
  })
})

describe("the sides of a product", () => {
  const painted = (edge: number, inner: number) => {
    const inside = distanceInside(box)
    const data = new Uint8ClampedArray(cells * cells * 4)
    for (let at = 0; at < inside.length; at++) data.fill(inside[at]! < 4 ? edge : inner, at * 4, at * 4 + 3)
    return { data }
  }
  const besideRim = ((cells / 2 / 8) * 64 + Math.floor((cells / 2 - 170) / 8)) * 4

  it("take their color from just inside the edge, and follow a video", () => {
    const { texture, follow } = sidesOf(distanceInside(box), "flat")
    follow(painted(255, 0))
    expect(texture.image.data![besideRim]).toBeCloseTo(0, 2)
    follow(painted(0, 255))
    expect(texture.image.data![besideRim]).toBeCloseTo(1, 2)
  })
})
