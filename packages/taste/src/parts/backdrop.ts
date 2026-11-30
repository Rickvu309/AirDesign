import { emphasis, emphases, picture, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const backdrop = definePart({
  name: "backdrop",
  group: "container",
  tier: "simple",
  props: { name: text("Backdrop"), picture: picture(), emphasis },
  variants: emphases,
  settings: { empty: "background2" },
  build: ({ name, picture, emphasis }, { empty }, content) => ({
    type: "frame",
    name,
    props: {
      role: "picture",
      fills: [
        picture === ""
          ? { kind: "solid", color: { var: empty } }
          : {
              kind: "image",
              asset: picture,
              fit: "fill",
              ...(emphasis === "muted" ? { filters: { saturation: -1 } } : {}),
            },
      ],
    },
    children: content,
  }),
})
