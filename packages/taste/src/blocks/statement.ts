import { text } from "../block-props.js"
import { defineBlock } from "./define-block.js"

export const statement = defineBlock({
  name: "statement",
  need: "state",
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
  build: ({ kicker, statement, support }, kit) => ({
    type: "frame",
    name: "Statement",
    props: {
      box: { x: 0, y: 0, w: "{layout.region.statement.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: "{space.350}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      ...(kicker === "" ? [] : [kit.part("kicker", { name: "Kicker", text: kicker, emphasis: "emphasised" })]),
      kit.part("header", { name: "Statement", text: statement, size: "large" }),
      ...(support === "" ? [] : [kit.part("caption", { name: "Support", text: support, size: "body" })]),
    ],
  }),
})
