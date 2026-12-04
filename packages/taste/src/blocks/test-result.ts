import {
  BlockPropertyError,
  choice,
  filled,
  gridMost,
  keysOf,
  list,
  picture,
  reference,
  series,
  text,
  type Point,
  type Series,
  counts,
} from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { cardColumns } from "./card-columns.js"
import { chartHeader, digitsOf, shown, signed, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ guardrails: 2 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const arms = ["Control", "Treatment"] as const

function orderedInterval(values: readonly (number | null)[], effect: number | null): Point | undefined {
  if (values.length === 0 || effect === null) return undefined
  const [lower, upper] = values
  if (values.length !== 2 || lower == null || upper == null || lower >= upper || lower > effect || upper < effect)
    throw new BlockPropertyError(
      "interval",
      "Give two increasing interval bounds in effect units, including the estimated effect, or leave the interval empty.",
    )
  return [lower, upper]
}

function intervalOf(kit: Kit, [lower, upper]: Point, effect: number): Child {
  const markLine = kit.number("{layout.region.testResult.markLine}")
  const boundsLine = kit.number("{layout.region.testResult.boundsLine}")
  const smallest = Math.min(lower, 0)
  const largest = Math.max(upper, 0)
  const pad = (largest - smallest) * kit.number("{layout.region.testResult.scaleRoom}")
  const digits = Math.min(fixedFacts.testResultFractionDigits, digitsOf([lower, upper]))
  const lowerLabel = signed(lower, digits, "")
  const upperLabel = signed(upper, digits, "")
  const inset = kit.number("{space.200}")
  const plotWidth = kit.number("{layout.region.testResult.interval.w}") - 2 * inset
  const span = ((upper - lower) / (largest - smallest + 2 * pad)) * plotWidth
  const labelsFit = span >= (kit.labelSize(lowerLabel).w + kit.labelSize(upperLabel).w) / 2 + inset
  return {
    type: "frame",
    name: "Effect plot",
    props: {
      box: {
        x: 0,
        y: 0,
        w: "{layout.region.testResult.interval.w}",
        h: "{layout.region.testResult.interval.h}",
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fixed", h: "fixed" },
      layout: {
        mode: "plot",
        x: { kind: "linear", min: smallest - pad, max: largest + pad },
        y: { kind: "linear", min: 0, max: 2 },
        padding: { ...flat, l: "{space.200}", r: "{space.200}" },
      },
    },
    children: [
      kit.part(
        "reference-line",
        { name: "No change", orientation: "vertical" },
        {
          plot: {
            x: 0,
            y: [
              kit.number("{layout.region.testResult.zeroLineStart}"),
              kit.number("{layout.region.testResult.zeroLineEnd}"),
            ],
          },
        },
      ),
      kit.part("whisker", { name: "Interval" }, { plot: { x: [lower, upper], y: markLine } }),
      kit.part("point", { name: "Estimate" }, { plot: { x: effect, y: markLine } }),
      kit.part(
        "label",
        { name: "Zero", text: "No difference", size: "caption", fit: "hug", emphasis: "muted" },
        { plot: { x: 0, y: kit.number("{layout.region.testResult.zeroLabelLine}") } },
      ),
      kit.part(
        "value-label",
        { name: "Lower bound", text: lowerLabel, side: labelsFit ? "inside" : "left" },
        { plot: { x: lower, y: boundsLine } },
      ),
      kit.part(
        "value-label",
        { name: "Upper bound", text: upperLabel, side: labelsFit ? "inside" : "right" },
        { plot: { x: upper, y: boundsLine } },
      ),
    ],
  }
}

function readGuardrails(rows: readonly Series[]) {
  if (rows.length > rules.guardrails || rows.some(([, values]) => values.length !== arms.length))
    throw new BlockPropertyError(
      "guardrails",
      "Give at most two guardrails with a value per arm. Use a comparison table for more outcomes.",
    )
  return rows
}

export const testResult = defineBlock({
  name: "test-result",
  need: "compare",
  purpose: "Report the two arms of an experiment, their results and the precision of the observed effect.",
  guidance:
    "Name the control and treatment and say where and when the test ran. State why it ended. Supply one primary outcome and up to two guardrails, each with results for both arms. The effect is treatment minus control, in the same numerical units. For percentage rates use percentage points for effectUnit. Supply the two interval bounds as absolute differences, and the confidence level separately. Give null for an unknown result or an empty list for unavailable bounds. Use a comparison table or small multiples for three or more arms or more outcomes.",
  layout: "grid",
  minimum: { w: "{sizing.testResult.minimum.w}", h: "{sizing.testResult.minimum.h}" },
  props: {
    title: text("One-step checkout lifted completion", titleMeaning),
    subtitle: filled("US mobile store · 4–17 May 2026", subtitleMeaning),
    ended: filled("Ended at the planned sample size", "why the test stopped, including whether it ended early"),
    measure: filled("Checkout completion rate", "one primary outcome reported by both arms"),
    control: filled("Two-step checkout", "the version the treatment was compared with"),
    treatment: filled("One-step checkout", "the change being tested"),
    controlPicture: picture(),
    treatmentPicture: picture(),
    controlResult: reference(61.2),
    treatmentResult: reference(63.8),
    unit: text("%", "unit after each arm result"),
    effectUnit: text(" percentage points", "unit after the absolute difference and interval"),
    better: choice(["up", "down"], "up"),
    confidence: filled("95%", "confidence level for the interval"),
    interval: list(
      reference(null),
      [1.2, 4],
      gridMost.columns,
      "two confidence interval bounds, or [] when unavailable",
    ),
    sampleRatioMismatch: choice(["yes", "no"], "no"),
    guardrails: series(
      [],
      { min: 0, max: gridMost.rows },
      "guardrails as [label with unit, [control result, treatment result]], null where there is no data",
    ),
  },
  variants: [],
  build: (
    {
      title,
      subtitle,
      ended,
      measure,
      control,
      treatment,
      controlPicture,
      treatmentPicture,
      controlResult,
      treatmentResult,
      unit,
      effectUnit,
      better,
      confidence,
      interval,
      sampleRatioMismatch,
      guardrails,
    },
    kit,
  ) => {
    const values = [controlResult, treatmentResult]
    const digits = Math.min(fixedFacts.testResultFractionDigits, digitsOf(values))
    const effect =
      controlResult === null || treatmentResult === null
        ? null
        : Number((treatmentResult - controlResult).toFixed(digits))
    const invalid = sampleRatioMismatch === "yes"
    const bounds = invalid ? undefined : orderedInterval(interval, effect)
    const guardrailRows = readGuardrails(guardrails)
    const guardrailKeys = keysOf(guardrailRows.map(([name]) => name))
    const pictures = [controlPicture, treatmentPicture]
    const variants = [control, treatment]
    const cards = cardColumns(kit, {
      name: "Experiment arms",
      keys: arms,
      joined: false,
      gutter: kit.number("{layout.region.testResult.gutterShare}"),
      rows: [
        {
          name: "Version",
          cells: arms.map((arm, at) => [
            kit.part("label", { name: "Arm", text: arm, size: "small", emphasis: "muted" }),
            kit.part("header", { name: "Variant", text: variants[at], size: "smaller" }),
          ]),
        },
        ...(pictures.some(Boolean)
          ? [
              {
                name: "Screens",
                close: true,
                cells: pictures.map((picture): readonly Child[] =>
                  picture === ""
                    ? []
                    : [
                        kit.part(
                          "picture-mask",
                          { name: "Screenshot", picture, fit: "fit" },
                          {
                            box: {
                              x: 0,
                              y: 0,
                              w: 0,
                              h: "{layout.region.testResult.picture.h}",
                              rotation: 0,
                              flipH: false,
                              flipV: false,
                            },
                            sizing: { w: "fill", h: "fixed" },
                          },
                        ),
                      ],
                ),
              },
            ]
          : []),
        {
          name: "Primary result",
          close: true,
          cells: values.map((value) => [
            value === null
              ? kit.part("label", { name: "Result", text: "Insufficient data", emphasis: "muted" })
              : kit.part("big-number", { name: "Result", text: shown(value, digits, unit), size: "medium" }),
          ]),
        },
        ...guardrailRows.map(([name, values], at) => ({
          name: `Guardrail: ${guardrailKeys[at]!}`,
          close: true,
          cells: values.map((value) => [
            kit.part("label", {
              name: "Guardrail",
              text: `${name} · ${value === null ? "No data" : shown(value, digitsOf(values), "")}`,
              size: "small",
            }),
          ]),
        })),
      ],
    })
    const headline = invalid
      ? "Assignment imbalance makes this test unreliable"
      : effect === null
        ? "Insufficient data to compare the versions"
        : title
    const estimate: Child[] =
      effect === null || invalid
        ? []
        : [
            {
              type: "frame",
              name: "Difference",
              props: {
                sizing: { w: "hug", h: "hug" },
                layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
              },
              children: [
                kit.part("label", { name: "Comparison", text: "Treatment vs control", size: "small", fit: "hug" }),
                effect === 0
                  ? kit.part("label", { name: "Effect", text: shown(effect, digits, effectUnit) })
                  : kit.part("delta", {
                      name: "Effect",
                      value: shown(Math.abs(effect), digits, effectUnit),
                      direction: effect > 0 ? "up" : "down",
                      better,
                      mark: "sign",
                      size: "small",
                      emphasis: bounds === undefined || (bounds[0] <= 0 && bounds[1] >= 0) ? "muted" : "emphasised",
                    }),
              ],
            },
            ...(bounds === undefined
              ? [
                  kit.part("label", {
                    name: "Precision",
                    text: "Interval unavailable",
                    size: "caption",
                    emphasis: "muted",
                  }),
                ]
              : [
                  {
                    type: "frame",
                    name: "Precision",
                    props: {
                      box: {
                        x: 0,
                        y: 0,
                        w: "{layout.region.testResult.interval.w}",
                        h: 0,
                        rotation: 0,
                        flipH: false,
                        flipV: false,
                      },
                      sizing: { w: "fixed", h: "hug" },
                      layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
                    },
                    children: [
                      kit.part("label", {
                        name: "Confidence",
                        text: `${confidence} confidence interval`,
                        size: "caption",
                        emphasis: "muted",
                      }),
                      intervalOf(kit, bounds, effect),
                    ],
                  } satisfies Child,
                ]),
          ]
    return {
      type: "frame",
      name: "Test result",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.testResult.w}",
          h: "{layout.region.testResult.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        chartHeader({ title: headline, subtitle: `${measure} · ${subtitle}` }, kit),
        { ...cards, props: { ...cards.props, sizing: { w: "fill", h: "hug" } } },
        {
          type: "frame",
          name: "Outcome",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "center-left", wrap: true },
          },
          children: [
            ...(invalid ? [kit.part("tag", { name: "Validity", text: "Sample ratio mismatch" })] : []),
            ...(bounds !== undefined && effect !== null && effect > 0 ? estimate.toReversed() : estimate),
          ],
        },
        kit.part("caption", { name: "End of test", text: ended }),
      ],
    }
  },
})
