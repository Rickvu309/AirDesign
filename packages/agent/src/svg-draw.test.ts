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
