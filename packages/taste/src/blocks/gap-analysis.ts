import { BlockPropertyError, blockRules, choice, keysOf, text } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { niceTicks } from "../nice-ticks.js"
import type { Kit } from "../parts/define-part.js"
import { targetRows } from "../target-rows-property.js"
import {
  acrossLabels,
  chartFrame,
  digitsOf,
  shown,
  subtitleMeaning,
  suffixMeaning,
  swatchKey,
  titleMeaning,
} from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = blockRules({
  most: 6,
  minWidth: 960,
  minHeight: 270,
  extraRow: 82,
  current: 0.26,
  target: 0.74,
  thickness: 0.11,
  gap: 0.5,
  gapThickness: 0.025,
})
const flat = { t: 0, r: 0, b: 0, l: 0 }
const missing = "x"
const series = ["Current", "Target"] as const

function legend(kit: Kit): LayoutFrame {
  const key = swatchKey(
    series.map((name) => ({
      key: name,
      name: `Legend: ${name}`,
      words: name,
      swatch: name === "Current" ? { emphasis: "emphasised" } : { emphasis: "muted", shade: "light" },
    })),
    kit,
  )
  return { ...key, props: { ...key.props, sizing: { w: "hug", h: "hug" } } }
}

export const gapAnalysis = defineBlock({
  name: "gap-analysis",
  need: "compare",
  purpose: "Show how far each outcome is from its target.",
  guidance:
    "Give 1 to 6 rows with current and target in the same nonnegative unit. Set better to lower for measures such as wait time. Give null where a value is unavailable. Use the table block for more rows or mixed units, or the variance chart to show just the gaps.",
  layout: "plot",
  minimum: ({ rows }) => ({ w: rules.minWidth, h: rules.minHeight + Math.max(0, rows.length - 2) * rules.extraRow }),
  props: {
    title: text("Harbor needs to cut wait time by 14 minutes", titleMeaning),
    subtitle: text("Median dispatch wait (min) by depot, April 2026 · Illustrative", subtitleMeaning),
    rows: {
      ...targetRows([
        ["Harbor", 39, 25],
        ["North", 21, 25],
        ["Central", 25, 25],
        ["East", null, 25],
      ]),
      type: "a list of 1 to 6 [name, current, target] rows in one unit, with nonnegative numbers or null. Use the table block for more rows or mixed units",
    },
    suffix: text(" min", suffixMeaning),
    better: choice(["higher", "lower"], "lower"),
  },
  variants: [],
  build: ({ title, subtitle, rows, suffix, better }, kit) => {
    if (rows.length > rules.most)
      throw new BlockPropertyError(
        "rows",
        "Use the table block for more than six rows, or split the gap analysis across slides.",
      )
    const values = rows.flatMap(([, current, target]) => [current, target])
    const available = values.filter((value) => value !== null)
    if (available.some((value) => value < 0))
      throw new BlockPropertyError(
        "rows",
        "Give nonnegative values in one unit, or use a variance chart for signed values.",
      )
    const ticks = niceTicks(available)
    const digits = digitsOf(values)
    const printed = (n: number) => shown(n, digits, suffix)
    const position = rows.length
    const keys = keysOf(rows.map(([name]) => name))
    const marks: Child[] = rows.flatMap(([name, current, target], index) => {
      const key = keys[index]!
      const row = position - index
      const gap = current === null || target === null ? null : current - target
      const ahead = gap !== null && (better === "lower" ? gap < 0 : gap > 0)
      const gapSeries = (current ?? 0) > (target ?? 0) ? "Current" : "Target"
      const gapLabel = kit.part("label", {
        name: `Gap: ${key}`,
        text:
          gap === null
            ? "Not comparable"
            : gap === 0
              ? `Met · ${printed(0)}`
              : `${ahead ? "Ahead" : "Shortfall"} · ${printed(Math.abs(gap))}`,
        emphasis: gap === null ? "muted" : "emphasised",
        size: "caption",
        fit: "hug",
      })
      const barAndValue = (kind: (typeof series)[number], value: number | null, y: number): Child[] => {
        const besideGap = kind === gapSeries
        const amount = { name: `${kind} value: ${key}`, text: value === null ? missing : printed(value) }
        return [
          ...(value === null || value === 0
            ? []
            : [
                kit.part(
                  "bar",
                  { name: `${kind} bar: ${key}`, emphasis: kind === "Target" ? "muted" : "default" },
                  { plot: { x: [0, value], y: [y - rules.thickness, y + rules.thickness] } },
                ),
              ]),
          besideGap
            ? {
                type: "frame",
                name: `Value and gap: ${key}`,
                props: {
                  plot: { x: value ?? 0, y, align: "center-left" },
                  sizing: { w: "hug", h: "hug" },
                  layout: {
                    mode: "row",
                    gap: "{space.150}",
                    padding: { ...flat, l: "{space.100}" },
                    align: "center-left",
                  },
                },
                children: [
                  kit.part("value-label", { ...amount, side: "none" }, { sizing: { w: "hug", h: "hug" } }),
                  gapLabel,
                ],
              }
            : kit.part("value-label", amount, { plot: { x: value ?? 0, y } }),
        ]
      }
      return [
        kit.part(
          "label",
          { name: `Outcome: ${key}`, text: name, size: "caption", side: "left", align: "right" },
          {
            plot: { x: "start", y: row - rules.gap },
            sizing: { w: "hug", h: "hug", maxW: "{layout.region.gapAnalysis.name.w}" },
          },
        ),
        ...barAndValue("Current", current, row - rules.current),
        ...barAndValue("Target", target, row - rules.target),
        ...(current === null || target === null || gap === 0
          ? []
          : [
              kit.part(
                "bar",
                { name: `Difference: ${key}`, tone: ahead ? "positive" : "negative" },
                {
                  plot: {
                    x: [current, target],
                    y: [row - rules.gap - rules.gapThickness, row - rules.gap + rules.gapThickness],
                  },
                },
              ),
            ]),
      ]
    })
    const frame = chartFrame(
      "Gap analysis",
      "{layout.region.gapAnalysis.w}",
      { title, subtitle },
      {
        type: "frame",
        name: "Gap exhibit",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: "{space.050}", padding: flat, align: "top-left" },
        },
        children: [
          {
            type: "frame",
            name: "Reading key",
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "center-left" },
            },
            children: [
              legend(kit),
              kit.part("label", {
                name: "Direction and missing key",
                text: `${better === "lower" ? "Lower" : "Higher"} is better${values.includes(null) ? " · x = not available" : ""}`,
                size: "caption",
                emphasis: "muted",
                fit: "hug",
              }),
            ],
          },
          {
            type: "frame",
            name: "Gap plot",
            props: {
              sizing: { w: "fill", h: "fill" },
              layout: {
                mode: "plot",
                x: { kind: "linear", min: 0, max: ticks.high },
                y: { kind: "linear", min: 0, max: position },
                padding: flat,
              },
            },
            children: [
              kit.part("reference-line", { name: "Zero line", orientation: "vertical" }, { plot: { x: 0 } }),
              ...acrossLabels(ticks, 0, kit),
              ...marks,
            ],
          },
        ],
      },
      kit,
    )
    return {
      ...frame,
      props: { ...frame.props, layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" } },
    }
  },
  advice: "Use the table block for mixed units, or use target against actual if a target marker is enough.",
})
