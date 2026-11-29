import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"

export const milestone = definePart({
  name: "milestone",
  group: "mark",
  tier: "simple",
  props: { name: text("Marker"), emphasis },
  variants: emphases,
  settings: { size: "{sizing.marker.small}", fills: { default: "text", emphasised: "accent1", muted: "text2" } },
  build: ({ name, emphasis }, { size, fills }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "ellipse" },
      box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
      fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
    },
  }),
})
