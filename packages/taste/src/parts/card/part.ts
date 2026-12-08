import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { cardLayer } from "../card-layer.js"

export const card = definePart({
  name: "card",
  group: "container",
  tier: "simple",
  props: { name: text("Card"), emphasis, corners: choice(["square", "round"], "square") },
  variants: emphases,
  settings: { fill: "background2", outline: "accent1", weight: "{part.card.weight}", radius: "{part.card.radius}" },
  build: ({ corners, ...props }, { radius, ...look }, content) => {
    const layer = cardLayer(props, corners === "round" ? { ...look, radius } : look, content)
    if (props.emphasis !== "emphasised") return layer
    return {
      ...layer,
      props: {
        ...layer.props,
        stroke: { ...layer.props.stroke, sides: { t: look.weight } },
      },
    }
  },
})
