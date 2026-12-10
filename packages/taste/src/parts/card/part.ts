import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { cardLayer } from "../card-layer.js"

export const card = definePart({
  name: "card",
  group: "container",
  tier: "simple",
  props: { name: text("Card"), emphasis, corners: choice(["square", "round"], "square") },
  variants: emphases,
  settings: {
    fill: "background2",
    outline: "accent1",
    weight: "{part.card.weight}",
    radius: "{part.card.radius}",
    tint: "{part.card.tint}",
  },
  build: ({ corners, ...props }, { radius, tint, ...look }, content) => {
    const layer = cardLayer(props, corners === "round" ? { ...look, radius } : look, content)
    if (props.emphasis !== "emphasised") return layer
    return {
      ...layer,
      props: { ...layer.props, fills: [{ kind: "solid", color: { var: look.outline }, opacity: tint }], strokes: [] },
    }
  },
})
