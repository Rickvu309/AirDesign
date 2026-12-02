import { BlockPropertyError, choice, type Emphasis, keysOf, text, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { type TargetRow, targetRows } from "../target-rows-property.js"
import { chartFrame, digitsOf, focusMeaning, lit, shown, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"

const rules = counts({ fewest: 2, most: 25 })
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const block = "target against actual"
const noValue = "n/a"
const noTarget = "no target"
const orders = ["gap", "given"] as const

const subtitleMeaning =
  'text naming the measure, scope, period and unit, and "lower is better" when it is, such as "Sales against target by region, FY26, $M"'

const complete = ([, actual, target]: TargetRow) => actual !== null && target !== null
const gapOf = ([, actual, target]: TargetRow) => (actual ?? 0) - (target ?? 0)

function ordered(rows: readonly TargetRow[], order: (typeof orders)[number]): readonly TargetRow[] {
  if (order === "given") return rows
  return [...rows.filter(complete).toSorted((a, b) => gapOf(b) - gapOf(a)), ...rows.filter((row) => !complete(row))]
}

function refused(rows: readonly TargetRow[]) {
  if (rows.length < rules.fewest)
    throw new BlockPropertyError(
      "rows",
      `${block}: one value against one target is a single figure. Show it with the KPI block and a delta, or a progress bar.`,
    )
  if (rows.length > rules.most)
    throw new BlockPropertyError(
      "rows",
      `${block}: you gave ${String(rows.length)} items and the chart reads with at most ${String(rules.most)}. Split them into groups, one chart each.`,
    )
  const below = rows.find(([, actual, target]) => (actual ?? 0) < 0 || (target ?? 0) < 0)
  if (below !== undefined)
    throw new BlockPropertyError(
      "rows",
      `${block}: ${JSON.stringify(below[0])} is below zero, and every bar starts at zero. Show gains and shortfalls against a reference with the variance chart.`,
    )
  if (rows.every(([, , target]) => target === null))
    throw new BlockPropertyError(
      "rows",
      `${block}: give a target for at least one item. Values with no targets belong in the bar block.`,
    )
}

function keyOf(
  words: { readonly actual: string; readonly target: string },
  look: Emphasis,
  swatch: Child,
  kit: Kit,
): LayoutFrame {
  const entry = (said: string, name: string, mark: Child): LayoutFrame => ({
    type: "frame",
    name: `Key: ${name} entry`,
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: { mode: "row", gap: "{gap.related}", padding: none, align: "center-left" },
    },
    children: [mark, kit.part("label", { name: `Key: ${name}`, text: said, size: "caption", fit: "hug" })],
  })
  return {
    type: "frame",
    name: "Key",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{gap.group}", padding: none, align: "center-left" },
    },
    children: [
      entry(
        words.actual,
        words.actual,
        kit.part(
          "bar",
          { name: `Key: ${words.actual} swatch`, emphasis: look, orientation: "horizontal" },
          { box: { x: 0, y: 0, w: "{part.legend.swatch}", h: 0, rotation: 0, flipH: false, flipV: false } },
        ),
      ),
      entry(words.target, words.target.split(" (")[0]!, swatch),
    ],
  }
}

