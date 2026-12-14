import { pathLimit, pathSegments, propOf } from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const d = "M10 30C45 0 50 60 100 30"
const pens = ["g-pen", "maru-pen", "brush", "dry-brush", "marker", "pencil"]

it("turns the same curve into six distinct editable outlines", async () => {
  const { draw } = await canvas()
  const layers = await draw(pens.map((pen) => ({ d, pen, name: pen, stroke: "accent1" })))
  const paths = pens.map((name) =>
    layers
      .filter((n) => n.name === name)
      .map((n) => {
        if (n.type !== "shape" || n.geometry?.kind !== "path") throw Error("expected ink")
        expect(n.geometry.d.length).toBeLessThanOrEqual(pathLimit)
        expect(pathSegments(n.geometry.d, true).at(-1)?.kind).toBe("close")
        expect(n.fills).toHaveLength(1)
        expect(n.strokes ?? []).toHaveLength(0)
        return n.geometry.d
      })
      .join(""),
  )
  expect(new Set(paths).size).toBe(6)
  expect(paths.every(Boolean)).toBe(true)
  expect(paths[3]!.split("M").length).toBeGreaterThan(4)
  expect(propOf(layers.at(-1), "opacity")).toBeLessThan(1)
})

it("fits pen widths once, holds the tips and honors pressure across blended guides", async () => {
  const { draw } = await canvas()
  const marks = [10, 30].map((y) => [
    [0, y, 0],
    [50, y, 8],
    [100, y, 0],
  ])
  const [line, field] = await draw(
    [
      {
        points: [
          [0, 0],
          [100, 0],
        ],
        pen: "marker",
        strokeWidth: 3,
      },
      { marks, between: 1, pen: "brush", fill: "accent2" },
    ],
    { viewBox: [0, 0, 100, 50], box: { x: 10, y: 10, w: 200, h: 100 } },
  )
  expect(propOf(line, "box")!.h).toBeCloseTo(6)
  expect(propOf(field, "box")!.h).toBeCloseTo(56)
  if (field?.type !== "shape" || field.geometry?.kind !== "path") throw Error("expected ink")
  expect(pathSegments(field.geometry.d).filter((s) => s.kind === "move")).toHaveLength(3)
})

it("lifts the nib between SVG marks and varies dry fibers only when the seed changes", async () => {
  const { draw } = await canvas()
  const marks = ["M0 0H80", "M0 20H80"]
  const [field] = await draw([{ marks, pen: "g-pen" }])
  if (field?.type !== "shape" || field.geometry?.kind !== "path") throw Error("expected ink")
  expect(pathSegments(field.geometry.d).filter((s) => s.kind === "move")).toHaveLength(2)
  const test = async (seed: number) => (await draw([{ d, pen: "dry-brush", seed }])).map((n) => propOf(n, "geometry"))
  expect(await test(9)).toEqual(await test(9))
  expect(await test(9)).not.toEqual(await test(10))
})

it("refuses a bad pen before any stroke lands", async () => {
  const { run, view } = await canvas()
  for (const item of [
    { pen: "constructor" },
    { pen: "wax" },
    { pen: "brush", seed: null },
    { pen: "brush", strokeWidth: -1 },
    { pen: "g-pen", dash: [2, 3] },
  ]) {
    const before = view()
    const result = await run("draw({parent,paths:[{d:'M0 0H10'}," + JSON.stringify({ d, ...item }) + "]})")
    expect(result.fields).toMatchObject({ ok: false, field: "paths[1].pen" })
    expect(view()).toBe(before)
  }
})

it("lets the pen supply missing pressures while pinning a hand-set width", async () => {
  const { draw } = await canvas()
  const [line] = await draw([
    {
      points: [
        [0, 10],
        [50, 10, 9],
        [100, 10],
      ],
      pen: "g-pen",
    },
  ])
  expect(propOf(line, "box")!.h).toBeCloseTo(9)
})

it("keeps the fill below a closed pen contour", async () => {
  const { draw } = await canvas()
  const layers = await draw([{ d: "M0 0H80V80H0Z", pen: "marker", stroke: "text", fill: "accent1" }])
  expect(layers).toHaveLength(2)
  expect(propOf(layers[0], "fills")).not.toEqual(propOf(layers[1], "fills"))
  expect(propOf(layers[1], "box")!.w).toBeCloseTo(83.6)
})

