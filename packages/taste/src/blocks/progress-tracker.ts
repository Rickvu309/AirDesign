import { BlockPropertyError, names, text, counts } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const trackerRules = counts({ fewest: 3, most: 7 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const progressTracker = defineBlock({
  name: "progress-tracker",
  need: "plan",
  purpose: "Report where a plan stands.",
  guidance:
    "Three to seven steps that follow one another in a fixed order, each named in one or two words in the same form (Diagnose, Design, Build, Roll out). Set current to the step the plan is in: the steps before it are marked Done with a tick, the current one In progress, the rest Not started, and the block states the position in words, such as Step 3 of 4. Keep activities to phases, dates to milestones and percentages to progress bars; items done in any order belong in a checklist.",
  layout: "sequence",
  minimum: { w: "{sizing.progressTracker.minimum.w}" },
  props: {
    steps: names(["Diagnose", "Design", "Build", "Roll out"], { min: 1, max: 12 }, "different step names, in order"),
    current: text("Build", "the name of the step the plan is in now"),
  },
  variants: [],
  build: ({ steps, current }, kit) => {
    if (steps.length < trackerRules.fewest)
      throw new BlockPropertyError(
        "steps",
        "progress-tracker: give at least three steps. Where a two-step plan stands reads better as a sentence, or as before and after.",
      )
    if (steps.length > trackerRules.most)
      throw new BlockPropertyError(
        "steps",
        "progress-tracker: show at most seven steps. Group them into stages and show the stages, as phases do.",
      )
    const at = steps.indexOf(current)
    if (at < 0)
      throw new BlockPropertyError(
        "current",
        `progress-tracker: set current to the step the plan is in now, one of ${steps.map((step) => JSON.stringify(step)).join(", ")}.`,
      )
    return {
      type: "frame",
      name: "Progress",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.steps.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
      },
      children: [
        kit.part("step-indicator", { name: "Steps", steps: steps.length, at: at + 1, form: "numbers", labels: steps }),
      ],
    }
  },
  advice: "Group the steps into fewer stages.",
})
