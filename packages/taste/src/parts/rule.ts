import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const rule = definePart({
  name: "rule",
  group: "container",
  tier: "simple",
  props: {
    name: text("Rule"),
    treatment: choice(["boundary", "table-heading", "table total", "table-divider"], "boundary"),
    side: choice(["top", "bottom"], "top"),
    emphasis,
  },
  variants: emphases,
  settings: {
    tableDivider: { weight: "{part.rule.table.weight}", color: "{part.rule.table.color}" },
    total: { weight: "{part.rule.total.weight}", color: { var: "text" } },
    weight: {
      default: "{part.rule.weight.default}",
      emphasised: "{part.rule.weight.emphasised}",
      muted: "{part.rule.weight.muted}",
    },
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
    faded: "{part.rule.faded}",
  },
  build: ({ name, emphasis, side, treatment }, { weight, colors, faded, total, tableDivider }, content, kit) => {
    if (treatment === "table-divider")
      return {
        type: "frame",
        name,
        props: {
          strokes: [{ kind: "solid", color: tableDivider.color }],
          stroke: { weight: tableDivider.weight, align: "inside", dash: "solid", sides: { b: tableDivider.weight } },
        },
        children: content,
      }
    if (treatment === "table total") {
      return {
        type: "frame",
        name,
        props: {
          strokes: [{ kind: "solid", color: total.color }],
          stroke: {
            weight: total.weight,
            align: "inside",
            dash: "solid",
            sides: { t: total.weight },
          },
        },
        children: content,
      }
    }
    return treatment === "table-heading"
      ? kit.part("header-row", { name, side, emphasis }, { children: content })
      : {
          type: "frame",
          name,
          props: {
            strokes: [
              {
                kind: "solid",
                color: { var: colors[emphasis] },
                ...(emphasis === "emphasised" ? {} : { opacity: faded }),
              },
            ],
            stroke: {
              weight: weight[emphasis],
              align: "inside",
              dash: "solid",
              sides: side === "top" ? { t: weight[emphasis] } : { b: weight[emphasis] },
            },
          },
          children: content,
        }
  },
})
