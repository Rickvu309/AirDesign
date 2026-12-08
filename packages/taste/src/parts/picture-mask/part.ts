import type { ColorVar } from "@airdesign/doom"

import { choice, emphasis, emphases, picture, text } from "../../block-props.js"
import type { TemplateProps } from "../../block-tree.js"
import { definePart } from "../define-part.js"

export const maskShapes = ["rectangle", "rounded", "circle"] as const

export function pictureFill(
  picture: string,
  empty: ColorVar,
  fit: "fill" | "fit",
  muted: boolean,
): NonNullable<TemplateProps["fills"]> {
  return [
    picture === ""
      ? { kind: "solid", color: { var: empty } }
      : { kind: "image", asset: picture, fit, ...(muted ? { filters: { saturation: -1 } } : {}) },
  ]
}

export const pictureMask = definePart({
  name: "picture-mask",
  group: "media",
  tier: "simple",
  holds: true,
  props: {
    name: text("Picture"),
    picture: picture(),
    shape: choice(maskShapes, "rectangle"),
    fit: choice(["fill", "fit"], "fill"),
    treatment: choice(["mask", "backdrop"], "mask"),
    emphasis,
  },
  variants: emphases,
  settings: { radius: "{part.picture-mask.radius}", weight: "{part.picture-mask.weight}", empty: "background2" },
  build: ({ name, picture, shape, fit, emphasis, treatment }, { radius, weight, empty }, children) => {
    const fills = pictureFill(picture, empty, fit, emphasis === "muted")
    if (treatment === "backdrop") return { type: "frame", name, props: { role: "picture", fills }, children }
    return {
      type: "shape",
      name,
      props: {
        role: "picture",
        geometry: shape === "circle" ? { kind: "ellipse" } : { kind: "rect" },
        sizing: { w: "fill", h: "fill" },
        radius: shape === "rounded" ? radius : 0,
        fills,
        strokes: emphasis === "emphasised" ? [{ kind: "solid", color: { var: "accent1" } }] : [],
        stroke: { weight, align: "inside", dash: "solid" },
      },
    }
  },
})
