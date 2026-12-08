import { choice, emphasis, emphases, text } from "../../block-props.js"
import { columnFrame, originBox, type TemplateNode } from "../../block-tree.js"
import { definePart } from "../define-part.js"

export const answers = ["to do", "done", "not applicable"] as const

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
    notApplicableWeight: "{part.tick-box.notApplicable.weight}",
    lift: "{part.tick-box.lift}",
    glyph: "{part.tick-box.glyph}",
    open: "{part.tick-box.open}",
    marked: "{part.tick-box.marked}",
    lit: "{part.tick-box.lit}",
  },
  build: (
    { name, state, emphasis },
    { tickPath, size, radius, weight, notApplicableWeight, lift, glyph, open, marked, lit },
  ): TemplateNode => {
    const ink = emphasis === "emphasised" ? lit : emphasis === "muted" || state !== "to do" ? marked : open
    const marks: Record<(typeof answers)[number], readonly TemplateNode[]> = {
      "to do": [],
      done: [
        {
          type: "shape",
          name: "Tick",
          props: {
            geometry: { kind: "path", d: tickPath },
            box: originBox(glyph, glyph),
            sizing: { w: "fixed", h: "fixed" },
            fills: [{ kind: "solid", color: ink }],
          },
        },
      ],
      "not applicable": [
        {
          type: "shape",
          name: "Dash",
          props: {
            geometry: { kind: "rect" },
            box: originBox(glyph, weight),
            sizing: { w: "fixed", h: "fixed" },
            fills: [{ kind: "solid", color: ink }],
          },
        },
      ],
    }
    const box = columnFrame(
      "Box",
      { box: originBox(size, size), sizing: { w: "fixed", h: "fixed" }, align: "center-center" },
      marks[state],
    )
    return columnFrame(
      name,
      {
        sizing: { w: "hug", h: "hug" },
        padding: { t: lift, r: 0, b: 0, l: 0 },
      },
      [
        {
          ...box,
          props: {
            ...box.props,
            radius,
            strokes: [{ kind: "solid", color: ink }],
            stroke: {
              weight: state === "not applicable" ? notApplicableWeight : weight,
              align: "inside",
              dash: "solid",
            },
          },
        },
      ],
    )
  },
})

export const tickPath = tickBox.settings.tickPath
