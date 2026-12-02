import { emphasis, emphases, filled, text, whole } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const footnoteNumber = whole(1, 999)

export const footnote = definePart({
  name: "footnote",
  group: "text",
  tier: "simple",
  props: {
    name: text("Footnote"),
    number: footnoteNumber,
    text: filled("Figures exclude one-time costs."),
    emphasis,
  },
  variants: emphases,
  settings: {
    gap: "{part.footnote.gap}",
    size: "{part.footnote.size}",
    inks: { default: "text2", emphasised: "text", muted: "text2" },
  },
  build: ({ name, number, text, emphasis }, { gap, size, inks }) => {
    const look = { style: "body2", size, color: { var: inks[emphasis] } } as const
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        textLayer(
          { name: `${name} number`, text: `[${String(number)}]`, emphasis: "default" },
          { ...look, hug: true, figures: "tabular", bold: true },
        ),
        textLayer({ name: `${name} text`, text, emphasis: "default" }, { ...look, lastWordsTogether: true }),
      ],
    }
  },
})
