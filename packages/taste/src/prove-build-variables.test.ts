import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { block, formats, newDeckTheme, startRules, style, variablesOf } from "./index.js"
import { switchStyle } from "./testing/switch-style.js"

vi.mock("../files/procedures/choose-style/styles/technical.json", async (original) => {
  const { default: technical } = await original<{
    default: typeof import("../files/procedures/choose-style/styles/technical.json")
  }>()
  return {
    default: {
      ...technical,
      variables: {
        ...technical.variables,
        "layout.region.boxPlot.outlierReach": 0.25,
        "layout.region.bubble.largestShare": 0.25,
        "layout.region.bubbleMap.largestShare": 0.115,
        "layout.region.butterfly.valueRoom": 0.22,
        "layout.region.candlestick.bodyShare": 0.7,
        "layout.region.columnWithLine.columnShare": 0.5,
        "layout.region.compositionBar.insideShare": 0.2,
        "layout.region.controlChart.limitMargin": 0.65,
        "layout.region.divergingBar.regular.labelRoomShare": 0.05,
        "layout.region.dotPlot.joinFromShare": 0.25,
        "layout.region.errorBarChart.pairShift": 0.28,
        "layout.region.financialTable.labelShare": 0.45,
        "layout.region.forestPlot.directionInset": 0.05,
        "layout.region.gauge.holeShare": 0.68,
        "layout.region.kpiWithTrend.headroomShare": 0.22,
        "layout.region.intervalPlot.axisRoom": 0.4,
        "layout.region.measureHistory.headroomShare": 0.3,
        "layout.region.mekko.labelHeightShare": 0.4,
        "layout.region.optionsTable.criteriaShare": 0.31,
        "layout.region.pie.holeShare": 0.55,
        "layout.region.pie.labelSpacingShare": 0.43,
        "layout.region.rankedList.valueRoom": 0.2,
        "layout.region.sankey.marginShare": 0.11,
        "layout.region.sensitivityTable.stubShare": 0.24,
        "layout.region.slope.regular.labelRoomShare": 0.11,
        "layout.region.slope.spread.labelRoomShare": 0.19,
        "layout.region.smallMultiples.axisRoom": 0.25,
        "layout.region.stackedColumn.labelledShare": 0.23,
        "layout.region.survivalCurve.riskPitch": 14,
        "layout.region.targetAgainstActual.markReach": 0.32,
        "layout.region.timeRooms.leastColumnShare": 9,
        "layout.region.treemap.gapShare": 0.009,
        "layout.region.twoMeasures.nearShare": 0.01,
        "layout.region.waterfall.roomBelowZero": 0.22,
        "sizing.radar.dialDiameter": 320,
        "sizing.valueMap.map.w": 630,
        "sizing.valueMap.map.regular.h": 420,
      },
    },
  }
})

const size = formats[0]!.size
const theme = style("technical")!.theme
const measure = doom.measureWith({})
const by: doom.LandBy = {
  author: { kind: "person", id: "test" },
  once: "style",
  measure,
  starts: startRules,
  variables: variablesOf,
}

const place = (name: string, props: unknown, theme: doom.Theme) =>
  doom.doomFromTree({ theme, size, slides: [{ children: [block(name, props, { theme, size })] }] })

function geometryOf(fold: doom.Doom) {
  const visit = (node: doom.Node): unknown => {
    const name = doom.propOf(node, "name")
    const geometry = doom.propOf(node, "geometry")
    const box = name?.startsWith("Bubble:") || name === "Map" ? doom.propOf(node, "box") : undefined
    return {
      name,
      layout: doom.propOf(node, "layout"),
      plot: doom.propOf(node, "plot"),
      path: geometry?.kind === "path" ? geometry.d : undefined,
      size: box === undefined ? undefined : [box.w, box.h],
      children: doom.childrenOf(fold, node.id).map(visit),
    }
  }
  return doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id).map(visit)
}

