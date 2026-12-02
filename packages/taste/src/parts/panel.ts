import { choice, emphasis, emphases, text, type Emphasis } from "../block-props.js"
import type { Child, TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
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
  titled?: Child,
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
            titled ??
              textLayer(
                { name: `${name} title`, text: title, emphasis: emphasis === "muted" ? "muted" : "default" },
                { style: density === "regular" ? "body2" : "caption", bold: true },
              ),
          ]),
      ...content,
    ],
  }
}

export const panel = definePart({
  name: "panel",
  group: "container",
  tier: "simple",
  props: {
    name: text("Panel"),
    title: text("Revenue streams"),
    density: choice(["regular", "compact", "flow"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    inset: "{part.panel.inset}",
    gap: "{part.panel.gap}",
    compactInset: "{part.panel.inset.compact}",
    compactGap: "{part.panel.gap.compact}",
    radius: "{part.panel.radius}",
    weight: "{part.panel.weight}",
  },
  build: (props, { inset, gap, compactInset, compactGap, radius, weight }, content) => {
    const compact = props.density !== "regular"
    const flow = props.density === "flow"
    return panelLayer(
      props,
      {
        inset: compact ? compactInset : inset,
        gap: flow ? 0 : compact ? compactGap : gap,
        radius: flow ? 0 : radius,
        weight,
      },
      content,
    )
  },
})
