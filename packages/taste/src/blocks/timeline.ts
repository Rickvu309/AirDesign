import { focusIn, items, text, keysOf } from "../block-props.js"
import { defineBlock } from "./define-block.js"
import { columnFrame, gridFrame, originBox } from "../block-tree.js"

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
    return gridFrame(
      "Timeline",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        columns: steps.map(() => ({ fr: 1 })),
        rows: ["hug", "hug", "hug"],
      },
      steps.flatMap(({ date, label, note }, at) => [
        columnFrame(
          `Period: ${keys[at]!}`,
          {
            cell: { row: 0, col: at },
            sizing: { w: "fill", h: "fill" },
            align: "bottom-left",
            padding: { t: 0, r: "{space.500}", b: "{space.150}", l: 0 },
          },
          [kit.part("label", { name: "Date", text: date, size: "small", emphasis: "muted" })],
        ),
        kit.part(
          "time-axis",
          { name: `Track: ${keys[at]!}` },
          {
            cell: { row: 1, col: at },
            ...(at === steps.length - 1 && { sizing: { w: "hug", h: "fixed" } }),
            children: [kit.part("milestone", { name: "Marker", emphasis: label === lit ? "emphasised" : "default" })],
          },
        ),
        columnFrame(
          `Step: ${keys[at]!}`,
          {
            cell: { row: 2, col: at },
            sizing: { w: "fill", h: "hug" },
            gap: "{space.100}",
            padding: { t: "{space.350}", r: "{space.500}", b: 0, l: 0 },
          },
          [
            kit.part("header", { name: "Label", text: label, size: "smaller" }),
            kit.part("caption", { name: "Note", text: note }),
          ],
        ),
      ]),
    )
  },
})