const cases = [
  {
    name: "box-plot",
    props: {
      groups: [
        ["Laser", [13, 15, 16, 17, 19], [23, 25]],
        ["Ultrasonic", [8, 12, 17, 20, 29], [35]],
      ],
    },
  },
  { name: "bubble", props: {} },
  { name: "bubble-map", props: {} },
  { name: "butterfly", props: {} },
  { name: "candlestick", props: {} },
  { name: "column-with-line", props: {} },
  { name: "composition-bar", props: {} },
  { name: "control-chart", props: {} },
  { name: "diverging-bar", props: {} },
  { name: "dot-plot", props: {} },
  {
    name: "error-bar-chart",
    props: {
      seriesNames: ["Baseline", "Pilot"],
      groups: [
        [
          "Lima",
          [
            [34, 80, [28, 40]],
            [48, 80, [42, 54]],
          ],
        ],
        [
          "Dayton",
          [
            [52, 80, [47, 57]],
            [60, 80, [54, 66]],
          ],
        ],
      ],
    },
  },
  { name: "financial-table", props: {} },
  { name: "forest-plot", props: {} },
  { name: "gauge", props: {} },
  { name: "kpi-with-trend", props: {} },
  { name: "history-timeline", props: {} },
  { name: "kpi-dashboard", props: {} },
  { name: "mekko", props: {} },
  { name: "milestones", props: {} },
  { name: "options-table", props: {} },
  { name: "pie", props: {} },
  { name: "radar", props: {} },
  { name: "range-chart", props: {} },
  { name: "ranked-list", props: {} },
  { name: "sankey", props: {} },
  {
    name: "scatter",
    props: {
      named: ["A"],
      averages: "none",
      items: [
        ["A", 3, 3],
        ["B", 4.4, 3],
        ["C", 4.5, 3.3],
        ["D", 0, 0],
        ["E", 10, 10],
        ["F", 6, 7],
        ["G", 7, 8],
        ["H", 8, 5],
      ],
    },
  },
  { name: "sensitivity-table", props: {} },
  { name: "slope", props: {} },
  { name: "small-multiples", props: {} },
  { name: "sparkline-table", props: {} },
  { name: "stacked-column", props: {} },
  { name: "survival-curve", props: {} },
  { name: "target-against-actual", props: {} },
  { name: "tornado", props: {} },
  { name: "treemap", props: {} },
  { name: "value-map", props: {} },
  {
    name: "waterfall",
    props: {
      start: ["Opening", 10],
      steps: [
        ["Outflow", -24],
        ["Inflow", 7],
      ],
      end: "Closing",
    },
  },
]

it.each(cases)("$name matches fresh geometry immediately after a style switch", ({ name, props }) => {
  const before = place(name, props, newDeckTheme)
  const fresh = geometryOf(place(name, props, theme).doom)
  expect(geometryOf(before.doom)).not.toEqual(fresh)
  const { after } = switchStyle(before.doom, theme)
  expect(geometryOf(after)).toEqual(fresh)
  expect(doom.propOf(doom.childrenOf(after, before.slides[0]!)[0], "origin")).toBeDefined()
})

it("undoes the geometry of a style switch and keeps hand-edited text and visibility", () => {
  const before = place("bubble", {}, newDeckTheme)
  const label = [...before.doom.nodes.values()].find((node) => doom.propOf(node, "text") !== undefined)!
  const text = { ...doom.propOf(label, "text")!, chars: "Changed label", spans: [] }
  const edited = doom.land(
    before.doom,
    [
      { node: label.id, prop: "text", value: text },
      { node: label.id, prop: "hidden", value: true },
    ],
    { ...by, once: "hand" },
  )
  if (doom.isRefusal(edited)) throw new Error(JSON.stringify(edited))

  const { after, edit } = switchStyle(edited.after, theme)
  expect(geometryOf(after)).toEqual(geometryOf(place("bubble", {}, theme).doom))
  expect(doom.propOf(after.nodes.get(label.id), "text")?.chars).toBe(text.chars)
  expect(doom.propOf(after.nodes.get(label.id), "hidden")).toBe(true)
  const rev = after.rev
  const undone = doom.undo(
    after,
    { before: edited.after, step: { ...edit, rev } },
    {
      ...by,
      once: "undo",
      owned: new Set([rev]),
    },
  )
  if (doom.isRefusal(undone)) throw new Error(JSON.stringify(undone))
  expect(geometryOf(undone.after)).toEqual(geometryOf(edited.after))
  expect(doom.propOf(undone.after.nodes.get(label.id), "text")?.chars).toBe(text.chars)
  expect(doom.propOf(undone.after.nodes.get(label.id), "hidden")).toBe(true)
})
