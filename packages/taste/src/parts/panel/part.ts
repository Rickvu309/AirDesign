import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { panelLayer } from "../panel-layer.js"

export const panel = definePart({
  name: "panel",
  group: "container",
  tier: "simple",
  props: {
    name: text("Panel"),
    title: text("Revenue streams"),
    density: choice(["regular", "compact", "flow"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    inset: "{part.panel.inset}",
    gap: "{part.panel.gap}",
    compactInset: "{part.panel.inset.compact}",
    compactGap: "{part.panel.gap.compact}",
    radius: "{part.panel.radius}",
    weight: "{part.panel.weight}",
  },
  build: (props, { inset, gap, compactInset, compactGap, radius, weight }, content) => {
    const compact = props.density !== "regular"
    const flow = props.density === "flow"
    return panelLayer(
      props,
      {
        inset: compact ? compactInset : inset,
        gap: flow ? 0 : compact ? compactGap : gap,
        radius: flow ? 0 : radius,
        weight,
      },
      content,
    )
  },
})
