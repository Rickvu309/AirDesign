import { pathSegments } from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"
import { readTone, toneLayers } from "./vector-tone.js"

const effects = ["burst", "flash", "gloom", "sparkle", "shock"]
const panel = "M0 0H240V200H0Z"
const settings = { center: [120, 100], radius: 42, count: 24, width: 9 }

it.each(effects)("draws a bounded, repeatable %s tone", async (kind) => {
  const { draw } = await canvas()
  const tone = { kind, ...settings }
  const layers = await draw([{ d: panel, tone }])
  expect(layers.length).toBeGreaterThan(0)
  expect(layers.length).toBeLessThan(6)
  const curve = pathSegments(panel)
  const pass = await toneLayers(curve, readTone(tone)!)
  expect(await toneLayers(curve, readTone(tone)!)).toEqual(pass)
  for (const { box } of pass!) {
    expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(-1e-6)
    expect(Math.max(box.x + box.w - 240, box.y + box.h - 200)).toBeLessThanOrEqual(1e-6)
  }
  for (const patch of [{ width: 0 }, { count: 10001 }, { count: 1.5 }, { center: [1] }, { radius: -1 }, { pitch: 1 }]) {
    expect(readTone({ ...tone, ...patch })).toBeUndefined()
  }
  expect(await toneLayers(pathSegments("M0 0H10V10"), readTone(tone)!)).toBeUndefined()
})

it("leaves room for the subject and keeps the flash dark at the corners", async () => {
  const layers = await toneLayers(pathSegments(panel), readTone({ ...settings, kind: "flash" })!)
  const points = layers!.flatMap(({ box, d }) =>
    pathSegments(d).flatMap((s) =>
      s.kind === "close" ? [] : [{ x: box.x + s.to.x * box.w, y: box.y + s.to.y * box.h }],
    ),
  )
  expect(Math.min(...points.map(({ x, y }) => Math.hypot(x - 120, y - 100)))).toBeGreaterThanOrEqual(
    settings.radius - 0.01,
  )
  for (const x of [0, 240])
    for (const y of [0, 200]) expect(points.some((p) => Math.hypot(x - p.x, y - p.y) < 0.01)).toBe(true)
})

it("counts split hanging strokes toward the mark limit", async () => {
  const layers = await toneLayers(
    pathSegments("M0 0H240V20H0Z M0 30H240V50H0Z"),
    readTone({ ...settings, kind: "gloom", width: 0.1, count: 5001 })!,
  )
  expect(layers).toBeUndefined()
})

it("names the radius that leaves room for marks when a clear center covers the outline", async () => {
  const { run } = await canvas()
  const result = await run(
    "draw({parent,paths:[{d:'M0 0H384V237H0Z',fill:'text',tone:{kind:'flash',center:[192,108],radius:230,count:96,width:4}}]})",
  )
  expect(result.fields).toMatchObject({
    ok: false,
    field: "paths[0].tone",
    note: expect.stringContaining(
      "No marks fit inside the outline: radius 230 reaches past its farthest point, 231 px from center. Give a radius under 115.",
    ),
  })
})
