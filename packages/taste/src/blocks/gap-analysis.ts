import { drawBlock } from "../block-tree.js"
import { BlockPropertyError, choice, keysOf, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { niceTicks } from "../nice-ticks.js"
import type { Kit } from "../parts/define-part.js"
import { targetRows } from "../target-rows-property.js"
import { chartFrame, digitsOf, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ most: 6, baseRows: 2 })
const minimumHeights = [
  "{sizing.gapAnalysis.minimum.h}",
  "{sizing.gapAnalysis.minimum.rows3.h}",
  "{sizing.gapAnalysis.minimum.rows4.h}",
  "{sizing.gapAnalysis.minimum.rows5.h}",
  "{sizing.gapAnalysis.minimum.rows6.h}",
] as const
const flat = { t: 0, r: 0, b: 0, l: 0 }
const missing = "x"
const series = ["Current", "Target"] as const

function legend(kit: Kit): Child {
  return kit.part(
    "legend",
    {
      entries: series.map((name) => ({
        part: "segment",
        words: name,
        props: name === "Current" ? { emphasis: "emphasised" } : { emphasis: "muted", shade: "light" },
      })),
    },
    { sizing: { w: "hug", h: "hug" } },
  )
}

export const gapAnalysis = defineBlock({
  name: "gap-analysis",
  need: "compare",
  purpose: "Show how far each outcome is from its target.",
  guidance:
    "Give 1 to 6 rows with current and target in the same nonnegative unit. Set better to lower for measures such as wait time. Give null where a value is unavailable. Use the table block for more rows or mixed units, or the variance chart to show just the gaps.",
  layout: "plot",
  minimum: ({ rows }) => ({
    w: "{sizing.gapAnalysis.minimum.w}",
    h: minimumHeights[Math.max(0, rows.length - rules.baseRows)],
  }),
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
    const startsAtZero = rows.some(([, current, target]) => current === 0 && target !== null && target > 0)
    const digits = digitsOf(values)
    const printed = (n: number) => shown(n, digits, suffix)
    const position = rows.length
    const keys = keysOf(rows.map(([name]) => name))
    const thickness = kit.number("{layout.region.gapAnalysis.barHalfThickness}")
    const rowPitch = kit.number("{layout.region.gapAnalysis.rowPitch}")
    const currentTrack = thickness + kit.number("{layout.region.gapAnalysis.trackGap}") / (2 * rowPitch)
    const targetTrack = 1 - currentTrack
    const differenceLine = kit.number("{layout.region.gapAnalysis.differenceLine}")
    const gapThickness = kit.number("{layout.region.gapAnalysis.differenceHalfThickness}")
    const valueOutset = kit.number("{layout.region.gapAnalysis.valueOutset}")
    const marks: Child[] = rows.flatMap(([name, current, target], index) => {
      const key = keys[index]!
      const row = position - index
      const gap = current === null || target === null ? null : current - target
      const ahead = gap !== null && (better === "lower" ? gap < 0 : gap > 0)
      const endpoint = gap === null ? Math.max(current ?? 0, target ?? 0) : (current ?? 0)
      const barAndValue = (kind: (typeof series)[number], value: number | null, y: number): Child[] => [
        ...(value === null || value === 0
          ? []
          : [
              kit.part(
                "bar",
                { name: `${kind} bar: ${key}`, emphasis: kind === "Target" ? "muted" : "default" },
                { plot: { x: [0, value], y: [y - thickness, y + thickness] } },
              ),
            ]),
        kit.part(
          "value-label",
          { name: `${kind} value: ${key}`, text: value === null ? missing : printed(value) },
          { plot: { x: value ?? 0, y: y + (kind === "Current" ? valueOutset : -valueOutset) } },
        ),
      ]
      return [
        kit.part(
          "label",
          { name: `Outcome: ${key}`, text: name, size: "caption", side: "left", align: "right" },
          {
            plot: { x: "start", y: row - differenceLine },
            sizing: { w: "hug", h: "hug", maxW: "{layout.region.gapAnalysis.name.w}" },
          },
        ),
        ...barAndValue("Current", current, row - currentTrack),
        ...barAndValue("Target", target, row - targetTrack),
        ...(current === null || target === null || gap === 0
          ? []
          : [
              drawBlock({
                type: "shape",
                name: `Difference: ${key}`,
                props: {
                  geometry: { kind: "rect" },
                  sizing: { w: "fixed", h: "fill" },
                  radius: 0,
                  fills: [{ kind: "solid", color: { var: ahead ? "positive" : "negative" } }],
                  plot: {
                    x: [current, target],
                    y: [row - differenceLine - gapThickness, row - differenceLine + gapThickness],
                  },
                },
              }),
            ]),
        kit.part(
          "label",
          {
            name: `Gap: ${key}`,
            text:
              gap === null
                ? "Not comparable"
                : gap === 0
                  ? `Met · ${printed(0)}`
                  : `${ahead ? "Ahead" : "Shortfall"} · ${printed(Math.abs(gap))}`,
            emphasis: gap === null ? "muted" : "emphasised",
            side: gap !== null && gap < 0 ? "left" : "right",
            size: "caption",
            fit: "hug",
          },
          { plot: { x: endpoint, y: row - differenceLine } },
        ),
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
                x: {
                  kind: "linear",
                  min: startsAtZero ? -ticks.high * kit.number("{layout.region.gapAnalysis.leftLabelRoom}") : 0,
                  max: ticks.high,
                },
                y: { kind: "linear", min: 0, max: position },
                padding: flat,
              },
            },
            children: [
              kit.part("value-axis", {
                name: "Zero",
                side: "left",
                at: 0,
                ticks: [],
                baseline: "default",
              }),
              kit.part("value-axis", {
                name: "Across",
                side: "bottom",
                at: 0,
                ticks: ticks.at.map((at, i) => ({ at, text: ticks.printed[i] ?? null })),
                emphasis: "muted",
              }),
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
