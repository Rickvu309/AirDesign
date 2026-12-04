import { choice, emphasis, emphases, text, whole } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const markerNumber = definePart({
  name: "marker-number",
  group: "annotation",
  tier: "simple",
  props: {
    name: text("Marker"),
    number: whole(1, 99),
    treatment: choice(["badge", "axis", "rank", "letter", "citation"], "badge"),
    letter: choice(["", ..."ABCDEFabcdRL"], ""),
    size: choice(["regular", "large"], "regular"),
    on: choice(["page", "accent"], "page"),
    emphasis,
  },
  variants: emphases,
  settings: {
    plain: {
      axis: { style: "caption", hug: true },
      letter: { style: "body2", size: "{part.marker-number.letter.size}" },
      citation: { style: "body2", lastWordsTogether: true },
      rank: { style: "body2", bold: true, fill: true, alignV: "top" },
    },
    sizes: { regular: "{part.marker-number.size}", large: "{part.marker-number.size.large}" },
    numbers: { regular: { style: "label" }, large: { style: "body2", bold: true } },
    radius: "{part.marker-number.radius}",
    fills: { default: "text", emphasised: "accent1", muted: "background2" },
    inks: {
      default: { var: "background" },
      emphasised: { var: "background" },
      muted: "{part.marker-number.ink.muted}",
    },
  },
  build: ({ name, number, letter, size, on, emphasis, treatment }, { sizes, numbers, radius, fills, inks, plain }) => {
    if (treatment !== "badge") {
      const mark = letter || String(number)
      const suffix = treatment === "letter" || treatment === "citation" ? "." : ""
      return textLayer(
        { name, text: mark + suffix, emphasis },
        {
          ...plain[treatment],
          ...(on === "accent" ? { color: { var: "background" } } : {}),
        },
      )
    }
    const side = sizes[size]
    const layer = textLayer(
      { name, text: letter || String(number), emphasis: "default", align: "center" },
      { ...numbers[size], color: inks[emphasis], figures: "tabular", alignV: "center" },
    )
    const { props } = layer
    const written = props?.text
    if (typeof written !== "object") throw new Error("marker-number: its number draws as text")
    return {
      ...layer,
      props: {
        ...props,
        box: { x: 0, y: 0, w: side, h: side, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        radius,
        fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
        text: { ...written, resize: "fixed", wrap: "none", padding: { t: 0, r: 0, b: 0, l: 0 } },
      },
    }
  },
})
