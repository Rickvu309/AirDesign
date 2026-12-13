import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const image = "a".repeat(64)
const box = { x: 40, y: 80, w: 120, h: 60 }

function sampleInk(rows: string[]) {
  const width = rows[0]!.length,
    height = rows.length
  const rgba = Uint8Array.from(
    rows
      .join("")
      .split("")
      .flatMap((c) =>
        c === "#" ? [0, 0, 0, 255] : c === "." ? [255, 255, 255, 255] : c === "x" ? [0, 0, 0, 0] : [150, 150, 150, 255],
      ),
  )
  return { width, height, rgba }
}

it("traces ink with clear counters and transparent paper as ordinary placed shapes", async () => {
  const { draw, node } = await canvas({
    traceImage: async () => sampleInk(["######", "#....#", "#.xx.#", "#....#", "######"]),
  })
  const [ink] = await draw([{ name: "Stamp", trace: { image, box } }])
  if (ink?.type !== "shape" || ink.geometry?.kind !== "path") throw Error("expected editable contours")
  expect(ink.name).toBe("Stamp")
  expect(node(doom.parentOf(ink)!.id)).toMatchObject({ box: { x: 64, y: 80, w: 72, h: 60 } })
  const areas: number[] = []
  let prev = { x: 0, y: 0 },
    start = prev
  for (const s of doom.pathSegments(ink.geometry.d, true)) {
    if (s.kind === "move") {
      start = s.to
      areas.push(0)
    }
    const to = s.kind === "close" ? start : s.to
    areas[areas.length - 1]! += prev.x * to.y - to.x * prev.y
    prev = to
  }
  expect(areas).toHaveLength(2)
  expect(areas[0]! * areas[1]!).toBeLessThan(0)
})

it("keeps disconnected island contours and changes ink coverage with the threshold", async () => {
  const { draw } = await canvas({ traceImage: async () => sampleInk(["#..x", ".#.+", "...."]) })
  for (const [threshold, count] of [
    [128, 2],
    [200, 3],
  ] as const) {
    const layers = await draw([{ trace: { image, box, threshold } }])
    const paths = layers.flatMap((n) =>
      n.type === "shape" && n.geometry?.kind === "path" ? doom.pathSegments(n.geometry.d, true) : [],
    )
    expect(paths.filter((s) => s.kind === "close")).toHaveLength(count)
  }
})

it("refuses missing, blank and invalid tracing inputs without saving the preceding strokes", async () => {
  const { run, view } = await canvas({
    traceImage: async (_deck: string, hash: string) => (hash === image ? sampleInk(["x."]) : undefined),
  })
  const before = view()
  for (const trace of [
    null,
    {},
    { image, box },
    { image: "b".repeat(64), box },
    { image: "https://example.org/sample.png", box },
    { image, box, size: 9000 },
    { image, box, threshold: 256 },
  ]) {
    const result = await run("draw({parent,paths:[{d:'M0 0H20'}," + JSON.stringify({ trace }) + "]})")
    expect(result.ok).toBe(false)
    expect(view()).toBe(before)
  }
})

it("keeps all isolated ink dots across tile and layer boundaries", async () => {
  const row = "#.".repeat(52)
  const source = sampleInk(Array.from({ length: 32 }, (_, i) => (i % 2 ? ".".repeat(row.length) : row)))
  const { draw } = await canvas({ traceImage: async () => source })
  const layers = await draw([{ trace: { image, box, threshold: 255 } }])
  expect(layers.length).toBeGreaterThan(2)
  let dots = 0
  for (const n of layers) {
    if (n.type !== "shape" || n.geometry?.kind !== "path") throw Error("expected contours")
    expect(n.geometry.d.length).toBeLessThanOrEqual(doom.pathLimit)
    dots += doom.pathSegments(n.geometry.d, true).filter((s) => s.kind === "close").length
  }
  expect(dots).toBe(52 * 16)
})

it("limits passes even when drawings reuse the same pixels and refuses mixed input before decoding", async () => {
  let reads = 0
  const { run, view } = await canvas({
    traceImage: async () => {
      reads++
      return sampleInk(["#"])
    },
  })
  const before = view()
  const setup = "const trace=" + JSON.stringify({ image, box }) + ";"
  for (const extra of [
    { d: "M0 0L2 2" },
    { marks: [] },
    { stroke: "text" },
    { points: [] },
    { target: "x" },
    { between: 1 },
    { fill: { image } },
  ]) {
    expect((await run(setup + "draw({parent,paths:[{trace,..." + JSON.stringify(extra) + "}]})")).ok).toBe(false)
  }
  expect(reads).toBe(0)
  const refused = await run(setup + "for(let i=0;i<5;i++)draw({parent,paths:[{trace}]})")
  expect(refused.ok).toBe(false)
  expect(view()).toBe(before)
  expect(reads).toBe(1)
})

