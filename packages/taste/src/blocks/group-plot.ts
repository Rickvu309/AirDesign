import { BlockPropertyError, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { niceTicks, type Ticks } from "../nice-ticks.js"
import type { Kit } from "../parts/define-part.js"
import { axisTicks, chartFrame, type ExhibitText } from "./chart.js"

const half = 1 / 2
const rules = counts({ labelledTicks: 4 })

type Group = { readonly name: string; readonly key: string; readonly sampleSize?: string }

export function groupTicks(values: readonly number[]): Ticks {
  if (values.some((value) => Math.abs(value) >= fixedFacts.chartAxisLimit))
    throw new BlockPropertyError("groups", "Use a larger reporting unit so the values fit on the common axis.")
  return niceTicks(values, false)
}

function labelledTicks(ticks: Ticks): Ticks {
  const last = ticks.at.length - 1
  if (ticks.at.length <= rules.labelledTicks) return ticks
  const labels = new Set([0, Math.floor(last * half), last])
  return {
    ...ticks,
    at: ticks.at.filter((_, at) => labels.has(at)),
    printed: ticks.printed.filter((_, at) => labels.has(at)),
  }
}

export function groupPlot(
  {
    groups,
    ticks,
    share,
    size,
    marks,
  }: {
    readonly groups: readonly Group[]
    readonly ticks: Ticks
    readonly share: number | `{${string}}`
    readonly size: "caption" | "minor"
    readonly marks: readonly Child[]
  },
  kit: Kit,
): LayoutFrame {
  return {
    type: "frame",
    name: "Plot",
    props: {
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "plot",
        x: { kind: "band", count: groups.length, share },
        y: { kind: "linear", min: ticks.low, max: ticks.high },
        padding: { t: 0, r: "{space.400}", b: 0, l: 0 },
      },
    },
    children: [
      kit.part("value-axis", { ticks: axisTicks(labelledTicks(ticks)), emphasis: "muted" }),
      kit.part("value-axis", {
        ticks: ticks.at.slice(1).map((at) => ({ at, text: null, gridlineName: `Gridline: ${String(at)}` })),
        gridlines: "all",
      }),
      kit.part("value-axis", {
        side: "bottom",
        ticks: [],
        baseline: "default",
        baselineAt: ticks.low,
        baselineName: "Baseline",
      }),
      ...marks,
      ...groups.map(({ name, key, sampleSize }, at): LayoutFrame => ({
        type: "frame",
        name: `Group label: ${key}`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "column",
            gap: 0,
            padding: { t: "{space.250}", r: 0, b: 0, l: 0 },
            align: "top-center",
          },
          plot: { x: [at - half, at + half], y: ticks.low, align: "top-center" },
        },
        children: [
          kit.part("label", {
            name: `Name: ${key}`,
            text: sampleSize === undefined ? name : `${name}\n${sampleSize}`,
            size,
            align: "center",
            ...(sampleSize === undefined ? { lines: 2 } : {}),
          }),
        ],
      })),
    ],
  }
}

export function groupChart(name: string, exhibit: ExhibitText, plot: LayoutFrame, note: string, kit: Kit): LayoutFrame {
  const frame = chartFrame(name, "{layout.region.body.w}", exhibit, plot, kit, note)
  return {
    ...frame,
    props: {
      ...frame.props,
      layout: { mode: "column", gap: "{gap.related}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
  }
}
