import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"

export const orientation = choice(["horizontal", "vertical"], "horizontal")

export const bar = definePart({
  name: "bar",
  group: "mark",
  tier: "simple",
  props: { name: text("Bar"), emphasis, orientation },
  variants: emphases,
  settings: { lit: "accent1", muted: { color: "text", opacity: "{part.bar.faded}" } },
  build: ({ name, emphasis, orientation }, { lit, muted }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: orientation === "horizontal" ? { w: "fixed", h: "fill" } : { w: "fill", h: "fixed" },
      radius: 0,
      fills: [{ kind: "solid", color: { var: emphasis === "muted" ? muted.color : lit } }],
      ...(emphasis === "muted" ? { opacity: muted.opacity } : {}),
    },
  }),
})
