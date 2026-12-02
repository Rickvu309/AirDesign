import { BlockPropertyError, choice, emphasis, emphases, filled, keysOf, list, text, whole } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
import type { stepStates } from "./status-mark.js"

export const stepForms = ["dots", "numbers"] as const

type Stage = (typeof stepStates)[number]

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const stepIndicator = definePart({
  name: "step-indicator",
  group: "wayfinding",
  tier: "simple",
  props: {
    name: text("Steps"),
    steps: whole(4, 9),
    at: whole(3, 9),
    form: choice(stepForms, "dots"),
    noun: filled("Step"),
    labels: list(
      filled(""),
      [],
      9,
      "a name for each step, set under its mark with whether it is done; left empty, the marks follow the words in one row",
    ),
    emphasis,
  },
  variants: emphases,
  settings: {
    gap: "{part.step-indicator.gap}",
    space: "{part.step-indicator.space}",
    stages: { done: "Done", current: "In progress", later: "Not started" },
  },
  build: ({ name, steps, at, form, noun, labels, emphasis }, { gap, space, stages }, _content, kit) => {
    if (steps < 2) throw new BlockPropertyError("steps", "step-indicator: steps must be 2 or more")
    if (at > steps) throw new BlockPropertyError("at", `step-indicator: at must be a step from 1 to ${String(steps)}`)
    if (labels.length > 0 && labels.length !== steps)
      throw new BlockPropertyError(
        "labels",
        `step-indicator: give a name for each of the ${String(steps)} steps, or none`,
      )
    const stageOf = (step: number): Stage => (step < at ? "done" : step === at ? "current" : "later")
    const markOf = (step: number) =>
      kit.part("status-mark", {
        name: `${name} ${String(step)}`,
        treatment: form === "dots" ? "step-dot" : "step-number",
        stepState: stageOf(step),
        step,
        emphasis,
      })
    const position = kit.part("label", {
      name: `${name} words`,
      text: `${noun.trim()} ${String(at)} of ${String(steps)}`,
      emphasis,
      size: "small",
      figures: "tabular",
      fit: labels.length === 0 ? "hug" : "wrap",
    })

    if (labels.length === 0)
      return {
        type: "frame",
        name,
        props: {
          sizing: { w: "hug", h: "hug" },
          layout: { mode: "row", gap, padding: flat, align: "center-left" },
        },
        children: [
          position,
          {
            type: "frame",
            name: `${name} marks`,
            props: {
              sizing: { w: "hug", h: "hug" },
              layout: { mode: "row", gap: space, padding: flat, align: "center-left" },
            },
            children: Array.from({ length: steps }, (_, index) => markOf(index + 1)),
          },
        ],
      }

    const rail = (step: number) =>
      kit.part("track", {
        name: `${name} ${String(step)} rail`,
        emphasis,
        treatment: step < at ? "complete-step" : "pending-step",
      })
    const keys = keysOf(labels)
    const column = (label: string, index: number): TemplateNode => {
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
            emphasis: emphasis === "muted" ? "muted" : "default",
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
  },
})
