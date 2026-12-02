import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { directions, lineLayer } from "./line-layer.js"

export const connector = definePart({
  name: "connector",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Connector"),
    from: text(""),
    to: text(""),
    direction: choice(directions, "right"),
    route: choice(["straight", "elbow", "curve"], "straight"),
    label: text(""),
    emphasis,
  },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.connector.weight.default}",
      emphasised: "{part.connector.weight.emphasised}",
      muted: "{part.connector.weight.muted}",
    },
    head: "none",
  },
  build: ({ route, ...props }, look) => lineLayer(props, { ...look, route }),
})
