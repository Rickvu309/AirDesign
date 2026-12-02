import {
  BlockPropertyError,
  blockRules,
  filled,
  keysOf,
  reference,
  rows,
  text,
  type Row,
  counts,
} from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { scaleColumn, scaleTrack, trackCentre } from "./scale-track.js"

const rules = blockRules({ ...counts({ least: 2, most: 8 }), w: 920, h: 310 })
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

type Annotation = {
  readonly key: string
  readonly value: number
  readonly text: string
  readonly emphasis: "default" | "emphasised" | "muted"
  readonly mark: string
}

export const peerStrip = defineBlock({
  name: "peer-strip",
  need: "compare",
  purpose: "Show one named peer’s standing on one quantitative measure.",
  guidance:
    "Give each peer as [name, value] on the same metric, unit and period. Use null for an unmeasured peer. Name the focal peer in focus. A benchmark is optional and has its own label.",
  layout: "sequence",
  minimum: { w: rules.w, h: rules.h },
  props: {
    title: filled("North hub leads in on-time dispatch"),
    metric: filled("On-time dispatch (%) · Q3 2026"),
    peers: { ...peerRows, type: `${peerRows.type}. Give 2 to 8 peers. ${advice}` },
    focus: filled("North hub"),
    benchmark: reference(92),
    benchmarkName: filled("Service target"),
    note: text(""),
  },
  variants: [],
  forms: ["direct", "spread"],
  build: ({ title, metric, peers, focus, benchmark, benchmarkName, note }, kit, form) => {
    if (peers.length < rules.least || peers.length > rules.most)
      throw new BlockPropertyError("peers", `peer-strip: give 2 to 8 peers. ${advice}`)
    const known = peers.filter(measured)
    if (!known.some(([name]) => name === focus))
      throw new BlockPropertyError("focus", "peer-strip: name a focal peer with a measured value")
    const ordered = known.toSorted((a, b) => a[1] - b[1])
    const keys = keysOf(ordered.map(([name]) => name))
    const values = [...new Set(ordered.map(([, value]) => value))]
    const extent = benchmark === null ? values : [...values, benchmark]
    const low = Math.min(...extent)
    const high = Math.max(...extent)
    const min = low === high ? low - 1 : low
    const max = low === high ? high + 1 : high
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
              text: `${benchmarkName} · ${String(benchmark)}`,
              emphasis: "default",
              mark: "Benchmark rule",
            },
          ]
    const peerLabels: Annotation[] = ordered.map(([name, value], index) => ({
      key: `Peer: ${keys[index]!}`,
      value,
      text: `${name} · ${String(value)}`,
      emphasis: name === focus ? "emphasised" : "muted",
      mark: markName(value),
    }))
    const annotations = [...benchmarkLabel, ...peerLabels].toSorted((a, b) => a.value - b.value)
    const rails = [annotations.filter((_, index) => index % 2 === 0), annotations.filter((_, index) => index % 2 !== 0)]
    const spread = form === "spread"
    const labels = rails.flatMap((rail, side): readonly Child[] => {
      const above = side === 0
      const width = spread ? spreadWidths[rail.length - 1]! : "{layout.region.peerLabel.w}"
      return rail.flatMap(({ key, value, text, emphasis, mark }, index) => [
        kit.part(
          "label",
          { name: key, text, emphasis, fit: "hug", size: "caption", align: "center" },
          {
            sizing: { w: "hug", h: "hug", maxW: width },
            plot: {
              x: spread ? min + ((index + trackCentre) / rail.length) * (max - min) : value,
              y: above ? 1 : 0,
              align: above ? "bottom-center" : "top-center",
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
              { name: "Benchmark rule", orientation: "vertical" },
              {
                box: {
                  x: 0,
                  y: 0,
                  w: "{part.reference-line.weight}",
                  h: "{sizing.peerBenchmark}",
                  rotation: 0,
                  flipH: false,
                  flipV: false,
                },
                sizing: { w: "fixed", h: "fixed" },
                plot: { x: benchmark, y: trackCentre },
              },
            ),
          ]
    return scaleColumn("Peer strip", "{layout.region.peerStrip.w}", "{layout.region.peerStrip.h}", [
      kit.part("label", { name: "Finding", text: title, emphasis: "emphasised" }),
      kit.part("label", { name: "Metric", text: metric, size: "small" }),
      scaleTrack(kit, { min, max }, spread ? "{layout.region.peerTrack.spread.h}" : "{layout.region.peerTrack.h}", [
        ...values.map((value) =>
          kit.part(
            "point",
            {
              name: markName(value),
              emphasis: value === focalValue ? "emphasised" : "muted",
            },
            {
              ...(value === focalValue
                ? {
                    box: {
                      x: 0,
                      y: 0,
                      w: "{sizing.peerFocus}",
                      h: "{sizing.peerFocus}",
                      rotation: 0,
                      flipH: false,
                      flipV: false,
                    },
                  }
                : {}),
              plot: { x: value, y: trackCentre },
            },
          ),
        ),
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
