import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import type { Segment } from "./vector-path.js"
import { readTone, toneLayers } from "./vector-tone.js"

const square = doom.pathSegments("M0 0H200V200H0Z")
const tone = { kind: "focus", center: [100, 100], radius: 40, count: 24, width: 6 }

async function rays(d: readonly Segment[], raw: unknown) {
  const layers = await toneLayers(d, readTone(raw)!)
  return layers!.flatMap((layer) => {
    const points: doom.Point[][] = []
    for (const s of doom.pathSegments(layer.d))
      if (s.kind === "move") points.push([s.to])
      else if (s.kind !== "close") points.at(-1)!.push(s.to)
    return points.map((ray) =>
      ray.map(({ x, y }) => ({ x: layer.box.x + x * layer.box.w, y: layer.box.y + y * layer.box.h })),
    )
  })
}

const from = (p: doom.Point) => Math.hypot(p.x - 100, p.y - 100)

it("reads focus strictly and refuses unknown keys or bad numbers", () => {
  expect(readTone({ ...tone, angle: 15 })).toMatchObject({ kind: "focus", center: { x: 100, y: 100 }, angle: 15 })
  expect(readTone(tone)).toMatchObject({ angle: 0 })
  for (const bad of [
    { pitch: 4 },
    { center: [1] },
    { center: [1, "2"] },
    { radius: 0 },
    { width: -1 },
    { count: 2.5 },
    { count: 0 },
    { count: 1e9 },
    { angle: Infinity },
  ])
    expect(readTone({ ...tone, ...bad })).toBeUndefined()
})

it("points tapered rays at the center, leaves the clear radius empty and repeats exactly", async () => {
  const marks = await rays(square, tone)
  expect(marks).toHaveLength(24)
  expect(await rays(square, tone)).toEqual(marks)
  const tips = new Set<number>()
  for (const ray of marks) {
    const near = ray.reduce((a, b) => (from(a) < from(b) ? a : b))
    expect(from(near)).toBeGreaterThanOrEqual(40 - 1e-6)
    tips.add(Math.round(from(near)))
    const far = ray.filter((p) => from(p) > from(near) + 1)
    const mid = { x: (far[0]!.x + far.at(-1)!.x) / 2, y: (far[0]!.y + far.at(-1)!.y) / 2 }
    const toward = Math.abs((mid.x - 100) * (near.y - 100) - (mid.y - 100) * (near.x - 100))
    expect(toward / (from(mid) * from(near))).toBeLessThan(1e-4)
    const thick = Math.hypot(far[0]!.x - far.at(-1)!.x, far[0]!.y - far.at(-1)!.y)
    expect(thick).toBeLessThanOrEqual(6 + 1e-6)
    expect(ray.length === 3 || thick > 0).toBe(true)
    for (const p of ray) expect(Math.max(Math.abs(p.x - 100), Math.abs(p.y - 100))).toBeLessThanOrEqual(100 + 1e-6)
  }
  expect(tips.size).toBeGreaterThan(5)
})

it("keeps rays out of a reverse-wound hole and inside a curved outline", async () => {
  const holed = doom.pathSegments("M0 0H200V200H0Z M150 80V120H190V80Z")
  for (const ray of await rays(holed, { ...tone, count: 72 }))
    for (const p of ray) expect(p.x > 150 + 1e-6 && p.x < 190 - 1e-6 && p.y > 80 + 1e-6 && p.y < 120 - 1e-6).toBe(false)
  const disc = doom.pathSegments(
    "M100 0C155 0 200 45 200 100C200 155 155 200 100 200C45 200 0 155 0 100C0 45 45 0 100 0Z",
  )
  for (const ray of await rays(disc, tone)) for (const p of ray) expect(from(p)).toBeLessThanOrEqual(100 + 0.1)
})

it("refuses open outlines and work past the mark budget", async () => {
  expect(await toneLayers(doom.pathSegments("M0 0H200V200"), readTone(tone)!)).toBeUndefined()
  const rings = doom.pathSegments("M0 0H200V200H0Z M20 20V180H180V20Z M60 60H140V140H60Z M80 80V120H120V80Z")
  expect(await toneLayers(rings, readTone({ ...tone, radius: 10, count: 6000, width: 0.01 })!)).toBeUndefined()
  expect(await toneLayers(rings, readTone({ ...tone, radius: 10, count: 4000, width: 0.01 })!)).not.toHaveLength(0)
})
