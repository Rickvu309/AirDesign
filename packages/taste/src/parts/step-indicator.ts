import { BlockPropertyError, choice, emphasis, emphases, filled, text, whole } from "../block-props.js"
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
    inks: {
      done: { default: "text", emphasised: "accent1", muted: "text2" },
      current: { default: "accent1", emphasised: "accent1", muted: "text2" },
      later: { default: "text2", emphasised: "text2", muted: "text2" },
      number: { default: "text", emphasised: "text", muted: "text2" },
    },
    onInk: "background",
  },
  build: ({ name, steps, at, form, noun, emphasis }, settings) => {
    if (steps < 2) throw new BlockPropertyError("steps", "step-indicator: steps must be 2 or more")
    if (at > steps) throw new BlockPropertyError("at", `step-indicator: at must be a step from 1 to ${String(steps)}`)
    const { gap, space, dot, current, number, tick, weight, radius, words, inks, onInk } = settings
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

    const marks = Array.from({ length: steps }, (_, index) => {
      const step = index + 1
      const stage: Stage = step < at ? "done" : step === at ? "current" : "later"
      const layer = `${name} ${String(step)}`
      return form === "dots" ? dotted(stage, layer) : numbered(stage, layer, step)
    })

    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: { mode: "row", gap, padding: flat, align: "center-left" },
      },
      children: [
        textLayer(
          { name: `${name} words`, text: `${noun.trim()} ${String(at)} of ${String(steps)}`, emphasis },
          { style: words, figures: "tabular", hug: true },
        ),
        {
          type: "frame",
          name: `${name} marks`,
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: { mode: "row", gap: space, padding: flat, align: "center-left" },
          },
          children: marks,
        },
      ],
    }
  },
})
