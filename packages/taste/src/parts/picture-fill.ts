import type { ColorVar } from "@airdesign/doom"
import type { TemplateProps } from "../block-tree.js"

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
