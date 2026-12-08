import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { rowFrame } from "../../block-tree.js"

export const rangeBar = definePart({
  name: "range-bar",
  group: "mark",
  tier: "compound",
  props: {
    name: text("Bar"),
    mark: choice(["bar", "box", "line"], "bar"),
    from: text(""),
    to: text(""),
    direction: choice(["left", "right"], "right"),
    edges: choice(["inset", "flush"], "inset"),
    fill: choice(["tint", "solid"], "tint"),
    candle: choice(["none", "rising", "falling", "flat"], "none"),
    end: choice(["firm", "open"], "firm"),
    emphasis,
  },
  variants: emphases,
  settings: { gap: "{part.range-bar.gap}" },
  build: ({ name, mark, from, to, direction, end, edges, fill, candle, emphasis }, { gap }, kit) => {
    if (mark === "box") return kit.part("bar", { name, emphasis })
    if (mark === "line")
      return kit.part("leader-line", {
        name,
        from,
        to,
        fromSite: direction === "right" ? "r" : "l",
        toSite: direction === "right" ? "l" : "r",
        emphasis,
      })
    if (candle !== "none") return kit.part("bar", { name, treatment: "candle", candle, emphasis })
    return rowFrame(
      name,
      { sizing: { w: "fill", h: "fill" }, padding: { t: gap, r: edges === "flush" ? 0 : gap, b: gap, l: 0 } },
      [kit.part("bar", { name: "Fill", treatment: "range", fill, end, emphasis })],
    )
  },
})
