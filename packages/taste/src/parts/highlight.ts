import { choice, emphasis, emphases, text } from "../block-props.js"
import { markPart } from "../block-tree.js"
import { definePart } from "./define-part.js"

export const highlight = definePart({
  name: "highlight",
  group: "annotation",
  tier: "compound",
  props: {
    name: text("Highlight"),
    look: choice(["fill", "ring", "signal"], "fill"),
    round: choice(["all", "top", "bottom", "none"], "all"),
    emphasis,
  },
  variants: emphases,
  settings: {
    signalSize: "{part.highlight.signalSize}",
    fill: "background2",
    ring: "accent1",
    weight: "{part.highlight.weight}",
    radius: "{part.highlight.radius}",
  },
  build: ({ name, look, round }, { fill, ring, weight, radius, signalSize }, kit) => {
    if (look === "signal")
      return kit.part(
        "point",
        { name, tone: "negative" },
        { box: { x: 0, y: 0, w: signalSize, h: signalSize, rotation: 0, flipH: false, flipV: false } },
      )
    const top = round === "all" || round === "top" ? radius : 0
    const bottom = round === "all" || round === "bottom" ? radius : 0
    return markPart({
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: { w: "fill", h: "fill" },
        radius: [top, top, bottom, bottom],
        fills: look === "fill" ? [{ kind: "solid", color: { var: fill } }] : [],
        strokes: look === "ring" ? [{ kind: "solid", color: { var: ring } }] : [],
        stroke: { weight, align: "inside", dash: "solid" },
      },
    })
  },
})
