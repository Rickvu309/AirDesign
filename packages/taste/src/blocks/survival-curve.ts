import { BlockPropertyError, choice, filled, keysOf, list, type Property, text, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame, Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { subtitleMeaning, titleMeaning, valueLabels } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { groupChart } from "./group-plot.js"

const rules = counts({
  labelLetters: 17,
  usualGroups: 2,
  maxGroups: 4,
  maxTimes: 8,
  compactTimes: 4,
  countField: 3,
  censorField: 4,
  maxPoints: 40,
  maxCensors: 24,
  fields: 5,
  probabilityIntervals: 4,
})
const minimumHeights = [
  "{sizing.survivalCurve.minimum.extra0.h}",
  "{sizing.survivalCurve.minimum.extra1.h}",
  "{sizing.survivalCurve.minimum.extra2.h}",
  "{sizing.survivalCurve.minimum.extra3.h}",
  "{sizing.survivalCurve.minimum.extra4.h}",
  "{sizing.survivalCurve.minimum.extra5.h}",
  "{sizing.survivalCurve.minimum.extra6.h}",
] as const
const advice = "Use a companion slide for more groups or follow-up detail, or report a labelled time-to-event summary."
const flat = { t: 0, r: 0, b: 0, l: 0 }
const treatments = ["solid", "dashed", "dotted", "marked"] as const
type Treatment = (typeof treatments)[number]
type Estimate = readonly [time: number, percent: number | null]
type Point = readonly [time: number, percent: number]
type Arm = readonly [
  name: string,
  treatment: Treatment,
  estimates: readonly Estimate[],
  counts: readonly (number | null)[],
  censorTimes: readonly number[],
]

const nameOf = filled("")
const treatmentOf = choice(treatments, "solid")
const probability = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= fixedFacts.percentPerWhole
const time = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= fixedFacts.survivalTimeLimit
const count = (value: unknown): value is number | null =>
  value === null || (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
const estimate = (value: unknown): value is Estimate =>
  Array.isArray(value) && value.length === 2 && time(value[0]) && (value[1] === null || probability(value[1]))
const timeValue: Property<number> = { type: "number in the stated time unit", default: 0, accepts: time }

const arm: Property<Arm> = {
  type: "[group name, solid/dashed/dotted/marked, [[time, percentage or null], ...], [counts or null], [censor times]]",
  default: ["", "solid", [], [], []],
  accepts: (value): value is Arm =>
    Array.isArray(value) &&
    value.length === rules.fields &&
    nameOf.accepts(value[0]) &&
    treatmentOf.accepts(value[1]) &&
    Array.isArray(value[2]) &&
    value[2].length <= rules.maxPoints &&
    value[2].every(estimate) &&
    Array.isArray(value[rules.countField]) &&
    value[rules.countField].length <= rules.maxTimes &&
    value[rules.countField].every(count) &&
    Array.isArray(value[rules.censorField]) &&
    value[rules.censorField].length <= rules.maxCensors &&
    value[rules.censorField].every(time),
}

const increasing = (values: readonly number[]) => values.every((value, at) => at === 0 || value > values[at - 1]!)
const startOf = (rising: boolean) => (rising ? 0 : fixedFacts.percentPerWhole)
const wraps = (name: string) => name.length > rules.labelLetters

function minimumHeight(arms: readonly Arm[]): `{${string}}` {
  const extraRows = Math.max(0, arms.length - rules.usualGroups) + arms.filter(([name]) => wraps(name)).length
  return minimumHeights[extraRows]!
}

function riskPositions(arms: readonly Arm[], kit: Kit) {
  const wrapPitch = kit.number("{layout.region.survivalCurve.wrapPitch}")
  const riskPitch = kit.number("{layout.region.survivalCurve.riskPitch}")
  let y = -kit.number("{layout.region.survivalCurve.firstRiskRow}")
  return arms.map(([name]) => {
    const added = wraps(name) ? wrapPitch : 0
    const center = y - added * fixedFacts.half
    y -= riskPitch + added
    return center
  })
}
const dashOf = (treatment: Treatment) => (treatment === "dotted" ? "dot" : "dash")

function checkArm(
  [name, , estimates, counts, censors]: Arm,
  riskTimes: readonly number[],
  rising: boolean,
  tailShare: number,
) {
  if (
    estimates.length < 2 ||
    estimates[0]?.[0] !== 0 ||
    estimates.at(-1)?.[0] !== riskTimes.at(-1) ||
    !increasing(estimates.map(([at]) => at)) ||
    estimates[0][1] !== startOf(rising)
  )
    throw new BlockPropertyError(
      "arms",
      `Give ${name} ordered estimates from time zero at ${String(startOf(rising))}% through the last displayed time. Use null where an estimate is unavailable.`,
    )
  const known = estimates.flatMap(([, value]) => (value === null ? [] : [value]))
  if (known.length < 2)
    throw new BlockPropertyError("arms", `Give at least two supported estimates for ${name}. ${advice}`)
  if (known.some((value, at) => at > 0 && (rising ? value < known[at - 1]! : value > known[at - 1]!)))
    throw new BlockPropertyError(
      "arms",
      rising ? `Cumulative incidence cannot fall for ${name}.` : `Survival cannot rise for ${name}.`,
    )
  const first = counts[0]
  const knownCounts = counts.filter((value): value is number => value !== null)
  const last = knownCounts.at(-1)
  if (
    counts.length !== riskTimes.length ||
    first === 0 ||
    !knownCounts.some((value) => value > 0) ||
    knownCounts.some((value, at) => at > 0 && value > knownCounts[at - 1]!)
  )
    throw new BlockPropertyError(
      "arms",
      `Give ${name} one count for every risk time, starting with the group size. Counts cannot rise. Use null for an unavailable count.`,
    )
  if (last != null && (last === 0 || (first != null && last < first * tailShare))) {
    const threshold = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 }).format(tailShare)
    throw new BlockPropertyError(
      "arms",
      `End follow-up earlier while at least ${threshold} of ${name} is still at risk.`,
    )
  }
  if (!increasing(censors) || censors.some((at) => estimateAt(estimates, at) === null))
    throw new BlockPropertyError("arms", `Give ordered, distinct censor times within known follow-up for ${name}.`)
}

