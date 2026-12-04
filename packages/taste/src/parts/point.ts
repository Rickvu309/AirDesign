import type { Color, ColorVar } from "@airdesign/doom"
import type { TemplateNode } from "../block-tree.js"
import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { tagBadge } from "./tag.js"

type PointLook = {
  readonly size: `{${string}}`
  readonly paint: { readonly color: Color | `{${string}}` }
  readonly edge: { readonly weight: `{${string}}`; readonly color: ColorVar }
}

export function solidPoint(name: string, { size, paint, edge }: PointLook): TemplateNode {
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "ellipse" },
      box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
      fills: [{ kind: "solid", ...paint }],
      strokes: [{ kind: "solid", color: { var: edge.color } }],
      stroke: { weight: edge.weight, align: "outside", dash: "solid" },
    },
  }
}

export const point = definePart({
  name: "point",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Point"),
    treatment: choice(["dot", "pin", "label"], "dot"),
    text: text(""),
    emphasis,
    fill: choice(["solid", "ring"], "solid"),
    shape: choice(["circle", "square", "diamond"], "circle"),
    tone: choice(["accent", "ink", "negative"], "accent"),
  },
  variants: emphases,
  settings: {
    diamond: { inset: "{part.point.diamond}", color: { var: "accent1" } },
    tag: {
      fills: { default: "background2", emphasised: "accent1", muted: "background2" },
      inks: { default: "text", emphasised: "background", muted: "text2" },
      across: "{part.point.tag.inset.x}",
      down: "{part.point.tag.inset.y}",
      radius: "{part.point.tag.radius}",
    },
    pin: "{part.point.pin}",
    size: "{part.point.size}",
    ring: "{part.point.ring}",
    edge: { weight: "{part.point.edge}", color: "background" },
    ink: { color: { var: "text" } },
    alert: { color: { var: "negative" } },
    inks: {
      default: { color: { var: "accent1" } },
      emphasised: { color: { var: "accent1" } },
      muted: { color: "{part.point.muted}" },
    },
  },
  build: (
    { name, emphasis, fill, shape, tone, treatment, text },
    { size, ring, edge, ink, inks, alert, pin, tag, diamond },
  ) => {
    if (treatment === "label" && text.trim() !== "") return tagBadge({ name, words: text, emphasis }, tag)
    if (treatment === "pin")
      return {
        type: "shape",
        name,
        props: {
          geometry: { kind: "ellipse" },
          box: { x: 0, y: 0, w: pin, h: pin, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          fills: [{ kind: "solid", color: { var: emphasis === "emphasised" ? "accent1" : "text" } }],
        },
      }
    const paint = tone === "ink" ? ink : tone === "negative" ? alert : inks[emphasis]
    if (shape === "diamond")
      return {
        type: "shape",
        name,
        props: {
          geometry: { kind: "preset", name: "diamond" },
          box: { x: 0, y: 0, w: diamond.inset, h: diamond.inset, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          fills: [{ kind: "solid", color: diamond.color }],
        },
      }
    if (shape === "square")
      return {
        type: "shape",
        name,
        props: { geometry: { kind: "rect" }, radius: 0, fills: [{ kind: "solid", ...paint }] },
      }
    if (fill === "solid") return solidPoint(name, { size, paint, edge })
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "ellipse" },
        box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        fills: [],
        strokes: [{ kind: "solid", ...paint }],
        stroke: { weight: ring, align: "inside", dash: "solid" },
      },
    }
  },
})
