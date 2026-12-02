import { focusIn, items, text, keysOf } from "../block-props.js"
import { defineBlock } from "./define-block.js"

export const timeline = defineBlock({
  name: "timeline",
  need: "plan",
  purpose: "Order dated steps.",
  guidance: "Set focus to the label of the step the title is about.",
  layout: "sequence",
  minimum: { w: "{sizing.timeline.minimum.w}" },
  props: {
    steps: items(
      ["date", "label", "note"],
      [
        { date: "Q1 2027", label: "Pilot in two regions", note: "40 stores in the Nordics" },
        { date: "Q2 2027", label: "Review the pilot", note: "Margin and visits against plan" },
        { date: "Q3 2027", label: "Open in Benelux", note: "40 stores, $14M" },
        { date: "Q4 2027", label: "Decide on Germany", note: "Board vote in December" },
        { date: "Q1 2028", label: "Hire in Germany", note: "120 roles in two hubs" },
        { date: "Q2 2028", label: "Open in Germany", note: "First 30 stores" },
      ],
      { min: 2, max: 8 },
    ),
    focus: text(""),
  },
  variants: [],
  build: ({ steps, focus }, kit) => {
    const lit = focusIn(
      "timeline",
      focus,
      steps.map(({ label }) => label),
    )
    const keys = keysOf(steps.map(({ label }) => label))
    return {
      type: "frame",
      name: "Timeline",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: steps.map(({ date, label, note }, at) => ({
        type: "frame",
        name: `Step: ${keys[at]!}`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: "{space.350}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
        },
        children: [
          kit.part(
            "time-axis",
            { name: "Track" },
            {
              children: [kit.part("milestone", { name: "Marker", emphasis: label === lit ? "emphasised" : "default" })],
            },
          ),
          {
            type: "frame",
            name: "Words",
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: {
                mode: "column",
                gap: "{space.100}",
                padding: { t: 0, r: "{inset.timeline.step}", b: 0, l: 0 },
                align: "top-left",
              },
            },
            children: [
              kit.part("label", { name: "Date", text: date, size: "small", emphasis: "muted" }),
              kit.part("header", { name: "Label", text: label, size: "small" }),
              kit.part("caption", { name: "Note", text: note }),
            ],
          },
        ],
      })),
    }
  },
})
