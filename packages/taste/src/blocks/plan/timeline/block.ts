import { advise, counts, focusIn, items, text, keysOf } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { columnFrame, originBox, rowFrame } from "../../../tree/index.js"

const timelineRules = counts({ fewest: 2, most: 8, listed: 12 })

export const timeline = defineBlock({
  name: "timeline",
  evidence: ["Key dates, decisions or past events"],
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
      { min: 1, max: timelineRules.listed },
    ),
    focus: text(""),
  },
  variants: [],
  build: ({ steps, focus }, kit) => {
    if (steps.length < timelineRules.fewest)
      advise(
        "steps",
        "block-count",
        "One step shows no order. Add the steps around it, or state the date in a sentence.",
      )
    if (steps.length > timelineRules.most)
      advise(
        "steps",
        "block-count",
        `${String(steps.length)} steps are more than the ${String(timelineRules.most)} a timeline reads well with. Keep the steps the title needs, or split the timeline across two slides.`,
      )
    const lit = focusIn(
      "timeline",
      focus,
      steps.map(({ label }) => label),
    )
    const keys = keysOf(steps.map(({ label }) => label))
    return rowFrame(
      "Timeline",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" } },
      steps.map(({ date, label, note }, at) =>
        columnFrame(`Step: ${keys[at]!}`, { sizing: { w: "fill", h: "hug" }, gap: "{space.350}" }, [
          kit.part(
            "time-axis",
            { name: "Track" },
            {
              ...(at === steps.length - 1 && { sizing: { w: "hug", h: "fixed" } }),
              children: [kit.part("milestone", { name: "Marker", emphasis: label === lit ? "emphasised" : "default" })],
            },
          ),
          columnFrame(
            "Words",
            {
              sizing: { w: "fill", h: "hug" },
              gap: "{space.100}",
              padding: { t: 0, r: "{inset.timeline.step}", b: 0, l: 0 },
            },
            [
              kit.part("label", { name: "Date", text: date, size: "small", emphasis: "muted" }),
              kit.part("header", { name: "Label", text: label, size: "small" }),
              kit.part("caption", { name: "Note", text: note }),
            ],
          ),
        ]),
      ),
    )
  },
})
