import { BlockPropertyError, choice, keysOf, names, type Series, series, text } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child } from "../block-tree.js"
import { isStrong, rampFill, type RampStep, rampSteps } from "../ramps.js"
import { chartFrame, digitsOf, shown, subtitleMeaning, suffixMeaning, swatchKey, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"

const block = "diverging-bar"
const half = 1 / 2
const forms = ["regular", "compact"] as const
const orders = ["positive", "negative", "given"] as const
const rounding = "Figures may not sum to 100% due to rounding."
const neutralStep = rampSteps[Math.floor(rampSteps.length / 2)]!

type Row = readonly [name: string, shares: readonly number[]]
type Scale = {
  readonly negatives: readonly number[]
  readonly positives: readonly number[]
  readonly neutral: number | undefined
  readonly steps: readonly RampStep[]
}

function named(field: string, value: string, listed: readonly string[]) {
  if (value !== "" && !listed.includes(value))
    throw new BlockPropertyError(
      field,
      `${block}: ${field} must be "" or one of ${listed.map((each) => JSON.stringify(each)).join(", ")}`,
    )
}

function scaleOf(answers: readonly string[], neutral: string): Scale {
  named("neutral", neutral, answers)
  const neutralAt = answers.indexOf(neutral)
  const scored = answers.flatMap((_, at) => (at === neutralAt ? [] : [at]))
  if (scored.length % 2 !== 0)
    throw new BlockPropertyError(
      "answers",
      `${block}: give as many negative answers as positive, in scale order, and name the neutral or "Don't know" answer in neutral`,
    )
  const side = scored.length * half
  const negatives = scored.slice(0, side)
  const positives = scored.slice(side)
  const steps = answers.map((_, at) =>
    at === neutralAt
      ? neutralStep
      : negatives.includes(at)
        ? rampSteps[negatives.indexOf(at)]!
        : rampSteps.at(positives.indexOf(at) - positives.length)!,
  )
  return { negatives, positives, neutral: neutralAt < 0 ? undefined : neutralAt, steps }
}

function rowsOf(given: readonly Series[], count: number): readonly Row[] {
  if (given.some(([, shares]) => shares.length !== count || shares.some((share) => share === null || share < 0)))
    throw new BlockPropertyError(
      "rows",
      `${block}: give each row one share of zero or more per answer, ${String(count)} shares`,
    )
  return given.map(([name, shares]) => [name, shares.map((share) => share!)])
}

const sumOf = (shares: readonly number[], at: readonly number[]) => at.reduce((sum, each) => sum + shares[each]!, 0)

function ordered(rows: readonly Row[], total: string, order: (typeof orders)[number], scale: Scale): readonly Row[] {
  const first = rows.filter(([name]) => name === total)
  const rest = rows.filter(([name]) => name !== total)
  const side = order === "negative" ? scale.negatives : scale.positives
  return [...first, ...(order === "given" ? rest : rest.toSorted(([, a], [, b]) => sumOf(b, side) - sumOf(a, side)))]
}

export const divergingBar = defineBlock({
  name: "diverging-bar",
  need: "prove",
  purpose: "Show survey answers on one scale, from disagree to agree.",
  guidance:
    'Give the answers in scale order, most negative first, with as many negative answers as positive and at most five in all; name a neutral or "Don\'t know" answer in neutral to draw it grey, set apart at the right. Each row gives one share in percent per answer. Rows sort by their positive share unless order is "given"; name a row that totals the others in total to draw it first, set apart. Two rows of one question read better as a composition bar.',
  layout: "plot",
  minimum: {
    regular: { w: "{sizing.divergingBar.minimum.regular.w}" },
    compact: { w: "{sizing.divergingBar.minimum.compact.w}" },
  },
  forms,
  props: {
    title: text("Customer service staff are the least likely to recommend the council as an employer", titleMeaning),
    subtitle: text(
      "“I would recommend the council as a place to work”, staff survey 2026, % of staff by directorate",
      subtitleMeaning,
    ),
    answers: names(
      ["Strongly disagree", "Disagree", "Neither", "Agree", "Strongly agree"],
      { min: 2, max: 5 },
      "answers in scale order, most negative first; combine a longer scale into at most five groups",
    ),
    neutral: text("Neither", 'the neutral or "Don\'t know" answer, drawn grey and set apart at the right, or ""'),
    rows: series(
      [
        ["All staff", [6, 13, 21, 41, 19]],
        ["Housing", [7, 15, 23, 39, 16]],
        ["Digital", [3, 8, 17, 46, 26]],
        ["Customer service", [12, 21, 24, 32, 11]],
        ["Finance", [4, 11, 20, 45, 20]],
        ["Planning", [6, 12, 22, 42, 18]],
      ],
      { min: 2, max: 20 },
      "a list of 2 to 20 [name, shares] rows with different names, one share in percent per answer; split more rows by topic",
    ),
    total: text("All staff", 'the row that totals the others, drawn first and set apart, or ""'),
    order: choice(orders, "positive"),
    suffix: text("%", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, answers, neutral, rows: given, total, order, suffix }, kit, form) => {
    const scale = scaleOf(answers, neutral)
    named(
      "total",
      total,
      given.map(([name]) => name),
    )
    const rows = ordered(rowsOf(given, answers.length), total, order, scale)
    const answerKeys = keysOf(answers)
    const rowKeys = keysOf(rows.map(([name]) => name))
    const digits = digitsOf(rows.flatMap(([, shares]) => shares))
    const left = Math.max(...rows.map(([, shares]) => sumOf(shares, scale.negatives)))
    const right = Math.max(...rows.map(([, shares]) => sumOf(shares, scale.positives)))
    const apart = (left + right) * kit.number("{layout.region.divergingBar.neutralGapShare}")
    const neutralFrom = right + apart
    const widest =
      scale.neutral === undefined ? right : neutralFrom + Math.max(...rows.map(([, s]) => s[scale.neutral!]!))
    const least =
      (widest + left) *
      kit.number(
        form === "regular"
          ? "{layout.region.divergingBar.regular.labelRoomShare}"
          : "{layout.region.divergingBar.compact.labelRoomShare}",
      )
    const spans = (shares: readonly number[]) => {
      const placed = new Map<number, readonly [number, number]>()
      scale.negatives.toReversed().reduce((end, at) => (placed.set(at, [end - shares[at]!, end]), end - shares[at]!), 0)
      scale.positives.reduce((start, at) => (placed.set(at, [start, start + shares[at]!]), start + shares[at]!), 0)
      if (scale.neutral !== undefined) placed.set(scale.neutral, [neutralFrom, neutralFrom + shares[scale.neutral]!])
      return placed
    }
    const ends = new Set([scale.negatives[0], scale.positives[0], scale.neutral])
    const bars: readonly Child[] = rows.flatMap(([, shares], i) =>
      [...spans(shares)].flatMap(([at, [from, to]]) => {
        const value = shares[at]!
        if (value === 0) return []
        const place = `${answerKeys[at]!} in ${rowKeys[i]!}`
        const ramp = rampFill("diverging", scale.steps[at]!)
        return [
          kit.part(
            "segment",
            {
              name: `Segment: ${place}`,
              ramp,
              on: ends.has(at) ? "zero" : "segment",
              orientation: "horizontal",
            },
            { plot: { x: [from, to], y: i } },
          ),
          ...(value < least
            ? []
            : [
                kit.part(
                  "value-label",
                  {
                    name: `Value: ${place}`,
                    text: shown(value, digits, suffix),
                    side: "inside",
                    on: isStrong(ramp) ? "accent" : "page",
                  },
                  { plot: { x: (from + to) * half, y: i } },
                ),
              ]),
        ]
      }),
    )
    const running = [...scale.negatives, ...scale.positives, ...(scale.neutral === undefined ? [] : [scale.neutral])]
    const key = swatchKey(
      running.map((at) => ({
        key: answerKeys[at]!,
        words: answers[at]!,
        name: `Answer: ${answerKeys[at]!}`,
        swatch: { ramp: rampFill("diverging", scale.steps[at]!) },
      })),
      kit,
    )
    const sums = rows.some(([, shares]) => shares.reduce((sum, each) => sum + each, 0) !== fixedFacts.percentPerWhole)
    return chartFrame(
      "Diverging bar chart",
      "{layout.region.body.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Plot",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "plot",
            x: { kind: "linear", min: -left, max: widest > -left ? widest : 1 },
            y: { kind: "band", count: rows.length, share: "{chart.divergingShare}", max: "{chart.barMax}" },
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: [
          ...rows.map(([name], i) =>
            kit.part(
              "label",
              {
                name: `Name: ${rowKeys[i]!}`,
                text: name === total ? `**${name}**` : name,
                size: "caption",
                side: "left",
              },
              { plot: { x: "start", y: i }, sizing: { w: "hug", h: "hug", maxW: "{layout.region.barNames.w}" } },
            ),
          ),
          ...bars,
          ...(total === "" ? [] : [kit.part("gridline", { name: "Total rule" }, { plot: { y: half } })]),
          kit.part("reference-line", { name: "Middle line", orientation: "vertical" }, { plot: { x: 0 } }),
        ],
      },
      kit,
      sums ? rounding : "",
      key,
    )
  },
  advice: "Shorten the row names and the title, or split the rows into two charts.",
})
