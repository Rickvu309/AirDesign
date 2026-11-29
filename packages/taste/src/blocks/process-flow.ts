import { BlockPropertyError, blockRules, focusIn, items, text } from "../block-props.js"
import { defineBlock } from "./definition.js"

const row = (gap: `{${string}}`) =>
  ({ mode: "row", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" }) as const

const rules = blockRules({ roomySteps: 4 })

export const processFlow = defineBlock({
  name: "process-flow",
  need: "Show three to six steps in order, left to right, each joined to the next by an arrow, with who does each step and how under it. Name each step with a verb and its object. `focus` is the current step: it takes the accent, and the steps before it read as done.",
  layout: "sequence",
  props: {
    steps: items(
      ["name", "how"],
      [
        { name: "Take the order", how: "Stores, web and app feed one queue" },
        { name: "Pick and pack", how: "Warehouse team, within two hours" },
        { name: "Hand to carrier", how: "Two carriers, one pickup a day" },
        { name: "Deliver", how: "Next day for 94% of parcels" },
      ],
      { min: 3, max: 6 },
    ),
    focus: text("Pick and pack"),
  },
  variants: [],
  build: ({ steps, focus }, kit) => {
    const names = steps.map(({ name }) => name)
    const twice = names.find((name, at) => names.indexOf(name) !== at)
    if (twice !== undefined)
      throw new BlockPropertyError("steps", `process-flow: two steps are named "${twice}"; give each step its own name`)
    const current = names.indexOf(focusIn("process-flow", focus, names))
    const roomy = steps.length <= rules.roomySteps
    const between = row(roomy ? "{space.1400}" : "{space.900}")
    return {
      type: "frame",
      name: "Process flow",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: "Steps",
          props: { sizing: { w: "fill", h: "hug" }, layout: between },
          children: [
            ...steps.map(({ name }, at) =>
              kit.part(
                "node",
                {
                  name,
                  text: name,
                  tone: at <= current ? "light" : "quiet",
                  emphasis: at === current ? "emphasised" : "default",
                  size: roomy ? "regular" : "small",
                },
                { sizing: { w: "fill", h: "fill", minH: roomy ? "{sizing.step}" : "{sizing.step.small}" } },
              ),
            ),
            ...names
              .slice(1)
              .map((name, at) => kit.part("arrow", { name: `${names[at]!} to ${name}`, from: names[at]!, to: name })),
          ],
        },
        {
          type: "frame",
          name: "Hows",
          props: { sizing: { w: "fill", h: "hug" }, layout: between },
          children: steps.map(({ name, how }) => kit.part("caption", { name: `${name} how`, text: how })),
        },
      ],
    }
  },
})
