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

it("draws a thick butt-capped line as a rect of the same extent and trims butt-capped curves by half their width", async () => {
  const { answer, node } = await svgDraw(
    `<svg viewBox="0 0 400 300"><line id="Bar" x1="50" y1="40" x2="250" y2="40" stroke="accent1" stroke-width="20"/><path id="Arc" d="M0 200A100 100 0 0 1 200 200" fill="none" stroke="accent2" stroke-width="20"/><path id="Round" d="M0 280H100" stroke="text" stroke-width="20" stroke-linecap="round"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const [bar, arc, round] = (answer.fields.result as { layers: string[] }).layers.map(node)
  expect(bar).toMatchObject({ name: "Bar", geometry: { kind: "rect" }, fills: [{ color: { var: "accent1" } }] })
  expect(doom.propOf(bar!, "box")).toMatchObject({ x: 50, y: 0, w: 200, h: 20, rotation: 0 })
  expect(doom.propOf(node((answer.fields.result as { id: string }).id), "box")).toMatchObject({ y: 30 })
  expect(arc).toMatchObject({ name: "Arc", geometry: { kind: "path" }, stroke: { weight: 20 } })
  const curve = doom.propOf(arc!, "box")!
  expect(curve.w).toBeCloseTo(199, 0)
  expect(curve.h).toBeCloseTo(90, 0)
  expect(round).toMatchObject({ name: "Round", geometry: { kind: "path" } })
  expect(doom.propOf(round!, "box")!.w).toBeCloseTo(100, 5)
})
