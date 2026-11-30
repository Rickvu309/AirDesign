import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const keycap = definePart({
  name: "keycap",
  group: "text",
  tier: "simple",
  props: { name: text("Key"), text: text(""), emphasis },
  variants: emphases,
  settings: {
    size: "{part.keycap.size}",
    inset: "{part.keycap.inset}",
    radius: "{part.keycap.radius}",
    edge: "{part.keycap.edge}",
    fill: "background2",
    outlines: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, text, emphasis }, { size, inset, radius, edge, fill, outlines }) => {
    const layer = textLayer({ name, text, emphasis, align: "center" }, { style: "label", alignV: "center" })
    const { props } = layer
    const written = props?.text
    if (typeof written !== "object") throw new Error("keycap: its key name draws as text")
    return {
      ...layer,
      props: {
        ...props,
        box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "hug", h: "fixed", minW: size },
        radius,
        fills: [{ kind: "solid", color: { var: fill } }],
        strokes: [{ kind: "solid", color: { var: outlines[emphasis] } }],
        stroke: { weight: edge, align: "inside", dash: "solid" },
        text: { ...written, resize: "fixed", wrap: "none", padding: { t: 0, r: inset, b: 0, l: inset } },
      },
    }
  },
})
