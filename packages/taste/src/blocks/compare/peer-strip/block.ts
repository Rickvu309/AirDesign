import {
  advise,
  BlockPropertyError,
  filled,
  keysOf,
  plottable,
  reference,
  rows,
  text,
  type Row,
  counts,
} from "../../../tree/index.js"
import { type Child, originBox } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { niceTicks } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { scaleColumn, scaleTrack, trackCentre } from "../../../families/plots/index.js"

const rules = counts({ least: 2, most: 8 })
const advice = "Use a dot plot for more peers or a benchmark table for multiple metrics."
const peerRows = rows([
  ["West hub", 81],
  ["South hub", 87],
  ["East hub", 90],
  ["North hub", 96],
])

const measured = (row: Row): row is readonly [string, number] => row[1] !== null

const spreadWidths = [
  "{layout.region.peerLabel.w}",
  "{layout.region.peerLabel.w}",
  "{layout.region.peerLabel.third.w}",
  "{layout.region.peerLabel.quarter.w}",
  "{layout.region.peerLabel.fifth.w}",
] as const

const spreadWidthOf = (kit: Kit, labels: number) =>
  spreadWidths[labels - 1] ?? (kit.number(spreadWidths.at(-1)!) * spreadWidths.length) / labels

type Annotation = {
  readonly key: string
  readonly value: number
  readonly text: string
  readonly emphasis: "default" | "emphasised" | "muted"
  readonly mark: string
}

