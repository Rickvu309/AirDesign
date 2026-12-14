import { onDeck, propOf } from "@airdesign/doom"
import { shapes } from "@airdesign/taste"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"
import { shapeLayers } from "./vector-shape.js"

const marks = shapes("", "marks", Infinity).map(({ kind }) => kind)
const sweat = { kind: "sweat", at: [10, 20], size: 30 }

it("draws each reaction mark as ink over a paper edge", async () => {
  const { draw } = await canvas()
  const layers = await draw(
    marks.map((kind, i) => ({ shape: { kind, at: [40 + i * 80, 80], size: 64, turn: -12 }, fill: "accent1" })),
  )
  expect(marks).toHaveLength(12)
  for (const kind of marks) {
    const [edge, ink] = layers.filter((layer) => layer.name?.startsWith(kind))
    expect(edge).toMatchObject({ name: kind + " edge", geometry: { kind: "path" }, strokes: [{ kind: "solid" }] })
    expect(ink).toMatchObject({ name: kind, geometry: { kind: "path" }, fills: [{ kind: "solid" }] })
    expect(propOf(edge!, "fills")).not.toEqual(propOf(ink!, "fills"))
  }
})

it("scales the larger side to size, turns clockwise about the anchor and mirrors with flip", async () => {
  const { draw } = await canvas()
  const line = { kind: "tapered-line", at: [50, 50], size: 60, taper: "none", weight: 10 }
  const fit = { viewBox: [0, 0, 100, 100], box: { x: 0, y: 0, w: 200, h: 200 } }
  const box = (layer: unknown) => propOf(layer as never, "box")!
  const [upright, flipped] = await draw([{ shape: line }, { shape: { ...line, flip: true } }], fit)
  expect(box(upright)).toMatchObject({ x: expect.closeTo(120, 1), w: expect.closeTo(120, 1), h: expect.closeTo(12, 1) })
  expect(box(flipped)).toMatchObject({ x: expect.closeTo(0, 1), w: expect.closeTo(120, 1) })
  const [turned] = await draw([{ shape: { ...line, turn: 90 } }], fit)
  expect(box(turned)).toMatchObject({ w: expect.closeTo(12, 1), h: expect.closeTo(120, 1) })
})

it("recolours ink, keeps paper, screens tone and scales stroke widths", async () => {
  const { draw } = await canvas()
  const [ring, axes] = await draw([
    { shape: { kind: "ellipse-guide", at: [0, 0], size: 200, weight: 2 }, stroke: "accent1" },
  ])
  expect(ring).toMatchObject({ name: "ellipse", opacity: 0.3 })
  expect(propOf(ring!, "strokes")).toEqual(propOf(axes!, "strokes"))
  expect(propOf(ring!, "stroke")?.weight).toBeCloseTo(4)
  const [edge, ink] = await draw([{ shape: sweat, fill: "accent1", opacity: 0.5 }])
  expect(propOf(edge!, "opacity")).toBe(0.5)
  expect(propOf(edge!, "fills")).not.toEqual(propOf(ink!, "fills"))
})

it("packs same-paint strokes that do not overlap and keeps overlapping ones and other paints apart", () => {
  const square = (x: number) => "M" + String(x) + " 0h10v10h-10Z"
  const strokes = [
    { name: "a", d: square(0), fill: "ink" as const },
    { name: "a", d: square(20), fill: "ink" as const },
    { name: "b", d: square(25), fill: "ink" as const },
    { name: "c", d: square(40), fill: "paper" as const },
    { name: "d", d: "M0 30L50 30", stroke: "ink" as const },
    { name: "d", d: "M0 31L50 31", stroke: "ink" as const },
  ]
  const layers = shapeLayers({ kind: "test", scale: 2, strokes }, {}, 1)!
  expect(layers.map((layer) => layer.paint.name)).toEqual(["a", "b", "c", "d"])
  expect(layers.map((layer) => layer.paint.fill)).toEqual(["text", "text", "background", "none"])
  expect(layers[3]!.paint).toMatchObject({ stroke: "text", strokeWidth: 2 })
})

it("draws the same paths for the same values", async () => {
  const first = await (await canvas()).draw([{ shape: { kind: "spiral", at: [5, 5], size: 40, turn: 33 } }])
  const second = await (await canvas()).draw([{ shape: { kind: "spiral", at: [5, 5], size: 40, turn: 33 } }])
  expect(first.map((layer) => propOf(layer, "geometry"))).toEqual(second.map((layer) => propOf(layer, "geometry")))
})

