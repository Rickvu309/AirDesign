import { fraction, text } from "../block-props.js"
import { defineBlock } from "./define-block.js"

export const shareBox = defineBlock({
  name: "share-box",
  need: "prove",
  purpose: "Show part of a whole.",
  guidance: "Write the share as a figure in the label.",
  layout: "plot",
  minimum: { w: "{sizing.shareBox.minimum.w}" },
  props: {
    title: text("", "a finding about the share"),
    share: fraction(0.25),
    label: text("Our share: **25%**, $5M"),
    whole: text("Addressable market: $20M"),
  },
  variants: [],
  build: ({ title, share, label, whole }, kit) => ({
    type: "frame",
    name: "Share box",
    props: {
      box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: "{space.200}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title })]),
      {
        type: "frame",
        name: "Bar",
        props: {
          box: { x: 0, y: 0, w: 0, h: "{sizing.shareBox.bar.h}", rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fill", h: "fixed" },
          layout: {
            mode: "plot",
            x: { kind: "linear", min: 0, max: 1 },
            y: { kind: "band", count: 1, share: 1 },
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: [
          kit.part("bar", { name: "Share", emphasis: "emphasised" }, { plot: { x: [0, share] } }),
          kit.part("bar", { name: "Rest", tone: "remainder" }, { plot: { x: [share, 1] } }),
        ],
      },
      {
        type: "frame",
        name: "Labels",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "row", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
        },
        children: [
          kit.part("value-label", { name: "Share label", text: label, treatment: "share" }),
          kit.part("label", { name: "Whole label", text: whole, emphasis: "muted", align: "right" }),
        ],
      },
    ],
  }),
})
