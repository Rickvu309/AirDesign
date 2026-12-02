import { BlockPropertyError, names, series, text, keysOf } from "../block-props.js"
import { shades } from "../parts/segment.js"
import { chartFrame, digitsOf, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"

const half = 1 / 2

export const stackedColumn = defineBlock({
  name: "stacked-column",
  need: "prove",
  purpose: "Split totals into parts.",
  guidance:
    "Use at most four parts, five for an ordered scale such as age bands, and combine the rest as Other. The chart leaves room beside it for a takeaway.",
  layout: "plot",
  minimum: { w: "{sizing.stackedColumn.minimum.w}", h: "{sizing.stackedColumn.minimum.h}" },
  props: {
    title: text("Cloud grows to half of revenue as licences shrink", titleMeaning),
    subtitle: text("Group revenue by product line, 2022–2026E, $M (E: estimate)", subtitleMeaning),
    periods: names(["2022", "2023", "2024", "2025", "2026E"], { min: 2, max: 20 }),
    parts: series(
      [
        ["Cloud", [12, 21, 33, 46, 60]],
        ["Licences", [41, 39, 36, 32, 29]],
        ["Services", [18, 19, 20, 21, 22]],
        ["Support", [9, 10, 10, 11, 11]],
      ],
      { min: 2, max: 5 },
    ),
    focus: text("Cloud", "the part the title is about, drawn on the zero line in the accent"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, periods, parts: given, focus, suffix }, kit) => {
    if (
      given.some(
        ([, values]) => values.length !== periods.length || values.some((value) => value === null || value < 0),
      )
    )
      throw new BlockPropertyError(
        "parts",
        `stacked-column: give each part one value of zero or more per period, ${String(periods.length)} values`,
      )
    if (!given.some(([name]) => name === focus))
      throw new BlockPropertyError(
        "focus",
        `stacked-column: focus must be one of ${given.map(([name]) => JSON.stringify(name)).join(", ")}`,
      )
    const labelledShare = kit.number("{layout.region.stackedColumn.labelledShare}")
    const stack = given.toSorted(
      ([a], [b]) => Number(b === focus) - Number(a === focus) || Number(a === "Other") - Number(b === "Other"),
    )
    const keyed = keysOf(given.map(([name]) => name))
    const partKeys = stack.map((each) => keyed[given.indexOf(each)]!)
    const periodKeys = keysOf(periods)
    const amounts = stack.map(([, values]) => values.map((value) => value!))
    const below = (k: number, i: number) => amounts.slice(0, k).reduce((sum, values) => sum + values[i]!, 0)
    const totals = periods.map((_, i) => below(stack.length, i))
    const digits = digitsOf(amounts.flat())
    const top = Math.max(...totals)
    const last = periods.length - 1
    return chartFrame(
      "Stacked column chart",
      "{layout.region.stack.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Plot",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "plot",
            x: { kind: "band", count: periods.length, share: "{chart.stackShare}", max: "{chart.stackMax}" },
            y: { kind: "linear", min: 0, max: top > 0 ? top : 1 },
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: [
          ...periods.flatMap((period, i) => {
            const key = periodKeys[i]!
            return [
              ...stack.flatMap(([name], k) => {
                const value = amounts[k]![i]!
                if (value === 0) return []
                const from = below(k, i)
                const lit = name === focus
                const place = `${partKeys[k]!} in ${key}`
                return [
                  kit.part(
                    "segment",
                    {
                      name: `Segment: ${place}`,
                      emphasis: lit ? "emphasised" : "default",
                      shade: shades[k - 1] ?? "darkest",
                      on: k === 0 ? "zero" : "segment",
                    },
                    { plot: { x: i, y: [from, from + value] } },
                  ),
                  ...(value < top * labelledShare
                    ? []
                    : [
                        kit.part(
                          "value-label",
                          {
                            name: `Value: ${place}`,
                            text: shown(value, digits, suffix),
                            side: "inside",
                            on: lit ? "accent" : "page",
                          },
                          { plot: { x: i, y: from + value * half } },
                        ),
                      ]),
                ]
              }),
              kit.part(
                "value-label",
                { name: `Total: ${key}`, text: shown(totals[i]!, digits, suffix), side: "above" },
                { plot: { x: i, y: totals[i]! } },
              ),
              kit.part(
                "label",
                { name: `Name: ${key}`, text: period, emphasis: "muted", size: "caption", side: "below" },
                { plot: { x: [i - half, i + half], y: 0 } },
              ),
            ]
          }),
          ...stack.map(([name], k) =>
            kit.part(
              "label",
              {
                name: `Part: ${partKeys[k]!}`,
                text: name === focus ? `**${name}**` : name,
                size: "caption",
                side: "right",
              },
              { plot: { x: "end", y: below(k, last) + amounts[k]![last]! * half }, sizing: { w: "hug", h: "hug" } },
            ),
          ),
          kit.part(
            "reference-line",
            { name: "Zero line", orientation: "horizontal" },
            { plot: { y: 0, align: "top-center" } },
          ),
        ],
      },
      kit,
    )
  },
})
