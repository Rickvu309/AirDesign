import type { LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import type { stepStates } from "../parts/status-mark.js"
import { BlockPropertyError, filled, keysOf, names, text, counts } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const trackerRules = counts({ fewest: 3, most: 7 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const stepName = filled("")

type Stage = (typeof stepStates)[number]
const stages = { done: "Done", current: "In progress", later: "Not started" }

function stepIndicator(kit: Kit, labels: readonly string[], at: number): LayoutFrame {
  const name = "Steps"
  const steps = labels.length
  const gap = "{part.step-indicator.gap}"
  const space = "{part.step-indicator.space}"
  const stageOf = (step: number): Stage => (step < at ? "done" : step === at ? "current" : "later")
  const markOf = (step: number) =>
    kit.part("status-mark", {
      name: `${name} ${String(step)}`,
      treatment: "step-number",
      stepState: stageOf(step),
      step,
    })
  const position = kit.part("label", {
    name: `${name} words`,
    text: `Step ${String(at)} of ${String(steps)}`,
    size: "small",
    figures: "tabular",
    fit: "wrap",
  })

  const rail = (step: number) =>
    kit.part("track", {
      name: `${name} ${String(step)} rail`,
      treatment: step < at ? "complete-step" : "pending-step",
    })
  const keys = keysOf(labels)
  const column = (label: string, index: number): LayoutFrame => {
    const step = index + 1
    const stage = stageOf(step)
    const key = keys[index]!
    return {
      type: "frame",
      name: `${name} step: ${key}`,
      props: {
        cell: { row: 0, col: index },
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: space, padding: flat, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: `${name} track: ${key}`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap: space, padding: flat, align: "center-left" },
          },
          children: [markOf(step), ...(step < steps ? [rail(step)] : [])],
        },
        kit.part("label", {
          name: `${name} name: ${key}`,
          text: label,
          size: "body2",
          weight: stage === "current" ? "bold" : "regular",
        }),
        kit.part("label", { name: `${name} stage: ${key}`, text: stages[stage], size: "small", emphasis: "muted" }),
      ],
    }
  }
  return {
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap, padding: flat, align: "top-left" },
    },
    children: [
      position,
      {
        type: "frame",
        name: `${name} marks`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "grid",
            columns: labels.map(() => ({ fr: 1 })),
            rows: ["hug"],
            gap: space,
            padding: flat,
          },
        },
        children: labels.map(column),
      },
    ],
  }
}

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
    if (!steps.every(stepName.accepts))
      throw new BlockPropertyError(
        "labels",
        "step-indicator: labels must be a name for each step, set under its mark with whether it is done; left empty, the marks follow the words in one row",
      )
    return {
      type: "frame",
      name: "Progress",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.steps.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
      },
      children: [stepIndicator(kit, steps, at + 1)],
    }
  },
  advice: "Group the steps into fewer stages.",
})