export const targetAgainstActual = defineBlock({
  name: "target-against-actual",
  need: "prove",
  purpose: "Show performance against plan, item by item.",
  guidance:
    'Give each item its actual and its target in one unit. Leave the actual null when there is no figure yet and the target null when the item has none. When every item shares one target, it draws as one line named in the key. Name the marks in target, such as Plan, Budget or Benchmark. For a measure where lower is better, say "lower is better" in the subtitle. To show only the gaps, use the variance chart.',
  layout: "plot",
  minimum: { w: "{sizing.targetAgainstActual.minimum.w}", h: "{sizing.targetAgainstActual.minimum.h}" },
  props: {
    title: text("Three of six regions missed their sales target; the South fell $9M short", titleMeaning),
    subtitle: text("Sales against target by region, FY26, $M", subtitleMeaning),
    rows: targetRows([
      ["South", 31, 40],
      ["North", 48, 45],
      ["Central", 35, 36],
      ["East", 39, 38],
      ["West", 44, 42],
      ["Coast", 28, 32],
    ]),
    actual: text("Actual", "the key's word for the bars, such as Actual or FY26"),
    target: text("Target", "the key's word for the marks, such as Target, Plan, Budget or Benchmark"),
    focus: text("South", focusMeaning),
    order: choice(orders, "gap"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, rows: given, actual, target, focus, order, suffix }, kit) => {
    const reach = kit.number("{layout.region.targetAgainstActual.markReach}")
    refused(given)
    const rows = ordered(given, order)
    const light = lit(
      block,
      rows.map(([name, value]) => [name, value] as const),
      focus,
    )
    const keys = keysOf(given.map(([name]) => name))
    const keyAt = (at: number) => keys[given.indexOf(rows[at]!)]!
    const digits = digitsOf(given.flatMap(([, value, aim]) => [value, aim]))
    const said = (value: number) => shown(value, digits, suffix)
    const first = given[0]![2]
    const shared = given.every(([, , aim]) => aim !== null && aim === first) ? first : null
    const top = Math.max(0, ...given.flatMap(([, value, aim]) => [value ?? 0, aim ?? 0]))
    const marks: readonly Child[] = rows.flatMap(([name, value, aim], i) => {
      const key = keyAt(i)
      return [
        kit.part(
          "label",
          { name: `Name: ${key}`, text: name, size: "caption", side: "left" },
          { plot: { x: 0, y: i }, sizing: { w: "hug", h: "hug", maxW: "{layout.region.barNames.w}" } },
        ),
        ...(value === null || value === 0
          ? []
          : [
              kit.part(
                "bar",
                { name: `Bar: ${key}`, emphasis: light.mark(name), orientation: "horizontal" },
                { plot: { x: [0, value], y: i } },
              ),
            ]),
        ...(aim === null || shared !== null
          ? []
          : [
              kit.part(
                "target-mark",
                { name: `Target: ${key}`, orientation: "vertical" },
                { plot: { x: aim, y: [i - reach, i + reach] } },
              ),
            ]),
        kit.part(
          "value-label",
          {
            name: `Value: ${key}`,
            text: value === null ? noValue : aim === null ? `${said(value)}, ${noTarget}` : said(value),
            emphasis: light.value([name, value]),
            side: "right",
          },
          { plot: { x: "end", y: i } },
        ),
      ]
    })
    const line =
      shared === null
        ? []
        : [kit.part("target-mark", { name: "Target line", orientation: "vertical" }, { plot: { x: shared } })]
    const swatch = kit.part("target-mark", { name: `Key: ${target} swatch`, orientation: "vertical" })
    return chartFrame(
      "Target against actual",
      "{layout.region.body.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Chart",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: "{gap.group}", padding: none, align: "top-left" },
        },
        children: [
          keyOf(
            { actual, target: shared === null ? target : `${target} (${said(shared)})` },
            focus === "" ? "default" : "muted",
            swatch,
            kit,
          ),
          {
            type: "frame",
            name: "Plot",
            props: {
              sizing: { w: "fill", h: "fill" },
              layout: {
                mode: "plot",
                x: { kind: "linear", min: 0, max: top > 0 ? top : 1 },
                y: { kind: "band", count: rows.length, share: "{chart.barShare}", max: "{chart.barMax}" },
                padding: none,
              },
            },
            children: [
              ...marks,
              ...line,
              kit.part(
                "reference-line",
                { name: "Zero line", orientation: "vertical" },
                { plot: { x: 0, align: "center-right" } },
              ),
            ],
          },
        ],
      },
      kit,
    )
  },
  advice: "Split the items into groups, one chart each.",
})
