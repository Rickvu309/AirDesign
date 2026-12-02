import { choice, emphasis, emphases, text } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"

export const answers = ["to do", "done", "not applicable"] as const

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const tickBox = definePart({
  name: "tick-box",
  group: "mark",
  tier: "simple",
  props: { name: text("Box"), state: choice(answers, "to do"), emphasis },
  variants: emphases,
  settings: {
    tickPath: "M0.06 0.5 L0.22 0.34 L0.4 0.52 L0.78 0.14 L0.94 0.3 L0.4 0.84 Z",
    size: "{part.tick-box.size}",
    radius: "{part.tick-box.radius}",
    weight: "{part.tick-box.weight}",
    lift: "{part.tick-box.lift}",
    glyph: "{part.tick-box.glyph}",
    open: "{part.tick-box.open}",
    marked: "{part.tick-box.marked}",
    lit: "{part.tick-box.lit}",
  },
  build: (
    { name, state, emphasis },
    { tickPath, size, radius, weight, lift, glyph, open, marked, lit },
  ): TemplateNode => {
    const ink = emphasis === "emphasised" ? lit : emphasis === "muted" || state !== "to do" ? marked : open
    const at = (w: `{${string}}`, h: `{${string}}`) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
    const marks = {
      "to do": [],
      done: [
        {
          type: "shape" as const,
          name: "Tick",
          props: {
            geometry: { kind: "path" as const, d: tickPath },
            box: at(glyph, glyph),
            sizing: { w: "fixed", h: "fixed" } as const,
            fills: [{ kind: "solid" as const, color: ink }],
          },
        },
      ],
      "not applicable": [
        {
          type: "shape" as const,
          name: "Dash",
          props: {
            geometry: { kind: "rect" as const },
            box: at(glyph, weight),
            sizing: { w: "fixed", h: "fixed" } as const,
            fills: [{ kind: "solid" as const, color: ink }],
          },
        },
      ],
    }
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: { mode: "column", gap: 0, padding: { t: lift, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: "Box",
          props: {
            box: at(size, size),
            sizing: { w: "fixed", h: "fixed" },
            radius,
            strokes: [{ kind: "solid", color: ink }],
            stroke: { weight, align: "inside", dash: "solid" },
            layout: { mode: "column", gap: 0, padding: flat, align: "center-center" },
          },
          children: marks[state],
        },
      ],
    }
  },
})

export const tickPath = tickBox.settings.tickPath
