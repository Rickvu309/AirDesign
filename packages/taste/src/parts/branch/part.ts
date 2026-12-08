import { isCardinality, lineArrowheads } from "@airdesign/doom"

import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { anchorSites, directions, lineLayer } from "../line-layer.js"

const ends = ["none", ...lineArrowheads.filter(isCardinality)] as const

export const branch = definePart({
  name: "branch",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Branch"),
    from: text(""),
    to: text(""),
    direction: choice(directions, "right"),
    emphasis,
    label: text(""),
    dash: choice(["solid", "dash"], "solid"),
    weight: choice(["default", "cardinality"], "default"),
    fromCardinality: choice(ends, "none"),
    toCardinality: choice(ends, "none"),
    route: choice(["elbow", "straight"], "elbow"),
    fromSite: choice(anchorSites, "direction"),
    toSite: choice(anchorSites, "direction"),
  },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    cardinalityWeight: "{part.branch.weight.cardinality}",
    weights: {
      default: "{part.branch.weight.default}",
      emphasised: "{part.branch.weight.emphasised}",
      muted: "{part.branch.weight.muted}",
    },
  },
  build: ({ dash, route, weight, fromCardinality, toCardinality, ...props }, { cardinalityWeight, ...look }) =>
    lineLayer(props, {
      ...look,
      ...(weight === "cardinality" ? { weights: { ...look.weights, default: cardinalityWeight } } : {}),
      dash,
      route,
      tail: fromCardinality,
      head: toCardinality,
    }),
})
