import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const svgDraw = async (svg: string, options: object = {}) => {
  const { run, node, view } = await canvas()
  const answer = await run("draw({parent, svg: " + JSON.stringify(svg) + ", ..." + JSON.stringify(options) + "})")
  return { answer, node, view, run }
}

it("turns rects, circles and paths into native layers in one frame", async () => {
  const { answer, node } = await svgDraw(
    `<svg viewBox="0 0 400 200"><rect id="Card" x="10" y="20" width="200" height="100" rx="12" fill="accent1"/><circle cx="300" cy="70" r="50" fill="white" stroke="text" stroke-width="4"/><path d="M10 180 L390 180" stroke="text2-20" stroke-width="2"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const result = answer.fields.result as { id: string; layers: string[] }
  const [card, dot, rule] = result.layers.map(node)
  expect(node(result.id)).toMatchObject({ type: "frame" })
  expect(card).toMatchObject({
    name: "Card",
    geometry: { kind: "rect" },
    radius: 12,
    fills: [{ kind: "solid", color: { var: "accent1" } }],
  })
  expect(dot).toMatchObject({ geometry: { kind: "ellipse" }, stroke: { weight: 4, align: "center" } })
  expect(rule).toMatchObject({
    geometry: { kind: "path" },
    strokes: [{ kind: "solid", color: { var: "text2", tint: -0.2 } }],
  })
  expect(doom.propOf(dot!, "box")).toMatchObject({ w: 100, h: 100 })
})

it("draws a thick butt-capped line as a rect and a thick butt-capped curve as its filled outline", async () => {
  const { answer, node } = await svgDraw(
    `<svg viewBox="0 0 400 300"><line id="Bar" x1="50" y1="40" x2="250" y2="40" stroke="accent1" stroke-width="20"/><path id="Arc" d="M0 200A100 100 0 0 1 200 200" fill="none" stroke="accent2" stroke-width="20"/><path id="Thin" d="M0 260Q100 220 200 260" fill="none" stroke="text" stroke-width="4"/><path id="Round" d="M0 280H100" stroke="text" stroke-width="20" stroke-linecap="round"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const result = answer.fields.result as { id: string; layers: string[] }
  const [bar, arc, thin, round] = result.layers.map(node)
  expect(bar).toMatchObject({ name: "Bar", geometry: { kind: "rect" }, fills: [{ color: { var: "accent1" } }] })
  expect(doom.propOf(bar!, "box")).toMatchObject({ x: 60, y: 0, w: 200, h: 20, rotation: 0 })
  expect(doom.propOf(node(result.id), "box")).toMatchObject({ x: -10, y: 30 })
  expect(arc).toMatchObject({
    name: "Arc",
    geometry: { kind: "path" },
    fills: [{ color: { var: "accent2" } }],
    strokes: [],
  })
  const ring = doom.propOf(arc!, "box")!
  expect(ring.w).toBeCloseTo(220, 0)
  expect(ring.h).toBeCloseTo(110, 0)
  expect(thin).toMatchObject({ name: "Thin", strokes: [{ color: { var: "text" } }], stroke: { weight: 4 } })
  expect(doom.propOf(thin!, "box")!.w).toBeLessThan(200)
  expect(round).toMatchObject({ name: "Round", geometry: { kind: "path" } })
  expect(doom.propOf(round!, "box")!.w).toBeCloseTo(100, 5)
})

it("cuts a coarse stroke-dasharray into its dashes, so a donut drawn with pathLength keeps its segments", async () => {
  const { answer, node } = await svgDraw(
    `<svg viewBox="0 0 200 200"><circle id="Share" cx="100" cy="100" r="50" fill="none" stroke="accent1" stroke-width="20" pathLength="100" stroke-dasharray="25 75" transform="rotate(-90 100 100)"/><line id="Grid" x1="0" y1="190" x2="200" y2="190" stroke="text2" stroke-width="1" stroke-dasharray="4 4"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const [share, grid] = (answer.fields.result as { layers: string[] }).layers.map(node)
  expect(share).toMatchObject({ name: "Share", geometry: { kind: "path" }, fills: [{ color: { var: "accent1" } }] })
  const quarter = doom.propOf(share!, "box")!
  expect(quarter.w).toBeCloseTo(60, 0)
  expect(quarter.h).toBeCloseTo(60, 0)
  expect(grid).toMatchObject({ name: "Grid", stroke: { dash: "dash" } })
})
