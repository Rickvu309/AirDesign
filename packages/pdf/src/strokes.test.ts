import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { redHex } from "./testing/colors-art.js"
import { box, node, show, solid } from "./testing/read-pdf.js"

const white = [255, 255, 255]
const red = [255, 0, 0]

type End = doom.Arrowhead | "none"
type Plate = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const stroke = (look: Partial<doom.StrokeStyle> = {}): doom.StrokeStyle => ({
  weight: 10,
  align: "center",
  dash: "solid",
  ...look,
})

function line(
  id: string,
  y: number,
  look: { arrows?: readonly [End, End]; label?: Plate; dash?: "dash" | "dot" } = {},
) {
  return node(id, {
    box: box(0, y, 200, 20),
    strokes: [solid(redHex)],
    stroke: stroke({ weight: 4, dash: look.dash ?? "solid" }),
    geometry: {
      kind: "line",
      from: { x: 0, y: 10 },
      to: { x: 200, y: 10 },
      points: [
        { x: 0, y: 10 },
        { x: 200, y: 10 },
      ],
      route: "straight",
      arrows: look.arrows ?? ["none", "none"],
      ...(look.label === undefined ? {} : { label: look.label }),
    },
  })
}

describe("strokes", () => {
  it("keeps an inside stroke inside the outline, an outside one outside, and centres the rest", async () => {
    const shape = (id: string, x: number, align: doom.StrokeStyle["align"]) =>
      node(id, { box: box(x, 50, 100, 100), strokes: [solid(redHex)], stroke: stroke({ align }) })
    const { at } = await show([
      shape("inside", 20, "inside"),
      shape("outside", 160, "outside"),
      shape("center", 290, "center"),
    ])
    expect([at(15, 100), at(25, 100), at(35, 100)]).toEqual([white, red, white])
    expect([at(155, 100), at(165, 100)]).toEqual([red, white])
    expect([at(283, 100), at(287, 100), at(293, 100), at(297, 100)]).toEqual([white, red, red, white])
  })

  it("paints only the sides that have a width", async () => {
    const { at } = await show([
      node("top", {
        box: box(20, 20, 100, 100),
        strokes: [solid(redHex)],
        stroke: stroke({ sides: { t: 6, l: 2 } }),
      }),
    ])
    expect([at(60, 23), at(21, 60), at(60, 117), at(118, 60)]).toEqual([red, red, white, white])
  })

  it("breaks a dashed line into dashes with gaps between", async () => {
    const { at } = await show([line("dashed", 0, { dash: "dash" }), line("solid", 40)])
    expect([at(6, 10), at(16, 10), at(26, 10)]).toEqual([red, white, red])
    expect(at(16, 50)).toEqual(red)
  })

  it("puts an arrowhead at the end it points from and cuts the shaft under a label plate", async () => {
    const { at } = await show([
      line("arrow", 0, { arrows: ["none", "triangle"] }),
      line("plain", 40),
      line("labelled", 80, { label: { x: 90, y: 0, w: 20, h: 20 } }),
    ])
    expect([at(188, 15), at(188, 55), at(12, 15)]).toEqual([red, white, white])
    expect([at(100, 90), at(80, 90), at(120, 90)]).toEqual([white, red, red])
  })
})
