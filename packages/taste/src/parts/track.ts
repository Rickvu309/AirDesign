import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const track = definePart({
  name: "track",
  group: "scale",
  tier: "simple",
  props: { name: text("Track"), emphasis },
  variants: emphases,
  settings: {
    thickness: "{part.track.thickness}",
    radius: "{part.track.radius}",
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
    faded: "{part.track.faded}",
  },
  build: ({ name, emphasis }, { thickness, radius, colors, faded }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      box: { x: 0, y: 0, w: 0, h: thickness, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fill", h: "fixed" },
      radius,
      fills: [
        {
          kind: "solid",
          color: { var: colors[emphasis] },
          ...(emphasis === "emphasised" ? {} : { opacity: faded }),
        },
      ],
    },
  }),
})
