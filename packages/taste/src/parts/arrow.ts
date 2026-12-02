import { choice, emphasis, emphases, text } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import { definePart } from "./define-part.js"
import { directions, landings, lineEnds, lineLayer } from "./line-layer.js"

const ports = { thirds: fixedFacts.thirdsInWhole }

export const messageKinds = ["call", "signal", "reply"] as const

export const arrow = definePart({
  name: "arrow",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Arrow"),
    from: text(""),
    to: text(""),
    direction: choice(directions, "right"),
    emphasis,
    heads: choice(["none", "one", "both"], "one"),
    label: text(""),
    ends: choice(lineEnds, "touch"),
    route: choice(["elbow", "straight", "curve"], "elbow"),
    labelPosition: choice(["middle", "near-head"], "middle"),
    departure: choice(landings, "middle"),
    landing: choice(landings, "middle"),
    message: choice(["", ...messageKinds], ""),
    external: choice(["none", "start", "end"], "none"),
  },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.arrow.weight.default}",
      emphasised: "{part.arrow.weight.emphasised}",
      muted: "{part.arrow.weight.muted}",
    },
    head: "triangle",
    gap: "{part.arrow.gap}",
    stemWeight: "{part.arrow.weight.stem}",
    landing: { "first-third": 1 / ports.thirds, "last-third": 2 / ports.thirds },
  },
  build: ({ message, external, route, heads, labelPosition, ...props }, { stemWeight, ...look }, _content, kit) =>
    route === "curve"
      ? kit.part("cycle-arc", { ...props, labelPosition })
      : lineLayer(
          { ...props, heads: heads === "both" ? "both" : "one" },
          {
            ...look,
            route,
            ...(heads === "none" ? { weights: { ...look.weights, default: stemWeight } } : {}),
            ...(message === "" ? {} : { route: "straight", dash: message === "reply" ? "dash" : "solid" }),
            head:
              external === "end"
                ? "circle"
                : message === "signal" || message === "reply"
                  ? "arrow"
                  : heads === "none"
                    ? "none"
                    : look.head,
            ...(external === "start" ? { tail: "circle" } : {}),
          },
        ),
})
