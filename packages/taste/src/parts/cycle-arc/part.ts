import { choice, emphasis, emphases, text } from "../../block-props.js"
import { fixedFacts } from "../../fixed-facts.js"
import { definePart } from "../define-part.js"
import { directions, landings, lineEnds, lineLayer } from "../line-layer.js"

export const cycleArc = definePart({
  name: "cycle-arc",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Cycle arc"),
    from: text(""),
    to: text(""),
    direction: choice(directions, "right"),
    emphasis,
    label: text(""),
    labelPosition: choice(["middle", "near-head"], "middle"),
    departure: choice(landings, "middle"),
    landing: choice(landings, "middle"),
    ends: choice(lineEnds, "touch"),
  },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.cycle-arc.weight.default}",
      emphasised: "{part.cycle-arc.weight.emphasised}",
      muted: "{part.cycle-arc.weight.muted}",
    },
    head: "triangle",
    route: "curve",
    gap: "{part.cycle-arc.gap}",
    nearHead: "{part.cycle-arc.label.nearHead}",
    landing: { "first-third": 1 / fixedFacts.thirdsInWhole, "last-third": 2 / fixedFacts.thirdsInWhole },
  },
  build: (props, { nearHead, ...settings }, _content, kit) =>
    lineLayer(props, { ...settings, nearHead: kit.number(nearHead) }),
})
