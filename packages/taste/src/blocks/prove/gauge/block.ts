import { advise, BlockPropertyError, reference, text } from "../../../tree/index.js"
import type { Child, LayoutFrame } from "../../../tree/index.js"
import { number } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import {
  chartFrame,
  digitsOf,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const block = "gauge"
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const unknown = "n/a"
const forms = ["regular", "compact"] as const
type Form = (typeof forms)[number]

const dials = {
  regular: { w: "{sizing.gauge}", h: "{sizing.gauge.h}", value: "dial" },
  compact: { w: "{sizing.gauge.small}", h: "{sizing.gauge.small.h}", value: "compact dial" },
} as const

const notes = { above: "Above range", below: "Below range" } as const

type Reading = {
  readonly value: number | null
  readonly minimum: number
  readonly maximum: number
  readonly target: number | null
}

function refused({ minimum, maximum, target }: Reading) {
  if (maximum <= minimum)
    throw new BlockPropertyError(
      "maximum",
      `${block}: the maximum, ${String(maximum)}, must be above the minimum, ${String(minimum)}.`,
    )
  if (target === null)
    advise(
      "target",
      "block-form",
      "with no target a reader cannot tell whether the value is good. Give the target on the scale, or use the KPI block.",
    )
  else if (target < minimum || target > maximum)
    throw new BlockPropertyError(
      "target",
      `${block}: the target, ${String(target)}, is outside the scale from ${String(minimum)} to ${String(maximum)}. Widen the scale to hold it.`,
    )
}

const shareOf = (value: number, { minimum, maximum }: Reading) =>
  Math.min(1, Math.max(0, (value - minimum) / (maximum - minimum)))

const rangeOf = ({ value, minimum, maximum }: Reading) =>
  value === null ? undefined : value > maximum ? notes.above : value < minimum ? notes.below : undefined

function scaleOf(
  ends: readonly [string, string],
  note: string | undefined,
  width: `{${string}}`,
  kit: Kit,
): LayoutFrame {
  return {
    type: "frame",
    name: "Scale",
    props: {
      box: { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "row", gap: "{gap.related}", padding: none, align: "top-center" },
    },
    children: [
      kit.part("label", { name: "Minimum", text: ends[0], emphasis: "muted", size: "caption" }),
      ...(note === undefined ? [] : [kit.part("label", { name: "Range", text: note, size: "caption", fit: "hug" })]),
      kit.part("label", { name: "Maximum", text: ends[1], emphasis: "muted", size: "caption", align: "right" }),
    ],
  }
}

export const gauge = defineBlock({
  name: "gauge",
  evidence: ["One figure and its benchmark or limits"],
  purpose: "Show one measure against fixed limits.",
  guidance:
    'Give one value on a scale with fixed limits, such as a share of capacity or a score out of 100, and its target. The arc fills from the minimum; a value off the scale prints with "above range" or "below range", a missing one as n/a. Several measures go to the bar block, or to target against actual when each has a target; one measure over time to the column or line block; a measure with no fixed maximum, such as revenue, to the KPI block.',
  layout: "plot",
  minimum: { regular: { w: "{sizing.gauge}" }, compact: { w: "{sizing.gauge.minimum.compact.w}" } },
  forms,
  props: {
    title: text("Recycling reached 48%, seven points short of the 55% target", titleMeaning),
    subtitle: text("Household waste reused, recycled or composted in the county, 2025-26, %", subtitleMeaning),
    value: reference(
      48,
      "one number, or null when there is no figure yet; several measures go to the bar block, or to target against actual when each has a target",
    ),
    minimum: number(0, "the bottom of the scale, where the arc starts"),
    maximum: number(
      100,
      "the fixed top of the scale, such as 100 for a percentage or a score; a measure with no fixed top, such as revenue or headcount, goes to the KPI block",
    ),
    target: reference(
      55,
      "the target on the scale, marked on the arc and named under the value; null draws the dial with no target, and a value with no target reads better in the KPI block",
    ),
    targetName: text("Target", "the word before the target, such as Target, Plan, Standard or Safe level"),
    suffix: text("%", suffixMeaning),
  },
  variants: [],
  build: ({ title, subtitle, value, minimum, maximum, target, targetName, suffix }, kit, form: Form) => {
    const reading = { value, minimum, maximum, target }
    refused(reading)
    const digits = digitsOf([value, minimum, maximum, target])
    const said = (each: number) => shown(each, digits, suffix)
    const filled = value === null ? 0 : shareOf(value, reading)
    const dial = dials[form]
    const hole = kit.number("{layout.region.gauge.holeShare}")
    const marks: readonly Child[] = [
      kit.part("track", { name: "Track", shape: "dial", hole }),
      ...(filled === 0
        ? []
        : [kit.part("slice", { name: "Fill", turn: "half", to: filled, hole, emphasis: "emphasised" })]),
      ...(target === null
        ? []
        : [
            kit.part("target-mark", {
              name: "Target",
              orientation: "radial",
              at: shareOf(target, reading),
              hole,
            }),
          ]),
    ]
    const readout: LayoutFrame = {
      type: "frame",
      name: "Reading",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: 0, padding: none, align: "bottom-center" },
        plot: { x: [-hole, hole], y: 0, align: "bottom-center" },
      },
      children: [
        kit.part(
          "value-label",
          { name: "Value", text: value === null ? unknown : said(value), treatment: dial.value },
          { sizing: { w: "hug", h: "hug" } },
        ),
        ...(target === null
          ? []
          : [
              kit.part("threshold-label", {
                name: "Comparison",
                side: "none",
                treatment: "key",
                text: `${targetName} ${said(target)}`,
              }),
            ]),
      ],
    }
    return chartFrame(
      "Gauge",
      "{layout.region.gauge.w}",
      { title, subtitle },
      {
        type: "frame",
        name: "Chart",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: "{space.100}", padding: none, align: "top-center" },
        },
        children: [
          {
            type: "frame",
            name: "Dial",
            props: {
              box: { x: 0, y: 0, w: dial.w, h: dial.h, rotation: 0, flipH: false, flipV: false },
              sizing: { w: "fixed", h: "fixed" },
              layout: {
                mode: "plot",
                x: { kind: "linear", min: -1, max: 1 },
                y: { kind: "linear", min: 0, max: 1 },
                padding: none,
              },
            },
            children: [...marks, readout],
          },
          scaleOf([said(minimum), said(maximum)], rangeOf(reading), dial.w, kit),
        ],
      },
      kit,
    )
  },
  advice: "Shorten the title and subtitle, or give the gauge a wider box.",
})
