import { choice, emphasis, emphases, picture, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const maskShapes = ["rectangle", "rounded", "circle"] as const

export const pictureMask = definePart({
  name: "picture-mask",
  group: "media",
  tier: "simple",
  props: {
    name: text("Picture"),
    picture: picture(),
    shape: choice(maskShapes, "rectangle"),
    fit: choice(["fill", "fit"], "fill"),
    emphasis,
  },
  variants: emphases,
  settings: { radius: "{part.picture-mask.radius}", weight: "{part.picture-mask.weight}", empty: "background2" },
  build: ({ name, picture, shape, fit, emphasis }, { radius, weight, empty }) => ({
    type: "shape",
    name,
    props: {
      role: "picture",
      geometry: shape === "circle" ? { kind: "ellipse" } : { kind: "rect" },
      sizing: { w: "fill", h: "fill" },
      radius: shape === "rounded" ? radius : 0,
      fills: [
        picture === ""
          ? { kind: "solid", color: { var: empty } }
          : {
              kind: "image",
              asset: picture,
              fit,
              ...(emphasis === "muted" ? { filters: { saturation: -1 } } : {}),
            },
      ],
      strokes: emphasis === "emphasised" ? [{ kind: "solid", color: { var: "accent1" } }] : [],
      stroke: { weight, align: "inside", dash: "solid" },
    },
  }),
})
