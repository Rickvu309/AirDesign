import { type Emphasis } from "../block-props.js"
import type { Child, TemplateNode } from "../block-tree.js"
import { textLayer } from "./text-layer.js"

type Density = "regular" | "compact" | "flow"

type PanelLook = {
  readonly inset: `{${string}}`
  readonly gap: `{${string}}` | 0
  readonly radius: `{${string}}` | 0
  readonly weight: `{${string}}`
}

export function panelLayer(
  { name, title, emphasis, density }: { name: string; title: string; emphasis: Emphasis; density: Density },
  { inset, gap, radius, weight }: PanelLook,
  content: readonly Child[],
): TemplateNode {
  return {
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "column",
        gap,
        padding: { t: inset, r: inset, b: inset, l: inset },
        align: "top-left",
      },
      radius,
      fills: [{ kind: "solid", color: { var: "background2" } }],
      ...(emphasis === "emphasised"
        ? {
            strokes: [{ kind: "solid", color: { var: "accent1" } }],
            stroke: { weight, align: "inside", dash: "solid" },
          }
        : {}),
    },
    children: [
      ...(title.trim() === ""
        ? []
        : [
            textLayer(
              { name: `${name} title`, text: title, emphasis: emphasis === "muted" ? "muted" : "default" },
              { style: density === "regular" ? "body2" : "caption", bold: true },
            ),
          ]),
      ...content,
    ],
  }
}
