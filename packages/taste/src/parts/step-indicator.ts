import { BlockPropertyError, choice, emphasis, emphases, filled, keysOf, list, text, whole } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"
import { tickPath } from "./tick-box.js"

export const stepForms = ["dots", "numbers"] as const

type Named = `{${string}}`
type Stage = "done" | "current" | "later"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const sized = (w: Named, h: Named) => ({
  box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
  sizing: { w: "fixed", h: "fixed" } as const,
})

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
    dot: "{part.step-indicator.dot}",
    current: "{part.step-indicator.current}",
    number: "{part.step-indicator.number}",
    tick: "{part.step-indicator.tick}",
    weight: "{part.step-indicator.weight}",
    radius: "{part.step-indicator.radius}",
    words: "label",
    names: "body2",
    stages: { done: "Done", current: "In progress", later: "Not started" },
    inks: {
      done: { default: "text", emphasised: "accent1", muted: "text2" },
      current: { default: "accent1", emphasised: "accent1", muted: "text2" },
      later: { default: "text2", emphasised: "text2", muted: "text2" },
      number: { default: "text", emphasised: "text", muted: "text2" },
    },
    onInk: "background",
  },
  build: ({ name, steps, at, form, noun, labels, emphasis }, settings) => {
    if (steps < 2) throw new BlockPropertyError("steps", "step-indicator: steps must be 2 or more")
    if (at > steps) throw new BlockPropertyError("at", `step-indicator: at must be a step from 1 to ${String(steps)}`)
    if (labels.length > 0 && labels.length !== steps)
      throw new BlockPropertyError(
        "labels",
        `step-indicator: give a name for each of the ${String(steps)} steps, or none`,
      )
    const { gap, space, dot, current, number, tick, weight, radius, words, names, stages, inks, onInk } = settings
    const ink = (stage: Stage | "number") => ({ kind: "solid" as const, color: { var: inks[stage][emphasis] } })
    const outline = { strokes: [ink("later")], stroke: { weight, align: "inside", dash: "solid" } as const }

    const dotted = (stage: Stage, layer: string): TemplateNode => ({
      type: "shape",
      name: layer,
      props: {
        geometry: stage === "current" ? { kind: "rect" } : { kind: "ellipse" },
        ...sized(stage === "current" ? current : dot, dot),
        ...(stage === "current" ? { radius } : {}),
        ...(stage === "later" ? outline : { fills: [ink(stage)] }),
      },
    })

    const numbered = (stage: Stage, layer: string, step: number): TemplateNode => {
      if (stage === "done")
        return {
          type: "frame",
          name: layer,
          props: {
            ...sized(number, number),
            radius,
            fills: [ink("done")],
            layout: { mode: "row", gap: 0, padding: flat, align: "center-center" },
          },
          children: [
            {
              type: "shape",
              name: `${layer} tick`,
              props: {
                geometry: { kind: "path", d: tickPath },
                ...sized(tick, tick),
                fills: [{ kind: "solid", color: { var: onInk } }],
              },
            },
          ],
        }
      const figure = textLayer(
        { name: layer, text: String(step), emphasis: "default", align: "center" },
        {
          style: words,
          figures: "tabular",
          alignV: "center",
          color: { var: stage === "current" ? onInk : inks.number[emphasis] },
          ...(stage === "current" ? { bold: true } : {}),
        },
      )
      const written = figure.props?.text
      if (typeof written !== "object") throw new Error("step-indicator: its number draws as text")
      return {
        ...figure,
        props: {
          ...figure.props,
          ...sized(number, number),
          radius,
          ...(stage === "current" ? { fills: [ink("current")] } : outline),
          text: { ...written, resize: "fixed", wrap: "none", padding: flat },
        },
      }
    }

    const stageOf = (step: number): Stage => (step < at ? "done" : step === at ? "current" : "later")
    const markOf = (step: number) => {
      const layer = `${name} ${String(step)}`
      return form === "dots" ? dotted(stageOf(step), layer) : numbered(stageOf(step), layer, step)
    }
    const position = textLayer(
      { name: `${name} words`, text: `${noun.trim()} ${String(at)} of ${String(steps)}`, emphasis },
      { style: words, figures: "tabular", hug: labels.length === 0 },
    )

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

    const rail = (step: number): TemplateNode => ({
      type: "shape",
      name: `${name} ${String(step)} rail`,
      props: {
        geometry: { kind: "rect" },
        box: { x: 0, y: 0, w: 0, h: weight, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fill", h: "fixed" },
        fills: [ink(step < at ? "done" : "later")],
      },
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
          textLayer(
            { name: `${name} name: ${key}`, text: label, emphasis: emphasis === "muted" ? "muted" : "default" },
            { style: names, ...(stage === "current" ? { bold: true } : {}) },
          ),
          textLayer({ name: `${name} stage: ${key}`, text: stages[stage], emphasis: "muted" }, { style: words }),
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
