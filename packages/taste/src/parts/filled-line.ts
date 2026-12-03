import type { Color } from "@airdesign/doom"
import type { TemplateNode } from "../block-tree.js"

export function filledLine(
  { name, orientation = "horizontal" }: { name: string; orientation?: "horizontal" | "vertical" },
  {
    weight,
    color,
    opacity,
  }: { weight: `{${string}}`; color: Color | `{${string}}`; opacity?: `{${string}}` | undefined },
): TemplateNode {
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      box: { x: 0, y: 0, w: weight, h: weight, rotation: 0, flipH: false, flipV: false },
      sizing: orientation === "horizontal" ? { w: "fill", h: "fixed" } : { w: "fixed", h: "fill" },
      radius: 0,
      fills: [{ kind: "solid", color }],
      ...(opacity === undefined ? {} : { opacity }),
    },
  }
}
