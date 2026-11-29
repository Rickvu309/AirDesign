import { fraction, text } from "../block-props.js"
import { defineBlock } from "./definition.js"

export const shareBox = defineBlock({
  name: "share-box",
  need: "Show one share of a whole as a filled bar, in place of a pie or donut. `share` is the filled part from 0 to 1; write its figure in `label`.",
  layout: "plot",
  props: {
    share: fraction(0.25),
    label: text("Our share: **25%**, $5M"),
    whole: text("Addressable market: $20M"),
  },
  variants: [],
  build: ({ share, label, whole }, kit) => ({
    type: "frame",
    name: "Share box",
    props: {
      box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: "{space.200}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      kit.part("progress-bar", { name: "Bar", share, emphasis: "emphasised" }),
      {
        type: "frame",
        name: "Labels",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "row", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
        },
        children: [
          kit.part("label", { name: "Share label", text: label }),
          kit.part("label", { name: "Whole label", text: whole, emphasis: "muted", align: "right" }),
        ],
      },
    ],
  }),
})
