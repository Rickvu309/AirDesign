import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { anchorSites, directions, lineEnds, lineLayer } from "../line-layer.js"
import { routeLayer } from "../route-layer.js"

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
    treatment: choice(["line", "route"], "line"),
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
    route: {
      colors: { default: "text2", emphasised: "accent1", muted: "text2" },
      weights: {
        default: "{part.connector.route.weight}",
        emphasised: "{part.connector.route.lit}",
        muted: "{part.connector.route.weight}",
      },
      failed: "{part.connector.route.failed}",
      radius: "{part.connector.radius}",
      gap: "{part.connector.gap}",
    },
  },
  build: ({ route, head, weight, treatment, ...props }, { thin, route: routeLook, ...look }) =>
    treatment === "route"
      ? routeLayer({ ...props, heads: "one", route }, routeLook)
      : lineLayer(props, {
          ...look,
          head,
          route,
          weights: weight === "thin" ? { ...look.weights, default: thin } : look.weights,
        }),
})
