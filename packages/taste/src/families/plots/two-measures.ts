import { fixedFacts } from "../../fixed-facts.js"
import { type Child, type LayoutFrame, columnFrame, noPadding, plotFrame, rowFrame } from "../../block-tree.js"
import type { Ticks } from "../../nice-ticks.js"
import type { Kit } from "../../parts/define-part.js"
import { axisTicks, chartFrame, type ExhibitText } from "../charts/chart.js"
export type Placed = { readonly name: string; readonly x: number; readonly y: number; readonly key: string }

export function quieterSide(
  item: Placed,
  all: readonly Placed[],
  xs: Ticks,
  ys: Ticks,
  near: number,
): "left" | "right" {
  const span = { x: xs.high - xs.low, y: ys.high - ys.low }
  const around = all
    .filter((other) => other !== item)
    .map((other) => ({ dx: (other.x - item.x) / span.x, dy: (other.y - item.y) / span.y }))
    .filter(({ dx, dy }) => Math.hypot(dx, dy) < near)
  const crowd = { right: around.filter(({ dx }) => dx >= 0).length, left: around.filter(({ dx }) => dx < 0).length }
  const preferred = item.x <= xs.low + span.x * fixedFacts.half ? "right" : "left"
  const other = preferred === "right" ? "left" : "right"
  return crowd[preferred] > crowd[other] ? other : preferred
}

export function measuresPlot(xs: Ticks, ys: Ticks, marks: () => readonly Child[], kit: Kit): LayoutFrame {
  return measurePlot(xs, ys, [
    kit.part("value-axis", { ticks: axisTicks(ys), emphasis: "muted" }),
    kit.part("value-axis", {
      side: "bottom",
      at: ys.low,
      ticks: axisTicks(xs).map((tick, i) => ({ ...tick, name: `Across tick ${String(i + 1)}` })),
      emphasis: "muted",
      baseline: "default",
      baselineName: "Zero across",
    }),
    kit.part("value-axis", { side: "left", at: xs.low, ticks: [], baseline: "default", baselineName: "Zero up" }),
    ...marks(),
  ])
}

export function measurePlot(xs: Ticks, ys: Ticks, children: readonly Child[]): LayoutFrame {
  return plotFrame(
    "Plot",
    {
      sizing: { w: "fill", h: "fill" },
      x: { kind: "linear", min: xs.low, max: xs.high },
      y: { kind: "linear", min: ys.low, max: ys.high },
    },
    children,
  )
}

export function measuresChart(
  name: string,
  width: `{${string}}`,
  exhibit: ExhibitText,
  axes: { readonly across: string; readonly up: string },
  plot: LayoutFrame,
  kit: Kit,
  extras: { readonly key?: Child; readonly note: string },
): LayoutFrame {
  const withSource = (exhibit.source ?? "").trim() !== ""
  const frame = chartFrame(
    name,
    width,
    exhibit,
    columnFrame("Chart", { sizing: { w: "fill", h: "fill" }, gap: withSource ? "{space.075}" : "{gap.related}" }, [
      extras.key === undefined
        ? kit.part("label", { name: "Up title", text: axes.up, emphasis: "muted", size: "caption" })
        : rowFrame("Up title row", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, [
            kit.part("label", {
              name: "Up title",
              text: axes.up,
              emphasis: "muted",
              size: "caption",
              fit: "hug",
            }),
            extras.key,
          ]),
      plot,
      rowFrame("Across title row", { sizing: { w: "fill", h: "hug" }, align: "top-right" }, [
        kit.part("label", {
          name: "Across title",
          text: axes.across,
          emphasis: "muted",
          size: "caption",
          align: "right",
        }),
      ]),
    ]),
    kit,
    extras.note,
  )
  return withSource
    ? {
        ...frame,
        props: {
          ...frame.props,
          layout: { mode: "column", gap: "{space.100}", padding: noPadding, align: "top-left" },
        },
      }
    : frame
}
