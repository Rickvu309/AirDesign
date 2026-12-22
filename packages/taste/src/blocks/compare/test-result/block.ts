import {
  advise,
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
} from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, columnFrame, noPadding, originBox, plotFrame, rowFrame } from "../../../tree/index.js"
import { niceTicks } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { cardColumns } from "../../../families/tables/index.js"
import {
  axisTicks,
  chartHeader,
  digitsOf,
  shown,
  signed,
  subtitleMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ guardrails: 2 })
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

function intervalOf(kit: Kit, [lower, upper]: Point, effect: number, width: number): Child {
  const markLine = kit.number("{layout.region.testResult.markLine}")
  const boundsLine = kit.number("{layout.region.testResult.boundsLine}")
  const smallest = Math.min(lower, 0)
  const largest = Math.max(upper, 0)
  const range = largest - smallest
  const pad = range * kit.number("{layout.region.testResult.scaleRoom}")
  const digits = Math.min(fixedFacts.testResultFractionDigits, digitsOf([lower, upper]))
  const lowerLabel = signed(lower, digits, "")
  const upperLabel = signed(upper, digits, "")
  const inset = kit.number("{space.200}")
  const plotWidth = width - 2 * inset
  const scale = range + 2 * pad
  const span = ((upper - lower) / scale) * plotWidth
  const labelsFit = span >= (kit.labelSize(lowerLabel).w + kit.labelSize(upperLabel).w) / 2 + inset
  const zeroLineStart = kit.number("{layout.region.testResult.zeroLineStart}")
  const zeroLabel = "No difference"
  const zeroWidth = kit.labelSize(zeroLabel).w
  const ticks =
    range < fixedFacts.chartPrecisionFloor
      ? []
      : axisTicks(niceTicks([smallest, largest])).flatMap((tick) => {
          const at = tick.at
          const label = at > 0 ? `+${tick.text}` : tick.text
          const clearance = (zeroWidth + kit.labelSize(label).w) / 2 + inset
          return at >= smallest && at <= largest && (Math.abs(at) / scale) * plotWidth >= clearance
            ? [{ ...tick, text: label }]
            : []
        })
  return plotFrame(
    "Effect plot",
    {
      box: originBox(width, "{layout.region.testResult.interval.h}"),
      sizing: { w: "fixed", h: "fixed" },
      x: { kind: "linear", min: smallest - pad, max: largest + pad },
      y: { kind: "linear", min: 0, max: 2 },
      padding: { ...noPadding, l: "{space.200}", r: "{space.200}" },
    },
    [
      kit.part("value-axis", {
        name: "Effect axis",
        side: "bottom",
        at: zeroLineStart,
        baseline: "muted",
        mark: "short",
        spacing: "close",
        emphasis: "muted",
        ticks,
      }),
      kit.part(
        "reference-line",
        { name: "No change", orientation: "vertical" },
        {
          plot: {
            x: 0,
            y: [zeroLineStart, kit.number("{layout.region.testResult.zeroLineEnd}")],
          },
        },
      ),
      kit.part("whisker", { name: "Interval" }, { plot: { x: [lower, upper], y: markLine } }),
      kit.part("point", { name: "Estimate" }, { plot: { x: effect, y: markLine } }),
      kit.part(
        "label",
        { name: "Zero", text: zeroLabel, size: "caption", fit: "hug", emphasis: "muted" },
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
  )
}

function readGuardrails(rows: readonly Series[]) {
  if (rows.some(([, values]) => values.length !== arms.length))
    throw new BlockPropertyError(
      "guardrails",
      "Give every guardrail a control and a treatment result, null where there is no data.",
    )
  if (rows.length > rules.guardrails)
    advise(
      "guardrails",
      "block-count",
      `${String(rows.length)} guardrails are more than the ${String(rules.guardrails)} a test result reads well with. Keep the two that could overturn the decision, and put the rest in a table block.`,
    )
  return rows
}

export const testResult = defineBlock({
  name: "test-result",
  evidence: ["Estimates with uncertainty or distributions"],
  purpose: "Report the two arms of an experiment, their results and the precision of the observed effect.",
  guidance:
    "Name the control and treatment and say where and when the test ran. State why it ended. Supply one primary outcome and up to two guardrails, each with results for both arms. The effect is treatment minus control, in the same numerical units. For percentage rates use percentage points for effectUnit. Supply the two interval bounds as absolute differences, and the confidence level separately. Give null for an unknown result or an empty list for unavailable bounds. Use a comparison table or small multiples for three or more arms or more outcomes.",
  layout: "grid",
  fitWidth: true,
  minimum: { w: "{sizing.testResult.minimum.w}", h: "{sizing.testResult.minimum.h}" },
  props: {
    title: text("One-step checkout lifted completion", titleMeaning),
    subtitle: filled("US mobile store, 4–17 May 2026", subtitleMeaning),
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
    _form,
    width,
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
                            box: originBox(0, "{layout.region.testResult.picture.h}"),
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
              text: `${name}: ${value === null ? "No data" : shown(value, digitsOf(values), "")}`,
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
    const preferredWidth = kit.number("{layout.region.testResult.w}")
    const widthShare = Math.min(width ?? preferredWidth, preferredWidth) / preferredWidth
    const intervalWidth = kit.number("{layout.region.testResult.interval.w}") * widthShare
    const estimate: Child[] =
      effect === null || invalid
        ? []
        : [
            columnFrame("Difference", { sizing: { w: "hug", h: "hug" }, gap: "{space.100}" }, [
              kit.part("label", { name: "Comparison", text: "Treatment vs control", size: "small", fit: "hug" }),
              effect === 0
                ? kit.part("label", { name: "Effect", text: shown(effect, digits, effectUnit) })
                : kit.part("delta", {
                    name: "Effect",
                    value: shown(Math.abs(effect), digits, effectUnit),
                    direction: effect > 0 ? "up" : "down",
                    better,
                    mark: "sign",
                    size: "regular",
                    emphasis: bounds === undefined || (bounds[0] <= 0 && bounds[1] >= 0) ? "muted" : "emphasised",
                  }),
            ]),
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
                  columnFrame("Precision", { box: originBox(intervalWidth, 0), sizing: { w: "fixed", h: "hug" } }, [
                    kit.part("label", {
                      name: "Confidence",
                      text: `${confidence} confidence interval`,
                      size: "caption",
                      emphasis: "muted",
                    }),
                    intervalOf(kit, bounds, effect, intervalWidth),
                  ]) satisfies Child,
                ]),
          ]
    return columnFrame(
      "Test result",
      {
        box: originBox("{layout.region.testResult.w}", "{layout.region.testResult.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.group}",
      },
      [
        chartHeader({ title: headline, subtitle: `${measure}: ${subtitle}` }, kit),
        { ...cards, props: { ...cards.props, sizing: { w: "fill", h: "hug" } } },
        rowFrame("Outcome", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}", align: "center-left", wrap: true }, [
          ...(invalid ? [kit.part("tag", { name: "Validity", text: "Sample ratio mismatch" })] : []),
          ...(bounds === undefined ? estimate : estimate.toReversed()),
        ]),
        kit.part("caption", { name: "End of test", text: ended }),
      ],
    )
  },
})