it("replaces an ordinary stroke with the pen outline and restores it on undo", async () => {
  const { run, node, undo } = await canvas()
  const made = await run('draw({parent,paths:[{d:"M0 0H100V100H0Z"},{d:"M10 35H90",stroke:"accent1",strokeWidth:4}]})')
  const art = made.fields.result as { space: object; paths: string[] }
  const id = art.paths[1]!
  const before = node(id)
  const redraw = await run(
    "draw(" +
      JSON.stringify({ ...art.space, paths: [{ target: id, d: "M10 35Q50 10 90 35", pen: "g-pen", stroke: "text" }] }) +
      ")",
  )
  expect(redraw.ok, JSON.stringify(redraw.fields)).toBe(true)
  expect(propOf(node(id), "strokes") ?? []).toHaveLength(0)
  expect(propOf(node(id), "fills")).toHaveLength(1)
  expect((await undo(redraw.fields.runId)).ok).toBe(true)
  expect(propOf(node(id), "strokes")).toEqual(propOf(before, "strokes"))
  expect(propOf(node(id), "geometry")).toEqual(propOf(before, "geometry"))
})

it("blends unweighted pen guides and keeps every stroke visible", async () => {
  const { draw } = await canvas()
  const layers = await draw([
    {
      pen: "maru-pen",
      between: 3,
      marks: [
        [
          [0, 0],
          [50, 10],
          [100, 0],
        ],
        [
          [0, 40],
          [100, 40],
        ],
      ],
    },
  ])
  const contours = layers.flatMap((n) =>
    n.type === "shape" && n.geometry?.kind === "path"
      ? pathSegments(n.geometry.d).filter((s) => s.kind === "close")
      : [],
  )
  expect(contours).toHaveLength(5)
})

it("keeps hand-set pressure on the outer fibers of textured strokes", async () => {
  const { draw } = await canvas()
  for (const pen of ["pencil", "dry-brush", "brush"]) {
    const layers = await draw([
      {
        points: [
          [0, 0],
          [50, 0, 8],
          [100, 0],
        ],
        pen,
        seed: 1,
      },
    ])
    const at = layers.flatMap((n) => {
      if (n.type !== "shape" || n.geometry?.kind !== "path") return []
      const b = n.box!
      return pathSegments(n.geometry.d).flatMap((s) =>
        s.kind !== "close" && Math.abs(b.x + s.to.x * b.w - 50) < 0.001 ? [b.y + s.to.y * b.h] : [],
      )
    })
    expect(Math.max(...at) - Math.min(...at)).toBeCloseTo(8)
  }
})

it("finds ink by technique and draws it as editable ink and paper", async () => {
  const { run, draw } = await canvas()
  const result = await run('shapes({category:"ink",query:"feathering"})')
  expect(result.fields.result).toMatchObject([
    { kind: "feathering", category: "ink", params: { length: { kind: "number" } } },
  ])
  const [ink, paper] = await draw([
    { shape: { kind: "brush-hook", at: [50, 50], size: 80, turn: 18 }, fill: "accent1" },
    { shape: { kind: "rim-light", at: [50, 50], size: 30, flip: true }, fill: "accent1" },
  ])
  expect(propOf(ink, "geometry")).toMatchObject({ kind: "path" })
  expect(propOf(paper, "geometry")).toMatchObject({ kind: "path" })
  expect(propOf(ink, "fills")).not.toEqual(propOf(paper, "fills"))
})

it("clips the whole pen outline to a panel edge", async () => {
  const { draw } = await canvas()
  const [clipped, plain] = await draw([
    { d: "M0 10H100", pen: "marker", stroke: "accent1", strokeWidth: 12, clip: { d: "M20 6H70V14H20Z" } },
    { d: "M0 30H100", pen: "marker", stroke: "accent1", strokeWidth: 12 },
  ])
  expect(propOf(clipped, "box")).toMatchObject({ w: 50, h: 8 })
  expect(propOf(clipped, "fills")).toEqual(propOf(plain, "fills"))
  expect(propOf(clipped, "strokes") ?? []).toHaveLength(0)
})

it("inks a tapered stroke in its fill when its stroke is none", async () => {
  const { draw } = await canvas()
  const finger = {
    points: [
      [242, 92, 9],
      [232, 66, 6],
      [226, 44, 1],
    ],
    pen: "g-pen",
  }
  const filled = await draw([{ ...finger, fill: "accent1", stroke: "none" }])
  const plain = await draw([{ ...finger, stroke: "accent1" }])
  expect(filled).toHaveLength(1)
  expect(propOf(filled[0], "fills")).toEqual(propOf(plain[0], "fills"))
  expect(propOf(filled[0], "geometry")).toEqual(propOf(plain[0], "geometry"))
})
