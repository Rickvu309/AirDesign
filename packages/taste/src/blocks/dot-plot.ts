import {
  BlockPropertyError,
  choice,
  type Emphasis,
  names,
  series,
  type Series,
  text,
  keysOf,
  counts,
} from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { fixedFacts } from "../fixed-facts.js"
import { niceTicks } from "../nice-ticks.js"
import type { Kit } from "../parts/define-part.js"
import {
  axisTicks,
  chartHeader,
  digitsOf,
  focusMeaning,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceLine, sourceProperty } from "./source-line.js"

const rules = counts({ most: 35 })
const orders = ["value", "gap", "given"] as const
const joins = ["change", "gap"] as const
type Order = (typeof orders)[number]

const none = { t: 0, r: 0, b: 0, l: 0 } as const
const pitches = { regular: "{sizing.dotRow}", compact: "{sizing.dotRow.compact}" } as const
type Form = keyof typeof pitches

const last = ([, values]: Series) => values.at(-1) ?? null
const gapOf = ([, values]: Series) => {
  const [first, second] = values
  return first === null || first === undefined || second === null || second === undefined ? null : second - first
}
const missingLast = (a: number | null, b: number | null) => Number(a === null) - Number(b === null)

function ordered(rows: readonly Series[], order: Order): readonly Series[] {
  if (order === "given") return rows
  const measure = order === "value" ? last : gapOf
  return rows.toSorted((a, b) => missingLast(measure(a), measure(b)) || (measure(b) ?? 0) - (measure(a) ?? 0))
}

