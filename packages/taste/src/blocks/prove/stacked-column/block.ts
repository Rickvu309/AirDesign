import {
  advise,
  BlockPropertyError,
  choice,
  counts,
  names,
  type Property,
  rampFill,
  rampSteps,
  series,
  text,
  keysOf,
} from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type LegendAnchor, shades } from "../../../parts/index.js"
import {
  chartFrame,
  zeroAxis,
  conciseValue,
  seriesFigures,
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
const rules = counts({ keyed: 6, parts: 5, mostParts: 12, periods: 20, mostPeriods: 40 })

const focusParts: Property<string | readonly string[] | null> = {
  type: "the part the title is about, drawn on the zero line in the accent, or a list of the parts whose sum the title claims, which share the accent and print their sum beside the first column, or the last when you add its period name; leave it out for the first part",
  default: null,
  accepts: (value): value is string | readonly string[] | null =>
    value === null ||
    text("").accepts(value) ||
    (Array.isArray(value) &&
      value.length > 0 &&
      value.length <= rules.mostParts + 1 &&
      value.every((each) => text("").accepts(each) && each.trim() !== "") &&
      new Set(value).size === value.length),
}

export const stackedColumn = defineBlock({
  name: "stacked-column",
  evidence: ["Volumes, their parts or a related rate over time", "Several totals split into the same parts"],
  purpose: "Split totals into parts.",
  guidance:
    "Use at most four parts, five for an ordered scale such as age bands, and combine the rest as Other. When the title claims the sum of several parts, such as 71% who call it urgent or important, list those parts in focus, with the period it names when that is the last; the first by default. The chart leaves room beside it for a takeaway.",
  layout: "plot",
  labelsApart: true,
  minimum: ({ variant }) => ({
    w: variant === "100%" ? "{sizing.stackedColumn.minimum.percent.w}" : "{sizing.stackedColumn.minimum.w}",
    h: "{sizing.stackedColumn.minimum.h}",
  }),
  props: {
    title: text("Cloud grows to half of revenue as licences shrink", titleMeaning),
    subtitle: text("Group revenue by product line, 2022–2026E, $M (E: estimate)", subtitleMeaning),
    periods: names(
      ["2022", "2023", "2024", "2025", "2026E"],
      { min: 1, max: rules.mostPeriods },
      `different names, 2 to ${String(rules.periods)} reading best`,
    ),
    parts: series(
      [
        ["Cloud", [12, 21, 33, 46, 60]],
        ["Licences", [41, 39, 36, 32, 29]],
        ["Services", [18, 19, 20, 21, 22]],
        ["Support", [9, 10, 10, 11, 11]],
      ],
      { min: 1, max: rules.mostParts },
      `a list of up to ${String(rules.mostParts)} [name, values] series with different names, 2 to ${String(rules.parts)} reading best, one value per period`,
    ),
    focus: focusParts,
    suffix: text("", suffixMeaning),
    source: sourceProperty,
    variant: choice(["absolute", "100%"], "absolute"),
  },
  variants: ["absolute", "100%"],
  build: ({ source, title, subtitle, periods, parts: given, focus: named, suffix, variant }, kit) => {
    const listed = named === null ? [] : typeof named === "string" ? [named] : named
    const claimedPeriods = listed.filter((each) => periods.includes(each))
    const claimedParts = listed.filter((each) => !periods.includes(each))
    const claimed = claimedParts.length === 0 ? [given[0]![0]] : claimedParts
    const focus = claimed[0]!
    const lit = (name: string) => claimed.includes(name)
    if (
      given.some(
        ([, values]) => values.length !== periods.length || values.some((value) => value === null || value < 0),
      )
    )
      throw new BlockPropertyError(
        "parts",
        `stacked-column: give each part one value of zero or more per period, ${String(periods.length)} values`,
      )
    if (claimed.some((each) => !given.some(([name]) => name === each)))
      throw new BlockPropertyError(
        "focus",
        `stacked-column: focus must be one of ${given.map(([name]) => JSON.stringify(name)).join(", ")}`,
      )
    if (claimedPeriods.length > 1)
      throw new BlockPropertyError("focus", "stacked-column: focus names one period for the claimed sum")
    const claimAt = claimedPeriods.length === 0 ? 0 : periods.indexOf(claimedPeriods[0]!)
    const claimBeside = claimed.length > 1 && (claimAt === 0 || claimAt === periods.length - 1)
    if (claimed.length > 1 && !claimBeside)
      advise(
        "focus",
        "block-form",
        `The sum for ${JSON.stringify(periods[claimAt])} is left out, because it prints only beside the first or the last column. Put the period the title names first or last.`,
      )
    if (given.length > rules.parts)
      advise(
        "parts",
        "block-count",
        `${String(given.length)} parts are more than the ${String(rules.parts)} a stack reads well with. Combine the smallest parts as Other.`,
      )
    if (given.length < 2)
      advise(
        "parts",
        "block-count",
        "A stack splits a total into 2 parts or more, and this one has 1. Add the other parts, or use the column block.",
      )
    if (periods.length > rules.periods)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} columns are more than the ${String(rules.periods)} that read well. Use longer periods, such as years, or show the trend with the area block.`,
      )
    if (periods.length < 2)
      advise(
        "periods",
        "block-count",
        "The chart compares 2 columns or more, and this one has 1. Add periods, or show one whole with the composition-bar block.",
      )
    const labelledShare = kit.number("{layout.region.stackedColumn.labelledShare}")
    const rank = (name: string) => (lit(name) ? claimed.indexOf(name) : claimed.length + Number(name === "Other"))
    const stack = given.toSorted(([a], [b]) => rank(a) - rank(b))
    const keyed = keysOf(given.map(([name]) => name))
    const partKeys = stack.map((each) => keyed[given.indexOf(each)]!)
    const periodKeys = keysOf(periods)
    const amounts = stack.map(([, values]) => values.map((value) => value!))
    const values = amounts.flat()
    const magnitude = Math.floor(Math.log10(Math.max(...values)))
    const digits = Math.min(digitsOf(values), Math.max(0, 2 - magnitude))
    const plain = magnitude >= -2 && magnitude <= 2
    const segmentFigures = seriesFigures(values, digits, suffix)
    const segmentValue = (value: number) =>
      plain ? shown(value, digits, suffix) : magnitude < -2 ? conciseValue(value, suffix) : segmentFigures(value)
    const totals = periods.map((_, i) => amounts.reduce((sum, values) => sum + values[i]!, 0))
    const totalValue = (value: number) => (magnitude < -2 ? conciseValue(value, suffix) : segmentFigures(value))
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
    const segmentText = (value: number, i: number, marked: boolean) =>
      normalised
        ? shown(height(value, i) * fixedFacts.percentPerWhole, 0, marked && i === 0 ? "%" : "")
        : segmentValue(value)
    const slot = (kit.number("{layout.region.stack.w}") - kit.number("{layout.region.barNames.w}")) / periods.length
    const column = Math.min(slot * kit.number("{chart.stackShare}"), kit.number("{chart.stackMax}"))
    const crowdedWith = (marked: boolean) =>
      amounts.some((values) =>
        values.some(
          (value, i) => kit.labelSize(segmentText(value, i, marked)).w + kit.number("{gap.related}") > column,
        ),
      )
    const marked = !crowdedWith(true)
    const crowded = !marked && crowdedWith(false)
    const totalsCrowded = totals.some(
      (total) => kit.labelSize(totalValue(total)).w + kit.number("{gap.related}") > slot,
    )
    const nameRoom = Math.max(...periods.map((period) => kit.labelSize(period).w)) + kit.number("{gap.related}")
    const nameEvery = periods.length > rules.periods ? Math.max(1, Math.ceil(nameRoom / slot)) : 1
    const ended = (i: number) => !totalsCrowded || i === 0 || i === last || i === claimAt
    const claimTop = height(below(claimed.length, claimAt), claimAt)
    const claimText = normalised
      ? shown(claimTop * fixedFacts.percentPerWhole, 0, "%")
      : totalValue(below(claimed.length, claimAt))
    const gap = kit.number("{gap.related}")
    const bracketW = kit.number("{part.bracket.width}")
    const onRight = claimBeside && claimAt > 0
    const room = onRight ? gap + bracketW + gap + kit.labelSize(claimText, "heading").w + gap : 0
    const joined = rampFill("sequential", rampSteps[1]!)
    const color = (name: string, k: number) =>
      name !== focus && lit(name)
        ? { ramp: joined }
        : {
            emphasis: name === focus ? "emphasised" : "default",
            shade: shades[Math.max(0, k - claimed.length) % shades.length]!,
          }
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
    const keyBeside = normalised && stack.length <= rules.keyed
    const { key, labels } = keyBeside
      ? kit.legendNames(
          entries,
          [last].map((i) =>
            stack
              .map(([name], k): LegendAnchor => ({
                place: { plot: { x: "end", y: labelCentre(k), offset: { x: room } } },
                text: lit(name) ? `**${name}**` : name,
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
    const claimMarks = !claimBeside
      ? []
      : [
          kit.part(
            "bracket",
            { name: "Claim bracket", emphasis: "emphasised", opens: onRight ? "left" : "right" },
            {
              plot: { x: onRight ? "end" : "start", y: [0, claimTop], offset: { x: onRight ? gap : 0 } },
              sizing: { w: "fixed", h: "fill" },
            },
          ),
          kit.part(
            "value-label",
            { name: "Claim", text: claimText, size: "headline", ink: "accent", emphasis: "emphasised", side: "none" },
            {
              plot: {
                x: onRight ? "end" : "start",
                y: claimTop * half,
                align: onRight ? "center-left" : "center-right",
                offset: { x: onRight ? gap * 2 + bracketW : -gap - bracketW },
              },
              sizing: { w: "hug", h: "hug" },
            },
          ),
        ]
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
                const accent = name === focus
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
                  ...(to - from < top * labelledShare || crowded
                    ? []
                    : [
                        kit.part(
                          "value-label",
                          {
                            name: `Value: ${place}`,
                            text: segmentText(value, i, marked),
                            side: "inside",
                            on: accent ? "accent" : "page",
                            figures: "tabular",
                          },
                          { plot: { x: i, y: (from + to) * half } },
                        ),
                      ]),
                ]
              }),
              ...(normalised || !ended(i)
                ? []
                : [
                    kit.part(
                      "value-label",
                      { name: `Total: ${key}`, text: totalValue(totals[i]!), side: "above" },
                      { plot: { x: i, y: totals[i]! } },
                    ),
                  ]),
              ...((last - i) % nameEvery === 0
                ? [
                    kit.part(
                      "label",
                      { name: `Name: ${key}`, text: period, emphasis: "muted", size: "caption", side: "below" },
                      nameEvery === 1
                        ? { plot: { x: [i - half, i + half], y: 0 } }
                        : { plot: { x: i, y: 0 }, sizing: { w: "hug", h: "hug" } },
                    ),
                  ]
                : []),
            ]
          }),
          ...(keyBeside
            ? []
            : stack.map(([name], k) =>
                kit.part(
                  "label",
                  {
                    name: `Part: ${partKeys[k]!}`,
                    text: lit(name) ? `**${name}**` : name,
                    size: "caption",
                    side: "right",
                  },
                  {
                    plot: { x: "end", y: labelCentre(k), offset: { x: room } },
                    sizing: { w: "hug", h: "hug" },
                  },
                ),
              )),
          zeroAxis(kit, "horizontal"),
          ...labels,
          ...claimMarks,
        ],
      ),
      kit,
      normalised ? roundedNote(periods.map((_, i) => amounts.map((values) => values[i]!))) : "",
      key,
    )
  },
})
