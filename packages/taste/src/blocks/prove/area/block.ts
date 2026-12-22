import {
  advise,
  BlockPropertyError,
  choice,
  focusIn,
  names,
  series,
  text,
  keysOf,
  counts,
} from "../../../tree/index.js"
import { niceTicks } from "../../../tree/index.js"
import { shades } from "../../../parts/index.js"
import {
  chartFrame,
  noteMeaning,
  chartTimeAxis,
  subtitleMeaning,
  titleMeaning,
  chartValueAxis,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

import { sourceProperty } from "../../../families/charts/index.js"

const half = 1 / 2
const rules = counts({ stacked: 4, ordered: 5, listed: 10, fewestPeriods: 6, mostPeriods: 120 })
const forms = ["direct", "key-1", "key-2", "key-3", "key-4"] as const

export const area = defineBlock({
  name: "area",
  evidence: ["Volumes, their parts or a related rate over time"],
  purpose: "Show volume over time.",
  guidance:
    "Give more than five evenly spaced periods and up to four series that add up to a total, five for an ordered scale such as age bands; combine small series as Other. Values are zero or more. A null value needs a note saying why.",
  layout: "plot",
  labelsApart: true,
  minimum: { w: "{sizing.area.minimum.w}", h: "{sizing.area.minimum.h}" },
  props: {
    title: text("Online grew to 45% of orders while store orders held flat", titleMeaning),
    subtitle: text("Orders by channel, 2016–2025, millions", subtitleMeaning),
    periods: {
      ...names(["2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"], {
        min: 2,
        max: rules.mostPeriods,
      }),
      type: `a list of 2 to ${String(rules.mostPeriods)} different periods, ${String(rules.fewestPeriods)} or more reading best; five or fewer read better in the column or stacked-column block`,
    },
    series: series(
      [
        ["Online", [1.2, 1.6, 2.1, 2.7, 4.3, 4.9, 5.2, 5.6, 6.1, 6.6]],
        ["Stores", [7.4, 7.5, 7.5, 7.4, 5.8, 6.4, 6.8, 7.0, 7.1, 7.2]],
        ["Phone", [1.4, 1.3, 1.3, 1.2, 1.4, 1.2, 1.1, 1.0, 0.9, 0.8]],
      ],
      { min: 1, max: rules.listed },
      `a list of 1 to ${String(rules.listed)} [name, values] series with different names, up to ${String(rules.stacked)} reading best, one value per period, null when there is no data`,
    ),
    focus: text(
      "Online",
      'the series the title is about, drawn on the zero line in the accent, or "" for the first series',
    ),
    scale: choice(["parts", "ordered"], "parts"),
    note: text("", noteMeaning),
    source: sourceProperty,
  },
  variants: [],
  forms,
  build: ({ source, title, subtitle, periods, series: given, focus, scale, note }, kit, form) => {
    if (given.some(([, values]) => values.length !== periods.length))
      throw new BlockPropertyError(
        "series",
        `area: give each series one value per period, ${String(periods.length)} values`,
      )
    if (given.some(([, values]) => values.some((value) => value !== null && value < 0)))
      throw new BlockPropertyError(
        "series",
        "area: give values of zero or more; negative values or series that cross go to the line block",
      )
    if (periods.length < rules.fewestPeriods)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} periods are fewer than the ${String(rules.fewestPeriods)} an area reads well with. Compare them in a column or stacked-column block.`,
      )
    const stacked = scale === "ordered" ? rules.ordered : rules.stacked
    if (given.length > stacked)
      advise(
        "series",
        "block-count",
        `${String(given.length)} series are more than the ${String(stacked)} an area reads well with${scale === "ordered" ? " on an ordered scale. Combine neighbouring bands." : ". Combine the smallest as Other."}`,
      )
    const missing = periods.map((_, i) => given.some(([, values]) => values[i] === null))
    if (note === "" && missing.includes(true))
      advise(
        "note",
        "block-form",
        "a period has no value, so the area breaks there without a reason. Say in note why the value is missing.",
      )
    const end = missing.lastIndexOf(false)
    if (end === -1)
      throw new BlockPropertyError("series", "area: give at least one period with a value in every series")
    const named = focusIn(
      "area",
      focus,
      given.map(([name]) => name),
    )
    const base = named === "" ? given[0]![0] : named
    const stack = given.toSorted(
      ([a], [b]) => Number(b === base) - Number(a === base) || Number(a === "Other") - Number(b === "Other"),
    )
    const keyed = keysOf(given.map(([name]) => name))
    const keys = stack.map((each) => keyed[given.indexOf(each)]!)
    const amounts = stack.map(([, values]) => values.map((value) => value ?? 0))
    const below = (k: number, i: number) => amounts.slice(0, k).reduce((sum, values) => sum + values[i]!, 0)
    const ticks = niceTicks(periods.map((_, i) => below(stack.length, i)))
    const last = periods.length - 1
    const across = (i: number) => i / last
    const down = (value: number) => (ticks.high - value) / (ticks.high - ticks.low)
    const single = stack.length === 1
    const shadeOf = (k: number) => (k > 0 ? shades[(k - 1) % shades.length]! : single ? "light" : "solid")
    const nameOf = (k: number) => (k === 0 && !single ? `**${stack[k]![0]}**` : stack[k]![0])
    const thinnest = stack
      .map((_, k) => k)
      .toSorted((a, b) => amounts[a]![end]! - amounts[b]![end]! || b - a)
      .slice(
        0,
        form === forms.at(-1) && stack.length > rules.ordered
          ? stack.length - 1
          : Math.min(forms.indexOf(form), stack.length - 1),
      )
    const inKey = (k: number) => thinnest.includes(k)
    const key =
      thinnest.length === 0
        ? undefined
        : kit.part(
            "legend",
            {
              spacing: "chart",
              entries: stack
                .flatMap((_, k) =>
                  inKey(k)
                    ? [
                        {
                          part: "segment",
                          key: `Key: ${keys[k]!}`,
                          words: nameOf(k),
                          label: `Label: ${keys[k]!}`,
                          sample: `Swatch: ${keys[k]!}`,
                          props: {
                            emphasis: k === 0 ? "emphasised" : "default",
                            shade: k > 0 ? shadeOf(k) : "darkest",
                          },
                        },
                      ]
                    : [],
                )
                .toReversed(),
            },
            { sizing: { w: "fill", h: "hug" } },
          )
    return chartFrame(
      "Area chart",
      "{layout.region.stack.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Plot",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "plot",
            x: { kind: "linear", min: 0, max: last },
            y: { kind: "linear", min: ticks.low, max: ticks.high },
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: [
          chartValueAxis(ticks, kit),
          chartTimeAxis(periods, ticks.low, kit),
          ...stack.map((_, k) =>
            kit.part("area", {
              name: `Area: ${keys[k]!}`,
              emphasis: k === 0 ? "emphasised" : "default",
              shade: shadeOf(k),
              on: k === 0 ? "zero" : "area",
              points: periods.map((_, i) =>
                missing[i] ? null : [across(i), down(below(k + 1, i)), down(below(k, i))],
              ),
            }),
          ),
          ...(single
            ? [
                kit.part("line", {
                  name: "Top line",
                  points: periods.map((_, i) => (missing[i] ? null : [across(i), down(below(1, i))])),
                }),
              ]
            : []),
          kit.part("value-axis", {
            side: "bottom",
            ticks: [],
            baseline: "default",
            baselineAt: 0,
            baselineName: "Zero line",
            baselineAlign: "below",
          }),
          ...stack.flatMap((_, k) =>
            inKey(k)
              ? []
              : [
                  kit.part(
                    "label",
                    { name: `Label: ${keys[k]!}`, text: nameOf(k), size: "caption", side: "right" },
                    { plot: { x: "end", y: below(k, end) + amounts[k]![end]! * half }, sizing: { w: "hug", h: "hug" } },
                  ),
                ],
          ),
        ],
      },
      kit,
      note,
      key,
    )
  },
})
