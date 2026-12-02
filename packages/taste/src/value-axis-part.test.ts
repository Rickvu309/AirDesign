import { propOf } from "@airdesign/doom"
import { expect, it } from "vitest"

import { valueTicks } from "./blocks/chart.js"
import type { Child, LayoutFrame } from "./block-tree.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import type { Kit } from "./parts/define-part.js"

const ticks = { low: -10, high: 20, at: [-10, 0, 10, 20], printed: ["−10", "0", "10", "20"] }

const plot =
  (children: (kit: Kit) => readonly Child[]) =>
  (kit: Kit): LayoutFrame => ({
    type: "frame",
    name: "Plot",
    props: {
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "plot",
        x: { kind: "band", count: 2, share: 1 },
        y: { kind: "linear", min: ticks.low, max: ticks.high },
        padding: { t: 12, r: 28, b: 32, l: 8 },
      },
    },
    children: [
      ...children(kit),
      kit.part("bar", { name: "Data", orientation: "vertical" }, { plot: { x: 0, y: [0, 10] } }),
    ],
  })

it.each(looks)("fits the same ticks, gridlines and data mark as valueTicks in $label", (look) => {
  const old = drawnPart(
    plot((kit) => valueTicks(ticks, kit)),
    look,
  )
  const axis = drawnPart(
    plot((kit) => [
      kit.part("value-axis", {
        ticks: ticks.at.map((at, i) => ({ at, text: ticks.printed[i] })),
        side: "left",
        emphasis: "muted",
        gridlines: "nonzero",
      }),
    ]),
    look,
  )
  expect(axis.layers.map(({ box, stored }) => ({ box, text: propOf(stored, "text")?.chars }))).toEqual(
    old.layers.map(({ box, stored }) => ({ box, text: propOf(stored, "text")?.chars })),
  )
})

it("keeps thinned labels and a second scale aligned to the shared grid", () => {
  const drawn = drawnPart(
    plot((kit) => [
      kit.part("value-axis", {
        side: "left",
        gridlines: "all",
        ticks: [
          { at: 0, text: null },
          { at: 10, text: "10" },
          { at: 20, text: "20", gridline: false },
        ],
      }),
      kit.part("value-axis", { side: "right", ticks: [{ at: 10, text: "50%" }] }),
    ]),
    looks[0]!,
  )
  expect(drawn.layers.filter(({ name }) => name.includes("gridline")).map(({ name }) => name)).toEqual([
    "left axis gridline 1",
    "left axis gridline 2",
  ])
  expect(drawn.layers.some(({ name }) => name === "left axis tick 1")).toBe(false)
  const centerY = (name: string) => {
    const { y, h } = drawn.layer(name).box
    return y + h / 2
  }
  expect(centerY("left axis tick 2")).toBeCloseTo(centerY("left axis gridline 2"))
  expect(centerY("right axis tick 1")).toBeCloseTo(centerY("left axis gridline 2"))
  const grid = drawn.layer("left axis gridline 2").box
  expect(drawn.layer("left axis tick 2").box.x).toBeLessThan(grid.x)
  expect(drawn.layer("right axis tick 1").box.x).toBeCloseTo(grid.x + grid.w)
})

it("positions the printed ratios, optional marks and a shortened baseline in the parent plot", () => {
  const drawn = drawnPart(
    (kit) => ({
      type: "frame",
      name: "Ratio plot",
      props: {
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "plot",
          x: { kind: "linear", min: -2, max: 2 },
          y: { kind: "linear", min: 0, max: 2 },
          padding: { t: 0, r: 0, b: 0, l: 0 },
        },
      },
      children: [
        kit.part("value-axis", {
          side: "bottom",
          at: 0,
          baseline: "default",
          baselineSpan: [-1, 1],
          mark: "short",
          ticks: [
            { at: Math.log2(0.5), text: "0.5" },
            { at: Math.log2(2), text: "2" },
          ],
        }),
        kit.part("value-axis", { side: "top", ticks: [{ at: -1, text: "Lower" }] }),
      ],
    }),
    looks[0]!,
  )
  const baseline = drawn.layer("bottom axis baseline").box
  const first = drawn.layer("bottom axis tick 1").box
  const second = drawn.layer("bottom axis tick 2").box
  const top = drawn.layer("top axis tick 1").box
  expect(first.x + first.w / 2).toBeCloseTo(baseline.x)
  expect(second.x + second.w / 2).toBeCloseTo(baseline.x + baseline.w)
  expect(top.x + top.w / 2).toBeCloseTo(baseline.x)
  expect(top.y).toBeLessThan(first.y)
  expect(drawn.layers.filter(({ name }) => name === "Mark")).toHaveLength(2)
  expect(
    drawn.layers.filter(({ name }) => name === "Number").map(({ stored }) => propOf(stored, "text")?.chars),
  ).toEqual(["0.5", "2"])
  expect(drawn.layers.some(({ name }) => name.includes("gridline"))).toBe(false)
})