it("refuses a bad shape with the field and the valid names, and saves nothing", async () => {
  const { run, view } = await canvas()
  const cases: [unknown, string, string][] = [
    [{ shape: { ...sweat, kind: "swaet" } }, "paths[1].shape.kind", "sweat"],
    [{ shape: { ...sweat, kind: "constructor" } }, "paths[1].shape.kind", "is no shape"],
    [{ shape: { ...sweat, at: [10] } }, "paths[1].shape.at", "[x, y]"],
    [{ shape: { ...sweat, at: ["1", 2] } }, "paths[1].shape.at", "[x, y]"],
    [{ shape: { ...sweat, size: 0 } }, "paths[1].shape.size", "positive"],
    [{ shape: { ...sweat, turn: "90" } }, "paths[1].shape.turn", "degrees"],
    [{ shape: { ...sweat, flip: "vertical" } }, "paths[1].shape.flip", "true"],
    [{ shape: { ...sweat, extra: 1 } }, "paths[1].shape.extra", "no parameters"],
    [{ shape: { kind: "tapered-line", at: [0, 0], size: 9, wieght: 2 } }, "paths[1].shape.wieght", "weight"],
    [{ shape: { kind: "tapered-line", at: [0, 0], size: 9, weight: 99 } }, "paths[1].shape.weight", "0.5 to 16"],
    [{ shape: { kind: "tapered-line", at: [0, 0], size: 9, taper: "x" } }, "paths[1].shape.taper", '"start"'],
    [{ shape: { kind: "ellipse-guide", at: [0, 0], size: 9, axes: "no" } }, "paths[1].shape.axes", "true or false"],
    [{ shape: null }, "paths[1].shape.kind", "Give shape a kind"],
    [{ shape: sweat, d: "M0 0H9" }, "paths[1].d", "shape"],
    [{ shape: sweat, target: "id" }, "paths[1].target", "shape"],
    [{ shape: sweat, strokeWidth: 2 }, "paths[1].strokeWidth", "shape"],
    [{ shape: sweat, fill: "none" }, "paths[1].fill", "color"],
    [{ shape: sweat, opacity: 2 }, "paths[1].opacity", "0 to 1"],
  ]
  for (const [item, field, said] of cases) {
    const before = view()
    const result = await run("draw({parent,paths:[{d:'M0 0H10'}," + JSON.stringify(item) + "]})")
    expect(result.fields, JSON.stringify(item)).toMatchObject({ ok: false, field })
    expect(String(result.fields.note)).toContain(said)
    expect(view()).toBe(before)
  }
})

it("finds shapes by words in their kind, about and category, without a deck", async () => {
  const { run } = await canvas()
  const found = async (script: string) => (await run(script)).fields
  expect(await found('shapes({ query: "sweat" })')).toMatchObject({ result: [{ kind: "sweat", category: "marks" }] })
  const sleep = (await found('shapes({ query: "sleep" })')).result as { kind: string; params: unknown }[]
  expect(sleep.slice(0, 2)).toMatchObject([{ kind: "cat-sleep" }, { kind: "zzz", params: {} }])
  const guides = (await found('shapes({ query: "", category: "construction" })')).result as { kind: string }[]
  expect(guides.map(({ kind }) => kind)).toEqual(["ellipse-guide", "tapered-line", "contour-guide"])
  expect((await found('shapes({ query: "guide" })')).result).toHaveLength(2)
  expect(((await found('shapes({ query: "line" })')).result as unknown[])[0]).toMatchObject({
    kind: "tapered-line",
    box: [100, 20],
    params: { taper: { kind: "choice", default: "both" } },
  })
  expect(await found('shapes({ query: "tree", category: "trees" })')).toMatchObject({ ok: false, field: "category" })
  expect(await found("shapes({ query: 3 })")).toMatchObject({ ok: false, field: "query" })
  expect((await found('shapes({ query: "" })')).result).toHaveLength(12)
})

it("lets an agent recolour one shape layer and undo the whole drawing", async () => {
  const { run, node, view, undo } = await canvas()
  const drawn = await run('draw({parent,paths:[{shape:{kind:"heart",at:[50,50],size:40}}]})')
  const [edge, ink] = (drawn.fields.result as { paths: string[] }).paths
  const changed = await run("update({target:" + JSON.stringify(ink) + ',fill:"accent1"})')
  expect(changed.ok, JSON.stringify(changed.fields)).toBe(true)
  expect(propOf(node(ink!), "fills")).toEqual([expect.objectContaining({ color: { var: "accent1" } })])
  expect((await undo(changed.fields.runId)).ok).toBe(true)
  expect(propOf(node(ink!), "fills")).not.toEqual([expect.objectContaining({ color: { var: "accent1" } })])
  expect((await undo(drawn.fields.runId)).ok).toBe(true)
  for (const id of [edge, ink]) expect(onDeck(view().nodes, id as never)).toBe(false)
})
