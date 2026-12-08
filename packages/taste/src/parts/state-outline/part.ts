import { emphasis, emphases, text } from "../../block-props.js"
import { cardLayer } from "../card-layer.js"
import { definePart } from "../define-part.js"

export const stateOutline = definePart({
  name: "state-outline",
  group: "container",
  tier: "simple",
  props: { name: text("State outline"), emphasis },
  variants: emphases,
  settings: {
    fill: "background2",
    outline: "accent1",
    weight: "{part.state-outline.weight}",
    radius: "{part.state-outline.radius}",
  },
  build: (props, settings, content) => cardLayer(props, settings, content),
})
