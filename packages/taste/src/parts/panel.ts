import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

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
    titleStyles: { regular: "body2", compact: "caption", flow: "caption" },
    inset: "{part.panel.inset}",
    gap: "{part.panel.gap}",
    compactInset: "{part.panel.inset.compact}",
    compactGap: "{part.panel.gap.compact}",
    radius: "{part.panel.radius}",
    weight: "{part.panel.weight}",
    fill: "background2",
    outline: "accent1",
  },
  build: (
    { name, title, density, emphasis },
    { titleStyles, inset, gap, compactInset, compactGap, radius, weight, fill, outline },
    content,
  ) => {
    const compact = density !== "regular"
    const padding = compact ? compactInset : inset
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: {
          mode: "column",
          gap: density === "flow" ? 0 : compact ? compactGap : gap,
          padding: { t: padding, r: padding, b: padding, l: padding },
          align: "top-left",
        },
        radius: density === "flow" ? 0 : radius,
        fills: [{ kind: "solid", color: { var: fill } }],
        ...(emphasis === "emphasised"
          ? {
              strokes: [{ kind: "solid", color: { var: outline } }],
              stroke: { weight, align: "inside", dash: "solid" },
            }
          : {}),
      },
      children: [
        ...(title.trim() === ""
          ? []
          : [
              textLayer(
                { name: `${name} title`, text: title, emphasis: emphasis === "muted" ? "muted" : "default" },
                { style: titleStyles[density], bold: true },
              ),
            ]),
        ...content,
      ],
    }
  },
})
