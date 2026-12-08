import { fraction, text } from "../../../block-props.js"
import { defineBlock } from "../../define-block.js"
import { columnFrame, originBox, plotFrame, rowFrame } from "../../../block-tree.js"

export const shareBox = defineBlock({
  name: "share-box",
  need: "prove",
  evidence: ["A share or count out of a whole", "One total divided into categories or units"],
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
  build: ({ title, share, label, whole }, kit) =>
    columnFrame(
      "Share box",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{space.800}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title })]),
        columnFrame(
          "Share comparison",
          {
            sizing: { w: "fill", h: "hug" },
            gap: "{gap.group}",
          },
          [
            plotFrame(
              "Bar",
              {
                box: originBox(0, "{sizing.shareBox.bar.h}"),
                sizing: { w: "fill", h: "fixed" },
                x: { kind: "linear", min: 0, max: 1 },
                y: { kind: "band", count: 1, share: 1 },
              },
              [
                kit.part("bar", { name: "Share", emphasis: "emphasised" }, { plot: { x: [0, share] } }),
                kit.part("bar", { name: "Rest", tone: "remainder" }, { plot: { x: [share, 1] } }),
              ],
            ),
            rowFrame("Labels", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}", align: "center-left" }, [
              kit.part("value-label", { name: "Share label", text: label, size: "headline", side: "none" }),
              kit.part("label", { name: "Whole label", text: whole, emphasis: "muted", align: "right" }),
            ]),
          ],
        ),
      ],
    ),
})
