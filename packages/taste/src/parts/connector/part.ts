import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { anchorSites, directions, lineEnds, lineLayer } from "../line-layer.js"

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
    head: choice(["none", "triangle"], "none"),
    weight: choice(["regular", "thin"], "regular"),
    ends: choice(lineEnds, "touch"),
    fromSite: choice(anchorSites, "direction"),
    toSite: choice(anchorSites, "direction"),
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
    thin: "{part.connector.weight.muted}",
    gap: "{part.connector.gap}",
  },
  build: ({ route, head, weight, ...props }, { thin, ...look }) =>
    lineLayer(props, {
      ...look,
      head,
      route,
      weights: weight === "thin" ? { ...look.weights, default: thin } : look.weights,
    }),
})
