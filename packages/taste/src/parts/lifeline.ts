import { choice, emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const lifeline = definePart({
  name: "lifeline",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Lifeline"),
    participant: filled("Checkout"),
    segment: choice(["whole", "head", "stem"], "whole"),
    emphasis,
  },
  variants: emphases,
  settings: {
    width: "{part.lifeline.width}",
    length: "{part.lifeline.length}",
    alignedHead: "{part.lifeline.alignedHead}",
    alignedInset: "{part.lifeline.alignedInset}",
    inset: "{part.lifeline.inset}",
    radius: "{part.lifeline.radius}",
    weight: "{part.lifeline.weight}",
    fill: "background2",
    accent: "accent1",
    onAccent: "background",
    line: "text2",
  },
  build: (
    { name, participant, segment, emphasis },
    { width, length, inset, alignedHead, alignedInset, radius, weight, fill, accent, onAccent, line },
  ) => {
    const focused = emphasis === "emphasised"
    const stem = {
      type: "shape",
      name: segment === "stem" ? name : `${name} line`,
      props: {
        geometry: { kind: "path", d: "M0.5 0L0.5 1" },
        box: { x: 0, y: 0, w: weight, h: length, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fill", minH: segment === "stem" ? 0 : length },
        strokes: [{ kind: "solid", color: { var: focused ? accent : line } }],
        stroke: { weight, align: "center", dash: "dash" },
      },
    } as const
    if (segment === "stem") return stem
    const aligned = segment === "head"
    const head = textLayer(
      {
        name: aligned ? `${name} label` : `${name} head`,
        text: participant,
        align: "center",
        emphasis: emphasis === "muted" ? "muted" : "default",
      },
      {
        style: aligned ? "label" : "body2",
        bold: true,
        inset: aligned ? alignedInset : inset,
        color: { var: focused ? onAccent : "text" },
      },
    )
    const surface = { radius, fills: [{ kind: "solid", color: { var: focused ? accent : fill } }] } as const
    if (aligned)
      return {
        type: "frame",
        name,
        props: {
          ...surface,
          box: { x: 0, y: 0, w: 0, h: alignedHead, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fill", h: "fixed" },
          layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
        },
        children: [head],
      }
    return {
      type: "frame",
      name,
      props: {
        box: { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-center" },
      },
      children: [{ ...head, props: { ...head.props, ...surface } }, stem],
    }
  },
})
