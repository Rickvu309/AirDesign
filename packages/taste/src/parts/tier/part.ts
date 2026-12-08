import { choice, emphasis, emphases, fraction, text } from "../../block-props.js"
import { definePart } from "../define-part.js"

export const tier = definePart({
  name: "tier",
  group: "mark",
  tier: "simple",
  props: { name: text("Tier"), taper: fraction(0), narrows: choice(["down", "up"], "down"), emphasis },
  variants: emphases,
  settings: { fills: { default: "accent1", emphasised: "accent1", muted: "background2" } },
  build: ({ name, taper, narrows, emphasis }, { fills }) => ({
    type: "shape",
    name,
    props: {
      geometry: {
        kind: "path",
        d:
          narrows === "down"
            ? `M0 0 L1 0 L${String(1 - taper)} 1 L${String(taper)} 1 Z`
            : `M${String(taper)} 0 L${String(1 - taper)} 0 L1 1 L0 1 Z`,
      },
      sizing: { w: "fill", h: "fill" },
      fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
    },
  }),
})
