import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"

export const rule = definePart({
  name: "rule",
  group: "container",
  tier: "simple",
  props: {
    name: text("Rule"),
    treatment: choice(["boundary", "table total", "table-divider", "quote"], "boundary"),
    side: choice(["top", "bottom"], "top"),
    emphasis,
  },
  variants: emphases,
  settings: {
    quote: {
      weight: "{part.rule.quote.weight}",
      colors: { default: { var: "text2" }, emphasised: { var: "accent1" }, muted: "{part.rule.quote.color}" },
    },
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
  build: ({ name, emphasis, side, treatment }, { weight, colors, faded, total, tableDivider, quote }, content) => {
    if (treatment === "quote")
      return {
        type: "frame",
        name,
        props: {
          strokes: [{ kind: "solid", color: quote.colors[emphasis] }],
          stroke: { weight: quote.weight, align: "inside", dash: "solid", sides: { l: quote.weight } },
        },
        children: content,
      }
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
    return {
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
