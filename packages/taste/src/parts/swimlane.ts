import { choice, emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const swimlane = definePart({
  name: "swimlane",
  group: "container",
  tier: "simple",
  props: {
    name: text("Lane"),
    owner: filled("Finance team", "the team, role or system that owns the lane, on one line"),
    band: choice(["regular", "wide"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    bands: { regular: "{part.swimlane.band}", wide: "{part.swimlane.band.wide}" },
    inset: "{part.swimlane.inset}",
    gap: "{part.swimlane.gap}",
    rule: "{part.swimlane.rule}",
    weight: "{part.swimlane.weight}",
    fills: { default: "background2", emphasised: "accent1", muted: "background2" },
    inks: { default: "text", emphasised: "background", muted: "text2" },
  },
  build: ({ name, owner, band, emphasis }, { bands, inset, gap, rule, weight, fills, inks }, content) => {
    const named = textLayer(
      { name: `${name} owner`, text: owner, emphasis: "default" },
      { style: "caption", bold: true, color: { var: inks[emphasis] }, alignV: "center", inset },
    )
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        strokes: [{ kind: "solid", color: rule }],
        stroke: { weight, align: "inside", dash: "solid", sides: { b: weight } },
        layout: { mode: "row", gap: 0, padding: { t: 0, r: 0, b: weight, l: 0 }, align: "center-left" },
      },
      children: [
        {
          ...named,
          props: {
            ...named.props,
            box: { x: 0, y: 0, w: bands[band], h: 0, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "fill" },
            fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
          },
        },
        {
          type: "frame",
          name: `${name} content`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap, padding: { t: inset, r: inset, b: inset, l: inset }, align: "top-left" },
          },
          children: content,
        },
      ],
    }
  },
})
