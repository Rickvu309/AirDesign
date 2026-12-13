import { pathSegments, propOf } from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"
import { readTone, toneLayers } from "./vector-tone.js"

const marks = [
  "sweat",
  "vein",
  "blush",
  "heart",
  "note",
  "steam",
  "zzz",
  "exclaim",
  "question",
  "tears",
  "sparkle",
  "spiral",
]
const effects = ["burst", "flash", "gloom", "sparkle", "shock"]
const panel = "M0 0H240V200H0Z"
const settings = { center: [120, 100], radius: 42, count: 24, width: 9 }

it("draws each reaction in editable ink over a paper edge", async () => {
  const { draw } = await canvas()
  const layers = await draw(
    marks.map((kind, i) => ({
      mark: { kind, at: [40 + i * 80, 80], size: 64, turn: -12 },
      fill: "accent1",
      name: kind,
    })),
  )
  for (const kind of marks) {
    const pair = layers.filter((layer) => layer.name === kind)
    expect(pair).toHaveLength(2)
    expect(pair[0]).toMatchObject({ geometry: { kind: "path" }, strokes: [{ kind: "solid" }] })
    expect(pair[1]).toMatchObject({ geometry: { kind: "path" }, fills: [{ kind: "solid" }] })
    expect(propOf(pair[0], "fills")).not.toEqual(propOf(pair[1], "fills"))
  }
})

it("rotates and fits a mark around its center in drawing coordinates", async () => {
  const { draw } = await canvas()
  const mark = { kind: "blush", at: [50, 50], size: 60 }
  const [, upright, , turned] = await draw([{ mark }, { mark: { ...mark, turn: 90 } }], {
    viewBox: [0, 0, 100, 100],
    box: { x: 0, y: 0, w: 200, h: 200 },
  })
  expect(propOf(upright, "box")!.w).toBeGreaterThan(100)
  expect(propOf(turned, "box")!.h).toBeCloseTo(propOf(upright, "box")!.w)
})

it("refuses bad marks and conflicting paths before saving", async () => {
  const { run, view } = await canvas()
  const mark = { kind: "sweat", at: [10, 20], size: 30 }
  for (const item of [
    ...[
      { kind: "constructor" },
      { at: [10] },
      { at: ["1", 2] },
      { size: 0 },
      { size: -2 },
      { turn: "90" },
      { extra: 1 },
    ].map((patch) => ({ mark: { ...mark, ...patch } })),
    { mark: null },
    ...[
      { d: panel },
      {
        points: [
          [1, 2],
          [3, 4],
        ],
      },
      { marks: [panel] },
      { tone: {} },
      { trace: {} },
      { target: "id" },
      { stroke: "text" },
      { fill: "none" },
    ].map((patch) => ({ mark, ...patch })),
  ]) {
    const before = view()
    const result = await run("draw({parent,paths:[{d:'M0 0H10'}," + JSON.stringify(item) + "]})")
    expect(result.fields).toMatchObject({ ok: false, field: "paths[1].mark" })
    expect(view()).toBe(before)
  }
})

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
