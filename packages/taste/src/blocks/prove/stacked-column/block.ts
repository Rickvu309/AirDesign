import { BlockPropertyError, choice, names, pick, series, text, keysOf } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type LegendAnchor, shades } from "../../../parts/index.js"
import {
  chartFrame,
  zeroAxis,
  conciseValue,
  digitsOf,
  plotLabelHeight,
  roundedNote,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { plotFrame } from "../../../tree/index.js"

const half = 1 / 2

export const stackedColumn = defineBlock({
  name: "stacked-column",
  evidence: ["Volumes, their parts or a related rate over time", "Several totals split into the same parts"],
  purpose: "Split totals into parts.",
  guidance:
    "Use at most four parts, five for an ordered scale such as age bands, and combine the rest as Other. The chart leaves room beside it for a takeaway.",
  layout: "plot",
  minimum: ({ variant }) => ({
    w: variant === "100%" ? "{sizing.stackedColumn.minimum.percent.w}" : "{sizing.stackedColumn.minimum.w}",
    h: "{sizing.stackedColumn.minimum.h}",
  }),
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
    focus: pick("the part the title is about, drawn on the zero line in the accent; leave it out for the first part"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
    variant: choice(["absolute", "100%"], "absolute"),
  },
  variants: ["absolute", "100%"],
  build: ({ source, title, subtitle, periods, parts: given, focus: named, suffix, variant }, kit) => {
    const focus = named ?? given[0]![0]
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
    const values = amounts.flat()
    const magnitude = Math.floor(Math.log10(Math.max(...values)))
    const digits = Math.min(digitsOf(values), Math.max(0, 2 - magnitude))
    const segmentValue = (value: number) =>
      magnitude >= -2 && magnitude <= 2 ? shown(value, digits, suffix) : conciseValue(value, suffix)
    const totals = periods.map((_, i) => amounts.reduce((sum, values) => sum + values[i]!, 0))
    const normalised = variant === "100%"
    if (totals.some((total) => !Number.isFinite(total) || (normalised && total === 0)))
      throw new BlockPropertyError(
        "parts",
        normalised
          ? "Give each period a finite, positive total to calculate its shares."
          : "Use a larger unit to keep period totals finite.",
      )
    const below = (k: number, i: number) => amounts.slice(0, k).reduce((sum, values) => sum + values[i]!, 0)
    const height = (value: number, i: number) => (normalised ? value / totals[i]! : value)
    const top = normalised ? 1 : Math.max(...totals)
    const last = periods.length - 1
    const color = (name: string, k: number) => ({
      emphasis: name === focus ? "emphasised" : "default",
      shade: shades[k - 1] ?? "darkest",
    })
    const entries = stack
      .map(([words], k) => ({
        part: "segment" as const,
        words,
        label: `Part: ${partKeys[k]!}`,
        props: color(words, k),
      }))
      .reverse()
    const plotH = plotLabelHeight(kit)
    const nameW = kit.number("{layout.region.barNames.w}")
    const labelCentre = (k: number) => height(below(k, last) + amounts[k]![last]! * half, last)
    const { key, labels } = normalised
      ? kit.legendNames(
          entries,
          [last].map((i) =>
            stack
              .map(([name], k): LegendAnchor => ({
                place: { plot: { x: "end", y: labelCentre(k) } },
                text: name === focus ? `**${name}**` : name,
                w: nameW,
                h:
                  amounts[k]![i] === 0
                    ? 0
                    : plotH *
                      Math.min(
                        k === 0 ? 1 : labelCentre(k) - labelCentre(k - 1),
                        k === stack.length - 1 ? 1 : labelCentre(k + 1) - labelCentre(k),
                      ),
                side: "right",
              }))
              .reverse(),
          ),
        )
      : { key: undefined, labels: [] }
    return chartFrame(
      "Stacked column chart",
      "{layout.region.stack.w}",
      { title, subtitle, source, sourceBeforeNote: true },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: { kind: "band", count: periods.length, share: "{chart.stackShare}", max: "{chart.stackMax}" },
          y: { kind: "linear", min: 0, max: top > 0 ? top : 1 },
        },
        [
          ...periods.flatMap((period, i) => {
            const key = periodKeys[i]!
            return [
              ...stack.flatMap(([name], k) => {
                const value = amounts[k]![i]!
                if (value === 0) return []
                const from = height(below(k, i), i)
                const to = height(below(k + 1, i), i)
                const lit = name === focus
                const place = `${partKeys[k]!} in ${key}`
                return [
                  kit.part(
                    "segment",
                    {
                      name: `Segment: ${place}`,
                      ...color(name, k),
                      on: k === 0 ? "zero" : "segment",
                    },
                    { plot: { x: i, y: [from, to] } },
                  ),
                  ...(to - from < top * labelledShare
                    ? []
                    : [
                        kit.part(
                          "value-label",
                          {
                            name: `Value: ${place}`,
                            text: normalised
                              ? shown(height(value, i) * fixedFacts.percentPerWhole, 0, i === 0 ? "%" : "")
                              : segmentValue(value),
                            side: "inside",
                            on: lit ? "accent" : "page",
                            figures: "tabular",
                          },
                          { plot: { x: i, y: (from + to) * half } },
                        ),
                      ]),
                ]
              }),
              ...(normalised
                ? []
                : [
                    kit.part(
                      "value-label",
                      { name: `Total: ${key}`, text: conciseValue(totals[i]!, suffix), side: "above" },
                      { plot: { x: i, y: totals[i]! } },
                    ),
                  ]),
              kit.part(
                "label",
                { name: `Name: ${key}`, text: period, emphasis: "muted", size: "caption", side: "below" },
                { plot: { x: [i - half, i + half], y: 0 } },
              ),
            ]
          }),
          ...(normalised
            ? []
            : stack.map(([name], k) =>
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
              )),
          zeroAxis(kit, "horizontal"),
          ...labels,
        ],
      ),
      kit,
      normalised ? roundedNote(periods.map((_, i) => amounts.map((values) => values[i]!))) : "",
      key,
    )
  },
})