function nameOf(name: string, key: string, form: Form, kit: Kit): Child {
  return {
    type: "frame",
    name: `Row: ${key}`,
    props: {
      box: { x: 0, y: 0, w: 0, h: pitches[form], rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fill", h: "fixed" },
      layout: { mode: "row", gap: 0, padding: { ...none, r: "{space.150}" }, align: "center-right" },
    },
    children: [kit.part("label", { name: `Name: ${key}`, text: name, size: "caption", align: "right" })],
  }
}

export const dotPlot = defineBlock({
  name: "dot-plot",
  need: "prove",
  purpose: "Compare values, gaps or ranges row by row on one scale.",
  guidance:
    "Give each row one or two values, one per dot named in dots, the earlier or base value first. Set join to change for two points in time, drawn as an arrow, or to gap for two groups at once, drawn as a line. The scale need not start at zero. A null value draws no dot and prints n/a; say why in note.",
  layout: "plot",
  minimum: (_props, form) => ({
    w: form.endsWith("-key") ? "{sizing.dotPlot.minimum.w}" : "{sizing.dotPlot.directMinimum.w}",
  }),
  props: {
    title: text("Online sales gained share in all seven markets, most in Poland", titleMeaning),
    subtitle: text("Online share of group sales by market, FY21 and FY25, %", subtitleMeaning),
    dots: names(["FY21", "FY25"], { min: 1, max: 2 }, "names for the dots, the earlier or base one first"),
    rows: series(
      [
        ["United Kingdom", [24, 31]],
        ["Poland", [9, 27]],
        ["Germany", [15, 22]],
        ["Netherlands", [14, 20]],
        ["France", [11, 16]],
        ["Spain", [8, 14]],
        ["Italy", [7, 11]],
      ],
      { min: 2, max: rules.most },
      `a list of 2 to ${String(rules.most)} [name, values] rows with different names, one value per dot in the order of dots, null when there is no value`,
    ),
    join: choice(joins, "change"),
    order: choice(orders, "value"),
    focus: text("Poland", focusMeaning),
    suffix: text("%", suffixMeaning),
    note: text(
      "",
      'text under the chart saying why a value is missing, such as "Spain: no FY21 figure"; needed when a value is null',
    ),
    source: sourceProperty,
  },
  variants: [],
  forms: ["regular", "compact", "regular-key", "compact-key"],
  build: ({ source, title, subtitle, dots, rows: given, join, order, focus, suffix, note }, kit, form) => {
    if (given.some(([, values]) => values.length !== dots.length))
      throw new BlockPropertyError("rows", `dot plot: give each row ${String(dots.length)} values, one per dot`)
    if (given.some(([, values]) => values.every((value) => value === null)))
      throw new BlockPropertyError("rows", "dot plot: give each row at least one value, or leave the row out")
    if (note === "" && given.some(([, values]) => values.includes(null)))
      throw new BlockPropertyError("note", "dot plot: say in note why a value is missing")
    if (focus !== "" && !given.some(([name]) => name === focus))
      throw new BlockPropertyError(
        "focus",
        `dot plot: focus must be "" or one of ${given.map(([name]) => JSON.stringify(name)).join(", ")}`,
      )
    const density = form === "regular" || form === "regular-key" ? "regular" : "compact"
    const shownRows = ordered(given, order)
    const keys = keysOf(shownRows.map(([name]) => name))
    const values = given.flatMap(([, each]) => each.flatMap((value) => (value === null ? [] : [value])))
    const low = Math.min(...values)
    const high = Math.max(...values)
    const ticks = niceTicks(values, false)
    const axisAt = shownRows.length - fixedFacts.half
    const joinFrom = kit.number("{layout.region.dotPlot.joinFromShare}")
    const span = high > low ? high - low : 1
    const digits = digitsOf(values)
    const plotWidth =
      kit.number("{layout.region.body.w}") - kit.number("{layout.region.barNames.w}") - kit.number("{gap.related}")
    const labelWidth = plotWidth * kit.number("{layout.region.dotPlot.seriesLabelShare}")
    const firstPair = shownRows.findIndex(([, row]) => !row.includes(null))
    const pair = shownRows[firstPair]?.[1] ?? []
    const ascending = (pair[0] ?? 0) < (pair[1] ?? 0)
    const tied = pair.length === 2 && pair[0] === pair[1]
    const { key: legend, labels: names } = kit.legendNames(
      dots.map((words, i) => ({
        part: "point",
        words,
        props: { fill: i === dots.length - 1 ? "solid" : "ring", emphasis: focus === "" ? "default" : "muted" },
      })),
      tied || form.endsWith("-key")
        ? []
        : [
            pair.flatMap((x, i) =>
              x === null
                ? []
                : [
                    {
                      place: { plot: { x, y: firstPair } },
                      w: labelWidth,
                      h: kit.number(pitches[density]),
                      part: "value-label",
                      from: "centre",
                      side: pair.length === 2 && (i === 0) === ascending ? "left" : "right",
                      text: `${dots[i]!} · ${shown(x, digits, suffix)}`,
                    },
                  ],
            ),
          ],
    )
    const lightOf = (name: string): Emphasis => (focus === "" ? "default" : name === focus ? "emphasised" : "muted")
    const marks = shownRows.flatMap(([name, row], at): readonly Child[] => {
      const key = keys[at]!
      const light = lightOf(name)
      const role = (i: number) => (i === dots.length - 1 ? "Second" : "First")
      const dotted = row.flatMap((value, i) => (value === null ? [] : [{ value, i, layer: `${role(i)}: ${key}` }]))
      const [first, second] = dotted.length === 2 ? dotted : []
      const rising = first !== undefined && second !== undefined && second.value > first.value
      const joined =
        first !== undefined && second !== undefined && Math.abs(second.value - first.value) >= joinFrom * span
      const tied = first !== undefined && second !== undefined && second.value === first.value
      const linked = light === "emphasised" ? "emphasised" : "default"
      const joining = !joined
        ? []
        : [
            join === "change"
              ? kit.part("arrow", {
                  name: `Change: ${key}`,
                  from: first.layer,
                  to: second.layer,
                  direction: rising ? "right" : "left",
                  emphasis: linked,
                  ends: "clear",
                })
              : kit.part("range-bar", {
                  name: `Gap: ${key}`,
                  mark: "line",
                  from: first.layer,
                  to: second.layer,
                  direction: rising ? "right" : "left",
                  emphasis: linked,
                }),
          ]
      const sideOf = (i: number): "left" | "right" => {
        if (dotted.length === 2 && !tied) return (i === 0) === rising ? "left" : "right"
        if (dotted.length === 1 && dots.length === 2) return row[0] === null ? "right" : "left"
        return "right"
      }
      const labels = (at === firstPair && names.length > 0 ? [] : dotted)
        .filter(({ i }) => !(tied && i === 0))
        .map(({ value, i }) =>
          kit.part(
            "value-label",
            {
              name: `Value ${role(i).toLowerCase()}: ${key}`,
              text: shown(value, digits, suffix),
              emphasis: linked,
              side: sideOf(i),
              from: "centre",
            },
            { plot: { x: value, y: at } },
          ),
        )
      const missing = row.flatMap((value, i) =>
        value !== null
          ? []
          : [
              kit.part(
                "value-label",
                {
                  name: `Missing: ${key}`,
                  text: `${dots[i]!} n/a`,
                  emphasis: "muted",
                  side: i === 0 ? "left" : "right",
                  from: "centre",
                },
                { plot: { x: dotted[0]!.value, y: at } },
              ),
            ],
      )
      return [
        ...labels,
        ...missing,
        ...dotted.map(({ value, i, layer }) =>
          kit.part(
            "point",
            { name: layer, emphasis: light, fill: i === dots.length - 1 ? "solid" : "ring" },
            { plot: { x: value, y: at } },
          ),
        ),
        ...joining,
      ]
    })
    return {
      type: "frame",
      name: "Dot plot",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: none, align: "top-left" },
      },
      children: [
        chartHeader({ title, subtitle }, kit),
        ...(legend === undefined ? [] : [legend]),
        {
          type: "frame",
          name: "Rows",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap: "{gap.related}", padding: none, align: "top-left" },
          },
          children: [
            {
              type: "frame",
              name: "Names",
              props: {
                box: { x: 0, y: 0, w: "{layout.region.barNames.w}", h: 0, rotation: 0, flipH: false, flipV: false },
                sizing: { w: "fixed", h: "hug" },
                layout: { mode: "column", gap: 0, padding: none, align: "top-right" },
              },
              children: [
                ...shownRows.map(([name], at) => nameOf(name, keys[at]!, density, kit)),
                {
                  type: "frame",
                  name: "Axis tick space",
                  props: {
                    box: { x: 0, y: 0, w: 0, h: pitches[density], rotation: 0, flipH: false, flipV: false },
                    sizing: { w: "fill", h: "fixed" },
                  },
                  children: [],
                },
              ],
            },
            {
              type: "frame",
              name: "Plot",
              props: {
                sizing: { w: "fill", h: "fill" },
                layout: {
                  mode: "plot",
                  x: { kind: "linear", min: ticks.low, max: ticks.high },
                  y: { kind: "band", count: shownRows.length + 1, share: 1 },
                  padding: none,
                },
              },
              children: [
                ...marks,
                ...names,
                kit.part("value-axis", {
                  side: "bottom",
                  at: axisAt,
                  spacing: "close",
                  emphasis: "muted",
                  ticks: axisTicks({ ...ticks, printed: ticks.printed.map((tick) => tick + suffix) }),
                  baseline: "muted",
                  baselineName: "Value axis",
                  baselineAlign: "before",
                }),
              ],
            },
          ],
        },
        ...(note === "" ? [] : [kit.part("note", { name: "Note", text: note, emphasis: "muted", size: "small" })]),
        ...sourceLine(kit, source),
      ],
    } satisfies LayoutFrame
  },
  advice: "Split the rows into two plots by a natural group, or keep the rows the title is about.",
})
