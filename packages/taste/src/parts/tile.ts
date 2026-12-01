import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const tile = definePart({
  name: "tile",
  group: "container",
  tier: "simple",
  props: { name: text("Tile"), emphasis },
  variants: emphases,
  settings: { fills: { default: "accent1", emphasised: "accent1", muted: "background2" } },
  build: ({ name, emphasis }, { fills }, content) => ({
    type: "frame",
    name,
    props: { fills: [{ kind: "solid", color: { var: fills[emphasis] } }] },
    children: content,
  }),
})
