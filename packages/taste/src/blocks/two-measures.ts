import { blockRules } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Ticks } from "../nice-ticks.js"
import type { Kit } from "../parts/define-part.js"
import { acrossLabels, chartHeader, valueLabels } from "./chart.js"

const rules = blockRules({ near: 0.2, half: fixedFacts.half })
const none = { t: 0, r: 0, b: 0, l: 0 } as const

export type Placed = { readonly name: string; readonly x: number; readonly y: number; readonly key: string }

export function quieterSide(item: Placed, all: readonly Placed[], xs: Ticks, ys: Ticks): "left" | "right" {
  const span = { x: xs.high - xs.low, y: ys.high - ys.low }
  const around = all
    .filter((other) => other !== item)
    .map((other) => ({ dx: (other.x - item.x) / span.x, dy: (other.y - item.y) / span.y }))
    .filter(({ dx, dy }) => Math.hypot(dx, dy) < rules.near)
  const crowd = { right: around.filter(({ dx }) => dx >= 0).length, left: around.filter(({ dx }) => dx < 0).length }
  const preferred = item.x <= xs.low + span.x * rules.half ? "right" : "left"
  const other = preferred === "right" ? "left" : "right"
  return crowd[preferred] > crowd[other] ? other : preferred
}

export function measuresPlot(xs: Ticks, ys: Ticks, marks: () => readonly Child[], kit: Kit): LayoutFrame {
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
    children: [
      ...valueLabels(ys, kit),
      ...acrossLabels(xs, ys.low, kit),
      kit.part("reference-line", { name: "Zero across", orientation: "horizontal" }, { plot: { y: ys.low } }),
      kit.part("reference-line", { name: "Zero up", orientation: "vertical" }, { plot: { x: xs.low } }),
      ...marks(),
    ],
  }
}

export function measuresChart(
  name: string,
  width: `{${string}}`,
  header: { readonly title: string; readonly subtitle: string },
  axes: { readonly across: string; readonly up: string },
  plot: LayoutFrame,
  kit: Kit,
  extras: { readonly key?: Child; readonly note: string },
): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      box: {
        x: "{layout.margin.side}",
        y: "{layout.region.body.y}",
        w: width,
        h: "{layout.region.body.h}",
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "column", gap: "{gap.group}", padding: none, align: "top-left" },
    },
    children: [
      chartHeader(header, kit),
      {
        type: "frame",
        name: "Chart",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: "{gap.related}", padding: none, align: "top-left" },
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
      ...(extras.note === ""
        ? []
        : [kit.part("note", { name: "Note", text: extras.note, emphasis: "muted", size: "small" })]),
    ],
  }
}
