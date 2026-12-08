import { choice, emphasis, emphases, filled, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"
import { columnFrame, originBox, rowFrame } from "../../block-tree.js"

export const swimlane = definePart({
  name: "swimlane",
  group: "container",
  tier: "simple",
  props: {
    name: text("Lane"),
    owner: filled("Finance team", "the team, role or system that owns the lane, on one line"),
    band: choice(["regular", "wide", "regular-solid", "wide-solid"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    bands: { regular: "{part.swimlane.band}", wide: "{part.swimlane.band.wide}" },
    inset: "{part.swimlane.inset}",
    gap: "{part.swimlane.gap}",
    rule: "{part.swimlane.rule}",
    weight: "{part.swimlane.weight}",
    bandTint: "{part.swimlane.band.tint}",
    fills: { default: "background2", emphasised: "accent1", muted: "background2" },
    inks: { default: "text", emphasised: "background", muted: "text2" },
  },
  build: ({ name, owner, band, emphasis }, { bands, inset, gap, rule, weight, bandTint, fills, inks }, content) => {
    const solid = band === "regular-solid" || band === "wide-solid"
    const width = band === "wide" || band === "wide-solid" ? bands.wide : bands.regular
    const open = content.length > 0
    const named = textLayer(
      { name: `${name} owner`, text: owner, emphasis: "default", align: "left" },
      { style: "caption", bold: true, color: { var: inks[emphasis] }, alignV: "center", inset },
    )
    const lane = rowFrame(
      name,
      {
        sizing: { w: open ? "fill" : "hug", h: "hug" },
        padding: { t: 0, r: 0, b: weight, l: 0 },
        align: "center-left",
        ...(open ? {} : { gap }),
      },
      [
        {
          ...named,
          props: {
            ...named.props,
            box: originBox(width, 0),
            sizing: { w: "fixed", h: open ? "fill" : "hug" },
            fills: [
              {
                kind: "solid",
                color: { var: fills[emphasis] },
                ...(solid || emphasis === "emphasised" ? {} : { opacity: bandTint }),
              },
            ],
          },
        },
        ...(open
          ? [
              columnFrame(
                `${name} content`,
                { sizing: { w: "fill", h: "hug" }, gap, padding: { t: inset, r: inset, b: inset, l: inset } },
                content,
              ),
            ]
          : []),
      ],
    )
    return {
      ...lane,
      props: {
        ...lane.props,
        strokes: [{ kind: "solid", color: rule }],
        stroke: { weight, align: "inside", dash: "solid", sides: { b: weight } },
      },
    }
  },
})
