import { BlockPropertyError, choice, focusIn, items, keysOf, text, counts } from "../block-props.js"
import { drawBlock, type Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

const row = (gap: `{${string}}`) =>
  ({ mode: "row", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" }) as const

const rules = counts({ roomySteps: 4 })

export const processFlow = defineBlock({
  name: "process-flow",
  need: "explain",
  purpose: "Connect process steps.",
  guidance:
    "Name each step with a verb and its object. Focus marks the current step and the preceding steps read as done. Choose chevron for a continuous row of steps.",
  layout: "sequence",
  minimum: { w: "{sizing.processFlow.minimum.w}" },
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
    variant: choice(["arrows", "chevron"], "arrows"),
  },
  variants: ["chevron"],
  build: ({ steps, focus, variant }, kit) => {
    const names = steps.map(({ name }) => name)
    const twice = names.find((name, at) => names.indexOf(name) !== at)
    if (twice !== undefined)
      throw new BlockPropertyError("steps", `process-flow: two steps are named "${twice}"; give each step its own name`)
    const current = names.indexOf(focusIn("process-flow", focus, names))
    const roomy = steps.length <= rules.roomySteps
    const chevrons = variant === "chevron"
    const between = row(chevrons ? "{space.050}" : roomy ? "{space.1400}" : "{space.900}")
    const keys = keysOf(names)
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
            ...steps.map(({ name }, at) => {
              const step = {
                name: keys[at]!,
                text: name,
                tone: at <= current ? "light" : "quiet",
                emphasis: at === current ? "emphasised" : "default",
              }
              if (chevrons) {
                const first = at === 0
                const chevron = kit.part("chevron", { ...step, tail: first ? "flat" : "notched" })
                return drawBlock({
                  ...chevron,
                  props: { ...chevron.props, geometry: { kind: "preset", name: first ? "homePlate" : "chevron" } },
                })
              }
              const tone = at < current ? "soft" : step.tone
              return kit.part(
                "node",
                { ...step, tone, textPart: "label", size: roomy ? "regular" : "small" },
                { sizing: { w: "fill", h: "fill", minH: roomy ? "{sizing.step}" : "{sizing.step.small}" } },
              )
            }),
            ...(chevrons
              ? []
              : keys
                  .slice(1)
                  .map((key, at) =>
                    kit.part("flow-arrow", { name: `${keys[at]!} to ${key}`, from: keys[at]!, to: key }),
                  )),
          ],
        },
        {
          type: "frame",
          name: "Hows",
          props: { sizing: { w: "fill", h: "hug" }, layout: between },
          children: steps.map(({ how }, at): Child => {
            const caption = kit.part("caption", { name: `${keys[at]!} how`, text: how })
            return chevrons
              ? {
                  type: "frame",
                  name: `${keys[at]!} detail`,
                  props: {
                    sizing: { w: "fill", h: "hug" },
                    layout: {
                      mode: "column",
                      gap: 0,
                      padding: { t: 0, r: "{space.200}", b: 0, l: 0 },
                      align: "top-left",
                    },
                  },
                  children: [caption],
                }
              : caption
          }),
        },
      ],
    }
  },
})
