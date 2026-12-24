import { advise, BlockPropertyError, choice, list, reference, text, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { number } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, plotFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { chartFrame, digitsOf, shown, suffixMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = {
  ...counts({ fewest: 5, most: 30, listed: 60, everyEdge: 12, everySecondEdge: 24, fifth: 5 }),
  near: fixedFacts.histogramEdgeTolerance,
}
const half = 1 / 2
const opens = ["none", "first", "last", "both"] as const

type Bin = { readonly name: string; readonly low: number | null; readonly high: number | null; readonly count: number }
type Edge = { readonly text: string; readonly at: number }
type Focus = readonly (number | null)[]

const subtitleMeaning =
  'text naming what was counted, the scope, period and unit of the counts, such as "Share of home insurance claims paid in FY26, %"'
const focusMeaning =
  "[] to paint every bin in the accent, or a [from, to] pair of bin edges around the bins the title is about, null for an open end, such as [12, null] for 12 and above"

function binsOf(from: number, width: number, counts: readonly number[], open: (typeof opens)[number]) {
  const first = open === "first" || open === "both" ? 1 : 0
  const last = open === "last" || open === "both" ? 1 : 0
  const closed = counts.length - first - last
  const digits = digitsOf([from, width])
  const edgeAt = (k: number) => from + k * width
  const said = (k: number) => shown(edgeAt(k), digits, "")
  const bins: readonly Bin[] = [
    ...(first === 1 ? [{ name: `under ${said(0)}`, low: null, high: edgeAt(0) }] : []),
    ...Array.from({ length: closed }, (_, k) => ({
      name: `${said(k)}–${said(k + 1)}`,
      low: edgeAt(k),
      high: edgeAt(k + 1),
    })),
    ...(last === 1 ? [{ name: `${said(closed)}+`, low: edgeAt(closed), high: null }] : []),
  ].map((bin, i) => ({ ...bin, count: counts[i]! }))
  const step = counts.length <= rules.everyEdge ? 1 : counts.length <= rules.everySecondEdge ? 2 : rules.fifth
  const opensAbove = (k: number) => k === closed && last === 1
  const named = (k: number) =>
    opensAbove(k) || (k === 0 && first === 1) || (k % step === 0 && !(last === 1 && closed - k < step))
  const edges: readonly Edge[] = [
    ...(first === 1 ? [{ text: `under ${said(0)}`, at: 0 }] : []),
    ...Array.from({ length: closed + 1 }, (_, k) => k).flatMap((k) =>
      named(k) ? [{ text: opensAbove(k) ? `${said(k)}+` : said(k), at: k + first - (opensAbove(k) ? 0 : half) }] : [],
    ),
  ]
  const edgeOf = (value: number) => {
    const k = (value - from) / width
    return Math.abs(k - Math.round(k)) < rules.near && Math.round(k) >= 0 && Math.round(k) <= closed
  }
  return { bins, edges, edgeOf, listed: Array.from({ length: closed + 1 }, (_, k) => said(k)) }
}

function lit(focus: Focus, edgeOf: (value: number) => boolean, listed: readonly string[]) {
  if (focus.length === 1)
    throw new BlockPropertyError("focus", `histogram: focus must be [] or a [from, to] pair; ${focusMeaning}`)
  const off = focus.find((value) => value !== null && !edgeOf(value))
  if (off !== undefined && off !== null)
    throw new BlockPropertyError(
      "focus",
      `histogram: focus ${String(off)} is not a bin edge; give two of ${listed.join(", ")} or null for an open end, or [] for no focus`,
    )
  const [from = null, to = null] = focus
  if (from !== null && to !== null && from >= to)
    throw new BlockPropertyError(
      "focus",
      `histogram: focus runs from ${String(from)} to ${String(to)}; give the lower edge first`,
    )
  const inside = ({ low, high }: Bin) =>
    (from === null || (low !== null && low >= from - rules.near)) &&
    (to === null || (high !== null && high <= to + rules.near))
  return (bin: Bin) => (focus.length === 0 ? "plain" : inside(bin) ? "lit" : "faded")
}

function plotOf(bins: readonly Bin[], edges: readonly Edge[], light: (bin: Bin) => string, suffix: string, kit: Kit) {
  const digits = digitsOf(bins.map(({ count }) => count))
  const most = Math.max(0, ...bins.map(({ count }) => count))
  const columns: readonly Child[] = bins.flatMap((bin, i) => {
    const look = light(bin)
    return [
      ...(bin.count === 0
        ? []
        : [
            kit.part(
              "bar",
              {
                name: `Column: ${bin.name}`,
                emphasis: look === "faded" ? "muted" : "default",
                orientation: "vertical",
              },
              { plot: { x: i, y: [0, bin.count] } },
            ),
          ]),
      kit.part(
        "value-label",
        {
          name: `Value: ${bin.name}`,
          text: shown(bin.count, digits, suffix),
          emphasis: look === "lit" ? "emphasised" : "default",
          side: "above",
        },
        { plot: { x: i, y: bin.count } },
      ),
    ]
  })
  return plotFrame(
    "Plot",
    {
      sizing: { w: "fill", h: "fill" },
      x: { kind: "band", count: bins.length, share: "{chart.binShare}" },
      y: { kind: "linear", min: 0, max: most > 0 ? most : 1 },
    },
    [
      ...columns,
      kit.part("value-axis", {
        side: "bottom",
        at: 0,
        ticks: edges.map(({ text, at }) => ({ text, at, name: `Edge: ${text}`, key: text })),
        mark: "long",
        spacing: "close",
        emphasis: "muted",
        baseline: "default",
        baselineName: "Zero line",
        baselineAlign: "below",
      }),
    ],
  ) satisfies LayoutFrame
}

export const histogram = defineBlock({
  name: "histogram",
  evidence: ["A distribution, crossed categories or cohort retention"],
  purpose: "Show how values are spread across equal ranges.",
  guidance:
    "Give the first bin edge, one bin width and a count per bin: every bin is the same width. Re-cut unequal ranges to one width, or show named classes with the bar block. Close a long thin tail into one open last bin (open: last), or the values below a floor into an open first bin. Name the measure and its unit once in measure, and set focus to the bins the title is about. Use five to thirty bins.",
  layout: "plot",
  minimum: { w: "{sizing.histogram.minimum.w}", h: "{sizing.histogram.minimum.h}" },
  props: {
    title: text("Most claims are paid within eight weeks, but one in seven takes over twelve", titleMeaning),
    subtitle: text("Share of home insurance claims paid in FY26, %", subtitleMeaning),
    from: number(0, "a number, the lower edge of the first closed bin"),
    width: number(2, "a number above zero, the width of every bin", (value) => value > 0),
    counts: list(
      number(0, "a count of zero or more", (value) => value >= 0),
      [9, 24, 21, 14, 10, 8, 6, 4, 4],
      rules.listed,
      `a list of up to ${String(rules.listed)} counts of zero or more, one per bin from the lowest, open bins included, ${String(rules.fewest)} to ${String(rules.most)} reading best`,
    ),
    open: choice(opens, "last"),
    focus: list(reference(null), [12, null], 2, focusMeaning),
    measure: text(
      "Weeks from first notice to payment",
      "text naming the measure the bins cut and its unit, printed once under the bin edges",
    ),
    suffix: text("%", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, from, width, counts, open, focus, measure, suffix }, kit) => {
    const least = open === "both" ? 2 : 1
    if (counts.length < least)
      throw new BlockPropertyError(
        "counts",
        `histogram: you gave ${String(counts.length)} counts, and open ${JSON.stringify(open)} needs at least ${String(least)}. Give one count per bin, open bins included.`,
      )
    if (counts.length < rules.fewest)
      advise(
        "counts",
        "block-count",
        `${String(counts.length)} ${counts.length === 1 ? "bin is" : "bins are"} fewer than the ${String(rules.fewest)} a distribution needs to show its shape. Cut narrower bins, or compare the classes with the bar block.`,
      )
    if (counts.length > rules.most)
      advise(
        "counts",
        "block-count",
        `${String(counts.length)} bins are more than the ${String(rules.most)} a histogram reads well with. Cut wider bins.`,
      )
    const { bins, edges, edgeOf, listed } = binsOf(from, width, counts, open)
    const light = lit(focus, edgeOf, listed)
    return chartFrame(
      "Histogram",
      "{layout.region.body.w}",
      { title, subtitle, source },
      columnFrame("Chart", { sizing: { w: "fill", h: "fill" }, gap: "{gap.related}", align: "top-center" }, [
        plotOf(bins, edges, light, suffix, kit),
        ...(measure === ""
          ? []
          : [
              kit.part("label", {
                name: "Measure",
                text: measure,
                emphasis: "muted",
                size: "caption",
                align: "center",
              }),
            ]),
      ]),
      kit,
    )
  },
  advice: "Cut fewer, wider bins.",
})
