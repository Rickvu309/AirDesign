import { text } from "../../../block-props.js"
import { defineBlock } from "../../define-block.js"
import { columnFrame, originBox } from "../../../block-tree.js"

export const statement = defineBlock({
  name: "statement",
  need: "state",
  evidence: ["One opening claim or question"],
  purpose: "Feature one message.",
  guidance: 'Set `kicker: ""` or `support: ""` to omit that line.',
  layout: "sequence",
  minimum: { w: "{sizing.statement.minimum.w}" },
  props: {
    kicker: text("The ask"),
    statement: text("We need $14M to open 40 stores in Benelux by the end of Q3 2027"),
    support: text("Payback in 26 months at today's Nordic store margins"),
  },
  variants: [],
  build: ({ kicker, statement, support }, kit) =>
    columnFrame(
      "Statement",
      { box: originBox("{layout.region.statement.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{space.350}" },
      [
        ...(kicker === "" ? [] : [kit.part("kicker", { name: "Kicker", text: kicker, emphasis: "emphasised" })]),
        kit.part("header", { name: "Statement", text: statement, size: "large" }),
        ...(support === "" ? [] : [kit.part("caption", { name: "Support", text: support, size: "body" })]),
      ],
    ),
})