export const peerStrip = defineBlock({
  name: "peer-strip",
  evidence: ["One measure for named groups"],
  purpose: "Show one named peer’s standing on one quantitative measure.",
  guidance:
    "Give each peer as [name, value] on the same metric, unit and period. Use null for an unmeasured peer. Name the focal peer in focus. A benchmark is optional and has its own label.",
  layout: "sequence",
  minimum: { w: "{sizing.peerStrip.minimum.w}", h: "{sizing.peerStrip.minimum.h}" },
  props: {
    title: filled("North hub leads in on-time dispatch"),
    metric: filled("On-time dispatch (%), Q3 2026"),
    peers: { ...peerRows, type: `${peerRows.type}. Give 2 to 8 peers. ${advice}` },
    focus: filled("North hub"),
    benchmark: reference(92),
    benchmarkName: filled("Service target"),
    note: text(""),
  },
  variants: [],
  forms: ["direct", "spread"],
  build: ({ title, metric, peers, focus, benchmark, benchmarkName, note }, kit, form) => {
    if (peers.length < rules.least)
      advise("peers", "block-count", "1 peer has nothing to stand against. Add the peers it is compared with.")
    if (peers.length > rules.most)
      advise(
        "peers",
        "block-count",
        `${String(peers.length)} peers are more than the ${String(rules.most)} a strip labels cleanly. Keep the peers the title is about, or use a dot plot.`,
      )
    const known = peers.filter(measured)
    if (!known.some(([name]) => name === focus))
      throw new BlockPropertyError("focus", "peer-strip: name a focal peer with a measured value")
    const ordered = known.toSorted((a, b) => a[1] - b[1])
    const keys = keysOf(ordered.map(([name]) => name))
    const values = [...new Set(ordered.map(([, value]) => value))]
    const extent = benchmark === null ? values : [...values, benchmark]
    const low = Math.min(...extent)
    const high = Math.max(...extent)
    const exactMin = low === high ? Math.max(low - 1, -fixedFacts.chartAxisLimit) : low
    const exactMax = low === high ? Math.min(high + 1, fixedFacts.chartAxisLimit) : high
    const ticks =
      exactMax - exactMin >= fixedFacts.chartPrecisionFloor ? niceTicks([exactMin, exactMax], false) : undefined
    const scale = ticks !== undefined && plottable(ticks.low) && plottable(ticks.high) ? ticks : undefined
    const min = scale?.low ?? exactMin
    const max = scale?.high ?? exactMax
    const ends = [
      { value: min, label: scale?.printed[0] ?? String(min) },
      { value: max, label: scale?.printed.at(-1) ?? String(max) },
    ]
    const endGap = kit.number("{space.300}")
    const scaleEnds = ends.flatMap(({ value, label }, index) => {
      const start = index === 0
      const end = start ? "Low" : "High"
      return [
        kit.part(
          "reference-line",
          { name: `${end} tick`, orientation: "vertical" },
          {
            box: originBox("{part.reference-line.weight}", "{layout.region.peerStrip.tick.h}"),
            sizing: { w: "fixed", h: "fixed" },
            plot: { x: value, y: trackCentre },
          },
        ),
        kit.part(
          "label",
          { name: `${end} bound`, text: label, emphasis: "muted", fit: "hug", size: "caption" },
          {
            plot: {
              x: value,
              y: trackCentre,
              align: start ? "center-right" : "center-left",
              offset: { x: start ? -endGap : endGap },
            },
          },
        ),
      ]
    })
    const missing = peers.filter(([, value]) => value === null).map(([name]) => name)
    const markName = (value: number) => `Value: ${String(value)}`
    const focalValue = ordered.find(([name]) => name === focus)?.[1]
    const benchmarkLabel: Annotation[] =
      benchmark === null
        ? []
        : [
            {
              key: "Benchmark",
              value: benchmark,
              text: `${benchmarkName}: ${String(benchmark)}`,
              emphasis: "default",
              mark: "Benchmark rule",
            },
          ]
    const peerLabels: Annotation[] = ordered.map(([name, value], index) => ({
      key: `Peer: ${keys[index]!}`,
      value,
      text: `${name}: ${String(value)}`,
      emphasis: name === focus ? "emphasised" : "muted",
      mark: markName(value),
    }))
    const annotations = [...benchmarkLabel, ...peerLabels].toSorted((a, b) => a.value - b.value)
    const rails = [annotations.filter((_, index) => index % 2 === 0), annotations.filter((_, index) => index % 2 !== 0)]
    const spread = form === "spread"
    const labels = rails.flatMap((rail, side): readonly Child[] => {
      const above = side === 0
      const vertical = above ? "bottom" : "top"
      const width = spread ? spreadWidthOf(kit, rail.length) : "{layout.region.peerLabel.w}"
      return rail.flatMap(({ key, value, text, emphasis, mark }, index) => [
        kit.part(
          "label",
          { name: key, text, emphasis, fit: "hug", size: "caption", align: "center" },
          {
            sizing: { w: "hug", h: "hug", maxW: width },
            plot: {
              x: spread ? min + ((index + trackCentre) / rail.length) * (max - min) : value,
              y: above ? 1 : 0,
              align: `${vertical}-${!spread && key === "Benchmark" ? "left" : "center"}`,
            },
          },
        ),
        ...(spread
          ? [
              kit.part("leader-line", {
                name: `Leader: ${key}`,
                from: mark,
                to: key,
                fromSite: above ? "t" : "b",
                toSite: above ? "b" : "t",
                emphasis,
              }),
            ]
          : []),
      ])
    })
    const benchmarkMark =
      benchmark === null
        ? []
        : [
            kit.part(
              "reference-line",
              { name: "Benchmark rule", orientation: "vertical", treatment: "axis" },
              {
                box: originBox("{layout.region.peerStrip.benchmark.w}", "{sizing.peerBenchmark}"),
                sizing: { w: "fixed", h: "fixed" },
                plot: { x: benchmark, y: trackCentre },
              },
            ),
          ]
    return scaleColumn("Peer strip", "{layout.region.peerStrip.w}", "{layout.region.peerStrip.h}", [
      kit.part("label", { name: "Finding", text: title, size: "heading-compact" }),
      kit.part("label", { name: "Metric", text: metric, size: "small" }),
      scaleTrack(kit, { min, max }, spread ? "{layout.region.peerTrack.spread.h}" : "{layout.region.peerTrack.h}", [
        ...scaleEnds,
        ...values.map((value) => {
          const at = { plot: { x: value, y: trackCentre } }
          const name = markName(value)
          return value === focalValue
            ? kit.part("highlight", { name, treatment: "point" }, at)
            : kit.part("point", { name, emphasis: "muted" }, at)
        }),
        ...benchmarkMark,
        ...labels,
      ]),
      ...(missing.length === 0
        ? []
        : [kit.part("note", { name: "Missing peers", text: `No data: ${missing.join(", ")}` })]),
      ...(note === "" ? [] : [kit.part("note", { name: "Note", text: note })]),
    ])
  },
  advice,
})
