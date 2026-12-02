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
    letter: choice(["", ..."ABCDEFabcdRL"], ""),
    size: choice(["regular", "large"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    sizes: { regular: "{part.marker-number.size}", large: "{part.marker-number.size.large}" },
    numbers: { regular: { style: "label" }, large: { style: "body2", bold: true } },
    radius: "{part.marker-number.radius}",
    fills: { default: "text", emphasised: "accent1", muted: "background2" },
    inks: { default: "background", emphasised: "background", muted: "text2" },
  },
  build: ({ name, number, letter, size, emphasis }, { sizes, numbers, radius, fills, inks }) => {
    const side = sizes[size]
    const layer = textLayer(
      { name, text: letter || String(number), emphasis: "default", align: "center" },
      { ...numbers[size], color: { var: inks[emphasis] }, figures: "tabular", alignV: "center" },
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
