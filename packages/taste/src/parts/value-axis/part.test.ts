import { propOf } from "@airdesign/doom"
import { expect, it } from "vitest"

import type { Child, LayoutFrame } from "../../block-tree.js"
import { drawnPart, looks } from "../../testing/drawn-part.js"
import type { Kit } from "../define-part.js"

const ticks = [
  { at: -10, text: "−10" },
  { at: 0, text: "0" },
  { at: 10, text: "10" },
  { at: 20, text: "20" },
]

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
        y: { kind: "linear", min: -10, max: 20 },
        padding: { t: 12, r: 28, b: 32, l: 8 },
      },
    },
    children: [
      ...children(kit),
      kit.part("bar", { name: "Data", orientation: "vertical" }, { plot: { x: 0, y: [0, 10] } }),
    ],
  })

it.each(looks)("aligns numeric ticks, nonzero gridlines and the data mark in $label", (look) => {
  const axis = drawnPart(
    plot((kit) => [
      kit.part("value-axis", {
        ticks,
        side: "left",
        emphasis: "muted",
        gridlines: "nonzero",
      }),
    ]),
    look,
  )
  const labels = axis.layers.flatMap(({ stored }) => propOf(stored, "text")?.chars ?? [])
  expect(labels).toEqual(ticks.map(({ text }) => text))
  expect(axis.layers.filter(({ name }) => name.includes("gridline")).map(({ name }) => name)).toEqual([
    "left axis gridline 1",
    "left axis gridline 3",
    "left axis gridline 4",
  ])
  const centerY = (name: string) => {
    const { y, h } = axis.layer(name).box
    return y + h / 2
  }
  for (const index of [1, 3, 4])
    expect(centerY(`left axis tick ${index}`)).toBeCloseTo(centerY(`left axis gridline ${index}`))
  const bar = axis.layer("Data").box
  expect(bar.y).toBeCloseTo(centerY("left axis tick 3"))
  expect(bar.y + bar.h).toBeCloseTo(centerY("left axis tick 2"))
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
