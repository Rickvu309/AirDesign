import { choice, emphasis, emphases, text } from "../../block-props.js"
import { orientation } from "../orientation.js"
import { definePart } from "../define-part.js"
import { originBox } from "../../block-tree.js"

const paths = {
  horizontal: { stem: "M0 0.5 L1 0.5", start: "M0 0 L0 1", end: "M1 0 L1 1" },
  vertical: { stem: "M0.5 0 L0.5 1", start: "M0 0 L1 0", end: "M0 1 L1 1" },
}

export const whisker = definePart({
  name: "whisker",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Whisker"),
    orientation,
    caps: choice(["both", "start", "end"], "both"),
    emphasis,
  },
  variants: emphases,
  settings: {
    cap: "{part.whisker.cap}",
    weight: "{part.whisker.weight}",
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, orientation, caps, emphasis }, { cap, weight, colors }) => {
    const horizontal = orientation === "horizontal"
    const { stem, start, end } = paths[orientation]
    const d = [stem, caps === "end" ? "" : start, caps === "start" ? "" : end].join("")
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "path", d },
        box: originBox(horizontal ? 0 : cap, horizontal ? cap : 0),
        sizing: horizontal ? { w: "fill", h: "fixed" } : { w: "fixed", h: "fill" },
        fills: [],
        strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
        stroke: { weight, align: "center", dash: "solid" },
      },
    }
  },
})
