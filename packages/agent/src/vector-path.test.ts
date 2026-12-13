import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

it("interpolates bends and pressure between guides in drawing coordinates", async () => {
  const { draw } = await canvas()
  const [bundle] = await draw(
    [
      {
        name: "Brow",
        marks: [
          [
            [0, 0, 0],
            [12, 5, 4],
            [24, 0, 0],
          ],
          [
            [0, 30, 0],
            [12, 39, 8],
            [24, 30, 0],
          ],
        ],
        between: 1,
      },
    ],
    { viewBox: [0, 0, 24, 48], box: { x: 30, y: 90, w: 48, h: 96 } },
  )
  if (bundle?.type !== "shape" || bundle.geometry?.kind !== "path") throw Error("expected ink")
  expect(bundle.name).toBe("Brow")
  const { w, h } = bundle.box!
  expect(w).toBeCloseTo(48)
  const curves = doom.pathSegments(bundle.geometry.d)
  const ys = curves.flatMap((s) =>
    s.kind === "cubic" && Math.abs(s.to.x * w - 24) < 0.01 ? [Math.round(s.to.y * h)] : [],
  )
  expect(ys).toEqual([14, 6, 50, 38, 86, 70])
  expect(curves.filter((s) => s.kind === "close")).toHaveLength(3)
})

it("keeps every guide, paints complete strokes across layers and undoes them together", async () => {
  const { run, view, node, undo } = await canvas()
  const answer = await run(
    "const guides=[0,180,480].map(y=>[[0,y,0],[20,y+2,2],[40,y,0]]);draw({parent,paths:[{marks:guides,between:79}]})",
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const ids = (answer.fields.result as { paths: doom.NodeId[] }).paths
  expect(ids.length).toBeGreaterThan(1)
  expect(ids.length).toBeLessThan(30)
  const starts = ids.flatMap((id) => {
    const n = node(id)
    if (n.type !== "shape" || n.geometry?.kind !== "path") throw Error("expected ink")
    expect(n.geometry.d.length).toBeLessThanOrEqual(doom.pathLimit)
    const s = doom.pathSegments(n.geometry.d)
    expect(s.at(-1)?.kind).toBe("close")
    return s.flatMap((seg) => (seg.kind === "move" ? [seg.to.y * n.box!.h + n.box!.y] : []))
  })
  expect(starts).toHaveLength(161)
  expect(starts[80]).toBeCloseTo(180)
  expect(starts.at(-1)).toBeCloseTo(480)
  expect((await undo(answer.fields.runId)).ok).toBe(true)
  for (const id of ids) expect(doom.onDeck(view().nodes, id)).toBe(false)
})

it("packs free pressure strokes of different lengths without blending them", async () => {
  const { draw } = await canvas()
  const paths = await draw([
    {
      marks: [
        [
          [0, 0, 0],
          [20, 0, 2],
        ],
        [
          [0, 7, 0],
          [5, 9, 1],
          [20, 7, 0],
        ],
      ],
      fill: "accent1",
    },
  ])
  expect(paths).toHaveLength(1)
  expect(paths[0]).toMatchObject({ geometry: { kind: "path", d: expect.stringMatching(/^M.*ZM.*Z$/) } })
})

it("rejects malformed, collapsed or excessive strokes before pasting any of them", async () => {
  const { run, view } = await canvas()
  const a = [
    [1, 0, 0],
    [12, 5, 2],
    [21, 0, 0],
  ]
  const b = [
    [1, 8, 0],
    [12, 12, 2],
    [21, 9, 0],
  ]
  for (const bad of [
    { marks: [a, b], between: 10000 },
    { marks: [a, b], between: 1.5 },
    { marks: [a, b], between: -1 },
    { marks: [a, b.slice(0, 2)], between: 1 },
    {
      marks: [
        a,
        [
          [21, 0, 0],
          [10, -5, 2],
          [1, 0, 0],
        ],
      ],
      between: 1,
    },
    { marks: [a], between: 1 },
    { marks: [a, "M0 0H2"] },
    {
      marks: [
        a,
        [
          [2, 3],
          [4, 5],
        ],
      ],
    },
    {
      marks: [
        a,
        [
          [2, 3, 0],
          [4, 5, 0],
        ],
      ],
    },
    { marks: [a, b], target: "x" },
    { marks: [a, b], d: "M0 0h1" },
    { marks: ["M0 0L1 1"], between: 2 },
    { points: a, between: 1 },
    { marks: [a, b], stroke: "text" },
  ]) {
    const before = view()
    const result = await run("draw({parent,paths:[{d:'M0 0H10'}," + JSON.stringify(bad) + "]})")
    expect(result.ok, JSON.stringify(bad)).toBe(false)
    expect(view()).toBe(before)
  }
})
