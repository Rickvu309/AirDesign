import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Ticks } from "../nice-ticks.js"
import type { Kit } from "../parts/define-part.js"
import { axisTicks, chartFrame, type ExhibitText } from "./chart.js"

const none = { t: 0, r: 0, b: 0, l: 0 } as const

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
  return {
    type: "frame",
    name: "Plot",
    props: {
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "plot",
        x: { kind: "linear", min: xs.low, max: xs.high },
        y: { kind: "linear", min: ys.low, max: ys.high },
        padding: none,
      },
    },
    children,
  }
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
    {
      type: "frame",
      name: "Chart",
      props: {
        sizing: { w: "fill", h: "fill" },
        layout: { mode: "column", gap: withSource ? "{space.075}" : "{gap.related}", padding: none, align: "top-left" },
      },
      children: [
        extras.key === undefined
          ? kit.part("label", { name: "Up title", text: axes.up, emphasis: "muted", size: "caption" })
          : {
              type: "frame",
              name: "Up title row",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "row", gap: "{gap.group}", padding: none, align: "top-left" },
              },
              children: [
                kit.part("label", {
                  name: "Up title",
                  text: axes.up,
                  emphasis: "muted",
                  size: "caption",
                  fit: "hug",
                }),
                extras.key,
              ],
            },
        plot,
        {
          type: "frame",
          name: "Across title row",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap: 0, padding: none, align: "top-right" },
          },
          children: [
            kit.part("label", {
              name: "Across title",
              text: axes.across,
              emphasis: "muted",
              size: "caption",
              align: "right",
            }),
          ],
        },
      ],
    },
    kit,
    extras.note,
  )
  return withSource
    ? {
        ...frame,
        props: { ...frame.props, layout: { mode: "column", gap: "{space.100}", padding: none, align: "top-left" } },
      }
    : frame
}