function estimateAt(estimates: readonly Estimate[], time: number): number | null {
  const point = estimates.findLast(([at]) => at <= time)
  return time > (estimates.at(-1)?.[0] ?? 0) ? null : (point?.[1] ?? null)
}

function stepsOf(estimates: readonly Estimate[]): readonly (Point | null)[] {
  return estimates.flatMap(([time, value], at): readonly (Point | null)[] => {
    const prior = estimates[at - 1]?.[1]
    if (value === null) return prior == null ? [null] : [[time, prior], null]
    return prior == null
      ? [[time, value]]
      : [
          [time, prior],
          [time, value],
        ]
  })
}

const curveWeight = "{part.line.weight.onColumns}"
const stepBox = { x: 0, y: 0, w: curveWeight, h: curveWeight, rotation: 0, flipH: false, flipV: false } as const

function censorMark(kit: Kit, name: string, plot?: Place["plot"]) {
  return kit.part(
    "target-mark",
    { name, orientation: "vertical" },
    {
      box: {
        x: 0,
        y: 0,
        w: "{part.target-mark.weight}",
        h: "{sizing.survivalCurve.censor}",
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fixed", h: "fixed" },
      ...(plot === undefined ? {} : { plot }),
    },
  )
}

function steps(key: string, estimates: readonly Estimate[], kit: Kit): readonly Child[] {
  return estimates.flatMap(([at, value], index): Child[] => {
    const prior = estimates[index - 1]
    if (prior === undefined || prior[1] === null) return []
    const [from, before] = prior
    return [
      kit.part(
        "step-line",
        { name: `Survival step: ${key} · ${String(at)}`, emphasis: "emphasised" },
        {
          box: stepBox,
          plot: { x: [from, at], y: before },
        },
      ),
      ...(value === null || value === before
        ? []
        : [
            kit.part(
              "step-line",
              { name: `Event change: ${key} · ${String(at)}`, emphasis: "emphasised" },
              {
                box: stepBox,
                sizing: { w: "fixed", h: "fill" },
                plot: { x: at, y: [before, value] },
              },
            ),
          ]),
    ]
  })
}

function drawnArm([, treatment, estimates, , censorTimes]: Arm, key: string, end: number, kit: Kit) {
  const curve =
    treatment === "solid"
      ? steps(key, estimates, kit)
      : [
          kit.part(
            "line",
            {
              name: `Survival track: ${key}`,
              on: "columns",
              dash: dashOf(treatment),
              points: stepsOf(estimates).map((point) =>
                point === null ? null : [point[0] / end, 1 - point[1] / fixedFacts.percentPerWhole],
              ),
            },
            { plot: { x: [0, end], y: [0, fixedFacts.percentPerWhole] } },
          ),
          ...(treatment !== "marked"
            ? []
            : estimates.flatMap(([x, y]) =>
                y === null
                  ? []
                  : [
                      kit.part(
                        "point",
                        { name: `Event mark: ${key} · ${String(x)}`, tone: "ink", fill: "ring" },
                        { plot: { x, y } },
                      ),
                    ],
              )),
        ]
  return [
    ...curve,
    ...censorTimes.flatMap((at): Child[] => {
      const y = estimateAt(estimates, at)
      return y === null ? [] : [censorMark(kit, `Censor: ${key} · ${String(at)}`, { x: at, y })]
    }),
  ]
}

function armSwatch(kit: Kit, key: string, treatment: Treatment): Child {
  const name = `Risk key: ${key}`
  const box = {
    x: 0,
    y: 0,
    w: "{sizing.survivalCurve.swatch}",
    h: "{sizing.survivalCurve.swatch.h}",
    rotation: 0,
    flipH: false,
    flipV: false,
  } as const
  const sizing = { w: "fixed", h: "fixed" } as const
  if (treatment === "solid")
    return kit.part(
      "step-line",
      { name, emphasis: "emphasised" },
      {
        box: { ...box, h: curveWeight },
        sizing,
      },
    )
  const stroke = kit.part(
    "line",
    {
      name,
      on: "columns",
      dash: dashOf(treatment),
      points: [
        [0, fixedFacts.half],
        [1, fixedFacts.half],
      ],
    },
    { box, sizing },
  )
  if (treatment !== "marked") return stroke
  return {
    type: "frame",
    name: `Marked risk key: ${key}`,
    props: {
      box,
      sizing,
      layout: {
        mode: "plot",
        x: { kind: "linear", min: 0, max: 1 },
        y: { kind: "linear", min: 0, max: 1 },
        padding: flat,
      },
    },
    children: [
      stroke,
      kit.part(
        "point",
        { name: `Risk ring: ${key}`, tone: "ink", fill: "ring" },
        { plot: { x: fixedFacts.half, y: fixedFacts.half } },
      ),
    ],
  }
}

function riskGroup(kit: Kit, name: string, words: string, y: number, swatch?: Child): LayoutFrame {
  return {
    type: "frame",
    name: `Risk label: ${name}`,
    props: {
      box: { x: 0, y: 0, w: "{sizing.survivalCurve.labels}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      plot: { x: "start", y },
      layout: { mode: "row", gap: "{space.125}", padding: { ...flat, r: "{space.300}" }, align: "center-left" },
    },
    children: [...(swatch === undefined ? [] : [swatch]), kit.part("label", { name, text: words, size: "caption" })],
  }
}

export const survivalCurve = defineBlock({
  name: "survival-curve",
  need: "prove",
  purpose: "Show event-free survival or cumulative incidence with aligned counts at risk.",
  guidance:
    "Give percentage estimates as steps from time zero to the last display time. Match every displayed risk time to a supplied count or null per group. Choose distinct line treatments and give censor times in the same unit. Use cumulative incidence for a rising estimate that starts at zero. End display while enough participants remain at risk.",
  layout: "plot",
  minimum: ({ arms }) => ({ w: "{sizing.survivalCurve.minimum.w}", h: minimumHeight(arms) }),
  props: {
    title: text("At 36 months, 56% stayed relapse-free with treatment and 39% with control", titleMeaning),
    subtitle: text("Relapse-free survival at Northlake trial sites, Canada, 2022–2025", subtitleMeaning),
    timeUnit: filled("Months since randomisation", "the time unit and origin shown on the horizontal axis"),
    estimateKind: choice(["survival", "cumulative incidence"], "survival"),
    riskTimes: list(timeValue, [0, 6, 12, 18, 24, 30, 36], rules.maxTimes),
    arms: list(
      arm,
      [
        [
          "Treatment",
          "solid",
          [
            [0, 100],
            [1.4, 98],
            [3.2, 94],
            [5.6, 90],
            [7.4, 87],
            [10.2, 83],
            [11.8, 80],
            [14.7, 77],
            [16.8, 74],
            [19.5, 70],
            [22.4, 67],
            [24.8, 63],
            [27.6, 61],
            [31.1, 58],
            [34.2, 56],
            [36, 56],
          ],
          [188, 155, 123, 96, 71, 52, 35],
          [5, 8.4, 12.9, 17.6, 21.1, 26.1, 30.2, 35.2],
        ],
        [
          "Control",
          "dashed",
          [
            [0, 100],
            [0.9, 97],
            [2.4, 92],
            [4.5, 87],
            [6.1, 82],
            [8.8, 75],
            [11.1, 70],
            [13.2, 66],
            [16.3, 61],
            [18.7, 57],
            [20.8, 53],
            [23.8, 48],
            [27.2, 45],
            [30.5, 42],
            [33.8, 39],
            [36, 39],
          ],
          [191, 147, 111, 84, 57, 41, 27],
          [3.7, 7.3, 10, 14.2, 17.2, 21.6, 25.2, 29.1, 35],
        ],
      ],
      rules.maxGroups,
      `up to four groups, each ${arm.type}. ${advice}`,
    ),
    sourceLine: text("Illustrative results from an invented trial."),
  },
  variants: [],
  forms: ["regular", "compact"],
  advice,
  build: ({ title, subtitle, timeUnit, estimateKind, riskTimes, arms, sourceLine }, kit, form) => {
    const end = riskTimes.at(-1)
    if (end === undefined || riskTimes[0] !== 0 || !increasing(riskTimes) || riskTimes.length < 2)
      throw new BlockPropertyError(
        "riskTimes",
        `Give two to eight distinct increasing times starting at zero. ${advice}`,
      )
    if (
      arms.length === 0 ||
      new Set(arms.map(([name]) => name)).size !== arms.length ||
      new Set(arms.map(([, treatment]) => treatment)).size !== arms.length
    )
      throw new BlockPropertyError("arms", "Give each group a different name and a different line treatment.")
    if (kit.number(minimumHeight(arms)) > kit.number("{sizing.survivalCurve.body.h}"))
      throw new BlockPropertyError("arms", `Shorten the group names or split the curves across slides. ${advice}`)
    const positions = riskPositions(arms, kit)
    const tailShare = kit.number("{layout.region.survivalCurve.tailShare}")
    for (const each of arms) checkArm(each, riskTimes, estimateKind === "cumulative incidence", tailShare)
    const keys = keysOf(arms.map(([name]) => name))
    const wanted = Math.min(rules.compactTimes, riskTimes.length)
    const keep = new Set(
      Array.from({ length: wanted }, (_, at) => Math.round((at * (riskTimes.length - 1)) / (wanted - 1))),
    )
    const columns = riskTimes.flatMap((time, index) => (form === "regular" || keep.has(index) ? [{ time, index }] : []))
    const tick = fixedFacts.percentPerWhole / rules.probabilityIntervals
    const timeRow = -kit.number("{layout.region.survivalCurve.timeRow}")
    const unitRow = -kit.number("{layout.region.survivalCurve.unitRow}")
    const ticks = {
      low: 0,
      high: fixedFacts.percentPerWhole,
      at: Array.from({ length: rules.probabilityIntervals + 1 }, (_, at) => at * tick),
      printed: Array.from({ length: rules.probabilityIntervals + 1 }, (_, at) => `${String(at * tick)}%`),
    }
    const plot: LayoutFrame = {
      type: "frame",
      name: "Plot",
      props: {
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "plot",
          x: { kind: "linear", min: 0, max: end },
          y: { kind: "linear", min: positions.at(-1)!, max: fixedFacts.percentPerWhole },
          padding: flat,
        },
      },
      children: [
        ...valueLabels(ticks, kit),
        ...ticks.at.slice(1).map((y) => kit.part("gridline", { name: `Probability: ${String(y)}` }, { plot: { y } })),
        kit.part("reference-line", { name: "Time baseline" }, { plot: { y: 0 } }),
        ...arms.flatMap((arm, at) => drawnArm(arm, keys[at]!, end, kit)),
        ...columns.map(({ time }) =>
          kit.part(
            "label",
            {
              name: `Risk time: ${String(time)}`,
              text: String(time),
              size: "caption",
              fit: "hug",
            },
            { plot: { x: time, y: timeRow } },
          ),
        ),
        kit.part(
          "label",
          { name: "Time unit", text: timeUnit, size: "caption", fit: "hug" },
          {
            plot: { x: end / 2, y: unitRow },
          },
        ),
        riskGroup(kit, "Risk heading", "**Number at risk**", unitRow),
        ...arms.flatMap(([name, treatment, , counts], at) => {
          const key = keys[at]!
          const y = positions[at]!
          return [
            riskGroup(kit, `Group: ${key}`, name, y, armSwatch(kit, key, treatment)),
            ...columns.map(({ time, index }) =>
              kit.part(
                "label",
                {
                  name: `Risk count: ${key} · ${String(time)}`,
                  text: String(counts[index] ?? "NA"),
                  size: "caption",
                  fit: "hug",
                },
                { plot: { x: time, y } },
              ),
            ),
          ]
        }),
      ],
    }
    const note = [
      ...(arms.some(([, , , counts]) => counts.includes(null)) ? ["NA means unavailable."] : []),
      sourceLine,
    ]
      .filter(Boolean)
      .join(" ")
    const hasCensors = arms.some(([, , , , censors]) => censors.length > 0)
    if (!hasCensors) return groupChart("Survival curve", { title, subtitle }, plot, note, kit)
    const frame = groupChart("Survival curve", { title, subtitle }, plot, "", kit)
    return {
      ...frame,
      children: [
        ...frame.children,
        {
          type: "frame",
          name: "Censor key and source",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap: "{gap.related}", padding: flat, align: "center-left", wrap: true },
          },
          children: [
            {
              type: "frame",
              name: "Censor key",
              props: {
                sizing: { w: "hug", h: "hug" },
                layout: { mode: "row", gap: "{space.100}", padding: flat, align: "center-left" },
              },
              children: [
                censorMark(kit, "Censor key tick"),
                kit.part("label", { name: "Censor key label", text: "Censored", size: "caption", fit: "hug" }),
              ],
            },
            ...(note === ""
              ? []
              : [kit.part("label", { name: "Note", text: note, size: "caption", emphasis: "muted", fit: "hug" })]),
          ],
        },
      ],
    }
  },
})
