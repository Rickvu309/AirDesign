import { advise, BlockPropertyError, filled, keysOf, rows, series, text, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, originBox, plotFrame } from "../../../tree/index.js"
import { niceTicks } from "../../../tree/index.js"
import {
  chartFrame,
  digitsOf,
  shown,
  suffixMeaning,
  periodLabels,
  subtitleMeaning,
  titleMeaning,
  chartValueAxis,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ most: 40, phases: 4, listedPhases: 12, limits: 3, withWarnings: 5 })
const gutter = "{sizing.controlGutter}"
const words = [
  "Lower control limit",
  "Centre line",
  "Upper control limit",
  "Lower warning limit",
  "Upper warning limit",
]
const roles = ["Lower control", "Centre", "Upper control", "Lower warning", "Upper warning"]

export const controlChart = defineBlock({
  name: "control-chart",
  evidence: ["Process readings and control limits"],
  purpose: "Monitor process variation over time against established control limits.",
  guidance:
    "Use 2 to 40 observations in sample order. Give established limits and their method. This chart highlights observations outside a control limit. For a longer series, use additional panels. Use a line chart until a baseline is established.",
  layout: "plot",
  minimum: { w: "{sizing.controlChart.minimum.w}", h: "{sizing.controlChart.minimum.h}" },
  props: {
    title: text("One wait-time spike exceeded the control limit", titleMeaning),
    subtitle: text("Weekly median check-in wait (min), Riverside clinic, Aug–Oct 2026", subtitleMeaning),
    samples: rows([
      ["W1", 28],
      ["W2", 30],
      ["W3", 29],
      ["W4", 45],
      ["W5", 31],
      ["W6", 29],
      ["W7", 30],
      ["W8", 23],
      ["W9", 24],
      ["W10", 24],
      ["W11", 22],
      ["W12", 24],
    ]),
    limits: series(
      [
        ["W1", [19, 29, 39]],
        ["W8", [15, 24, 33]],
      ],
      { min: 1, max: rules.listedPhases },
      "a list of up to 12, four or fewer reading best, of [first sample in the phase, [lower, centre, upper]] from an established baseline, in time order. To add warning limits, append lower warning and upper warning to the values",
    ),
    suffix: text(" min", suffixMeaning),
    method: filled("Individuals chart with 3 sigma limits", "the method used to establish the limits"),
    change: text(
      "New check-in desk opened in W8",
      "the process change and its start for every recalculated phase, or empty for a single phase",
    ),
    note: text("", "reason for a missing observation"),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, samples, limits, suffix, method, change, note }, kit) => {
    if (samples.length < 2)
      throw new BlockPropertyError("samples", "control-chart: give 2 or more samples in time order.")
    if (samples.length > rules.most)
      advise(
        "samples",
        "block-count",
        `${String(samples.length)} samples are more than the ${String(rules.most)} a control chart reads well with. Split the series across panels with the same scale.`,
      )
    if (limits.length > rules.phases)
      advise(
        "limits",
        "block-count",
        `${String(limits.length)} phases are more than the ${String(rules.phases)} a control chart reads well with. Split the phases across panels, or keep the limits the message needs.`,
      )
    const periods = samples.map(([period]) => period)
    const values = samples.map(([, value]) => value)
    if (values.every((value) => value === null))
      throw new BlockPropertyError("samples", "control-chart: give at least one measured observation.")
    if (values.includes(null) && note.trim() === "")
      advise(
        "note",
        "block-form",
        "an observation is missing, so the line breaks there without a reason. Say in note why it is missing.",
      )
    if (limits.length > 1 && change.trim() === "")
      advise(
        "change",
        "block-form",
        `the limits are recalculated for ${String(limits.length)} phases without a reason. State the process change behind each new phase.`,
      )
    const phases = limits.map(([start, levels], i) => {
      const from = periods.indexOf(start)
      const next = limits[i + 1]
      const to = next === undefined ? periods.length - 1 : periods.indexOf(next[0]) - fixedFacts.half
      const [lo, centre, hi, warnLo, warnHi] = levels
      if (
        (i === 0 ? from !== 0 : from <= periods.indexOf(limits[i - 1]![0])) ||
        to < from ||
        lo == null ||
        centre == null ||
        hi == null ||
        !(lo < centre && centre < hi) ||
        (levels.length !== rules.limits &&
          (levels.length !== rules.withWarnings ||
            warnLo == null ||
            warnHi == null ||
            !(lo < warnLo && warnLo < centre && centre < warnHi && warnHi < hi)))
      )
        throw new BlockPropertyError(
          "limits",
          "control-chart: give established, ordered limits starting at the first sample. Use a line chart if you lack a baseline.",
        )
      return { start, from, to, lo, hi, levels }
    })
    const margin = kit.number("{layout.region.controlChart.limitMargin}")
    const widest = Math.max(...phases.map(({ lo, hi }) => hi - lo))
    const ticks = niceTicks(
      [
        ...phases.flatMap(({ lo, hi }) => [lo - widest * margin, hi + widest * margin]),
        ...values.flatMap((value) => (value === null ? [] : [value])),
      ],
      false,
    )
    const last = periods.length - 1
    const down = (value: number) => (ticks.high - value) / (ticks.high - ticks.low)
    const keys = keysOf(periods)
    const digits = digitsOf(values)
    const paths = phases.flatMap(({ from, to, start, levels }, i): readonly Child[] =>
      levels.flatMap((value, k) => {
        if (value === null) return []
        const name = roles[k]!
        const dash = k >= rules.limits ? "dash" : k === 1 ? "dot" : "solid"
        return [
          dash === "solid"
            ? kit.part(
                "reference-line",
                { name: `${name}: ${start}` },
                {
                  plot: { x: [i === 0 ? from : from - fixedFacts.half, to], y: value },
                },
              )
            : kit.part(
                "line",
                {
                  name: `${name}: ${start}`,
                  points: [
                    [0, down(value)],
                    [1, down(value)],
                  ],
                  dash,
                  on: "columns",
                },
                {
                  plot: { x: [i === 0 ? from : from - fixedFacts.half, to] },
                },
              ),
          ...(i !== phases.length - 1 || k >= rules.limits
            ? []
            : [
                kit.part(
                  "threshold-label",
                  { name: `${name} label`, text: words[k], tone: "plain", side: "right" },
                  {
                    box: originBox(gutter, 0),
                    sizing: { w: "fixed", h: "hug" },
                    plot: { x: "end", y: value },
                  },
                ),
              ]),
        ]
      }),
    )
    const observations = values.flatMap((value, i) => {
      if (value === null) return []
      const { lo, hi } = phases.findLast(({ from }) => from <= i)!
      const breach = Math.max(lo - value, value - hi)
      return [{ value, i, breach, upper: value > hi }]
    })
    const strongest = observations.reduce<(typeof observations)[number] | undefined>(
      (best, each) => (each.breach > (best?.breach ?? 0) ? each : best),
      undefined,
    )
    const warnings = phases.some(({ levels }) => levels.length === rules.withWarnings)
    const foot = [
      method,
      warnings ? "Dashed lines show upper and lower warning limits" : "",
      "Large dots = outside limits",
      ...(phases.length > 1 ? [change] : []),
      note,
    ]
      .filter((line) => line !== "")
      .map((line) => line.replace(/\.$/u, ""))
      .join(". ")
    return chartFrame(
      "Control chart",
      "{layout.region.body.w}",
      { title, subtitle, source },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: { kind: "linear", min: 0, max: last },
          y: { kind: "linear", min: ticks.low, max: ticks.high },
        },
        [
          chartValueAxis(ticks, kit),
          ...periodLabels(periods, ticks.low, kit),
          ...phases
            .slice(1)
            .map(({ start, from }) =>
              kit.part(
                "reference-line",
                { name: `Phase starts: ${start}`, orientation: "vertical" },
                { plot: { x: from - fixedFacts.half } },
              ),
            ),
          ...paths,
          kit.part("line", {
            name: "Observations",
            points: values.map((value, i) => (value === null ? null : [i / last, down(value)])),
          }),
          ...observations.map(({ value, i, breach }) => {
            const plot = { x: i, y: value }
            return breach <= 0
              ? kit.part("point", { name: `Point: ${keys[i]!}` }, { plot })
              : kit.part("highlight", { name: `Signal: ${keys[i]!}`, look: "signal" }, { plot })
          }),
          ...(strongest === undefined
            ? []
            : [
                kit.part(
                  "value-label",
                  {
                    name: `Signal label: ${keys[strongest.i]!}`,
                    text: `${periods[strongest.i]!}: ${shown(strongest.value, digits, suffix)}, ${strongest.upper ? "above" : "below"} limit`,
                    emphasis: "emphasised",
                    side: "above",
                  },
                  { plot: { x: strongest.i, y: ticks.high } },
                ),
                kit.part("leader-line", {
                  name: "Signal leader",
                  from: `Signal label: ${keys[strongest.i]!}`,
                  to: `Signal: ${keys[strongest.i]!}`,
                  fromSite: "b",
                  toSite: "t",
                }),
              ]),
        ],
      ),
      kit,
      foot,
    )
  },
  advice: "Use short sample names or show fewer samples in each panel.",
})