it("gives a solid stamp one tight frame without seams even at a large trace size", async () => {
  const rows = Array.from({ length: 400 }, (_, i) =>
    i < 100 || i >= 300 ? ".".repeat(400) : ".".repeat(50) + "#".repeat(300) + ".".repeat(50),
  )
  const { draw, node } = await canvas({ traceImage: async () => sampleInk(rows) })
  const layers = await draw([{ trace: { image, box: { x: 10, y: 15, w: 400, h: 400 } } }])
  expect(layers).toHaveLength(1)
  expect(node(doom.parentOf(layers[0]!)!.id)).toMatchObject({ box: { x: 60, y: 115, w: 300, h: 200 } })
})

it("distinguishes the picture queue and rendering budget from an unavailable image", async () => {
  for (const [status, note] of [
    ["busy", "busy"],
    ["spent", "budget"],
  ] as const) {
    const { run } = await canvas({ traceImage: async () => status })
    const reply = await run("draw({parent,paths:[{trace:" + JSON.stringify({ image, box }) + "}]})")
    expect(reply.ok).toBe(false)
    expect(reply.fields.note).toContain(note)
  }
})

it("overlaps adjacent ink across tile seams but keeps the cutout clear", async () => {
  const rows = Array.from({ length: 60 }, (_, i) => (i < 30 ? "#".repeat(160) : "#".repeat(95) + ".." + "#".repeat(63)))
  const { draw } = await canvas({ traceImage: async () => sampleInk(rows) })
  const layers = await draw([{ trace: { image, box: { x: 0, y: 0, w: 160, h: 60 } } }])
  expect(layers).toHaveLength(2)
  const [left, right] = layers
  if (left?.type !== "shape" || left.geometry?.kind !== "path" || !left.box || right?.type !== "shape" || !right.box)
    throw Error("missing ink")
  expect(left.box.w).toBeGreaterThan(right.box.x)
  for (const s of doom.pathSegments(left.geometry.d)) {
    if (s.kind !== "close" && s.to.y > 0.55) expect(s.to.x * left.box.w).toBeLessThan(95.1)
  }
})

it("separates a cropped red accent from linework with one read and keeps the passes aligned", async () => {
  const reads: unknown[] = []
  const crop = { x: 300, y: 50, w: 120, h: 40 }
  const { draw, node } = await canvas({
    traceImage: async (_deck: string, hash: string, size: number, region: unknown) => {
      reads.push({ hash, size, region })
      return { width: 3, height: 1, rgba: Uint8Array.from([240, 20, 10, 255, 0, 0, 0, 255, 0, 0, 0, 0]) }
    },
  })
  const trace = { image, box, crop, size: 120 }
  const [accent, ink] = await draw([
    { name: "Accent", fill: "accent1", trace: { ...trace, channel: "blue" } },
    { name: "Line", trace: { ...trace, channel: "red" } },
  ])
  expect(reads).toEqual([{ hash: image, size: 120, region: crop }])
  expect(node(doom.parentOf(accent!)!.id)).toMatchObject({ box: { x: 40, y: 90, w: 80, h: 40 } })
  expect(accent).toMatchObject({ name: "Accent", box: { x: 0, w: 80 } })
  expect(ink).toMatchObject({ name: "Line", box: { x: 40, w: 40 } })
})

it("never reuses another panel, source, resolution or execution", async () => {
  let reads = 0
  const { draw } = await canvas({
    traceImage: async () => {
      reads++
      return sampleInk(["#"])
    },
  })
  const crop = { x: 0, y: 0, w: 100, h: 100 }
  const trace = { image, box, crop }
  await draw([
    { trace },
    { trace: { ...trace, crop: { ...crop, y: 1 } } },
    { trace: { ...trace, size: 120 } },
    { trace: { ...trace, image: "b".repeat(64) } },
  ])
  await draw([{ trace: { ...trace, image: "b".repeat(64) } }])
  expect(reads).toBe(5)
})

it("refuses invalid source rectangles and channels before reading", async () => {
  let reads = 0
  const { run, view } = await canvas({
    traceImage: async () => {
      reads++
      return sampleInk(["#"])
    },
  })
  const before = view()
  for (const extra of [
    { channel: "pink" },
    { channel: 1 },
    { crop: null },
    { crop: [] },
    ...[{ x: -1 }, { x: 0.1 }, { h: 0 }, { foo: 2 }, { w: 1e20 }].map((part) => ({ crop: { ...box, ...part } })),
  ]) {
    const result = await run("draw({parent,paths:[{trace:" + JSON.stringify({ image, box, ...extra }) + "}]})")
    expect(result.ok).toBe(false)
    expect(view()).toBe(before)
  }
  expect(reads).toBe(0)
})
