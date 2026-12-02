import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { block, formats, newDeckTheme, placementRules, rebuildOf, startRules, style, variablesOf } from "./index.js"

vi.mock("../files/styles/technical.json", async (original) => {
  const { default: technical } = await original<{ default: typeof import("../files/styles/technical.json") }>()
  return {
    default: {
      ...technical,
      variables: {
        ...technical.variables,
        "layout.region.boxPlot.outlierReach": 0.25,
        "layout.region.bubble.largestShare": 0.25,
        "layout.region.bubbleMap.largestShare": 0.1,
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

it.each(cases)("$name rebuilds with the same geometry as a fresh block in the new style", ({ name, props }) => {
  const before = place(name, props, newDeckTheme)
  const deck = [...before.doom.nodes.values()].find(({ type }) => type === "deck")!
  const switched = doom.land(before.doom, [{ node: deck.id, prop: "theme", value: theme }], by)
  if (doom.isRefusal(switched)) throw new Error(JSON.stringify(switched))
  const fresh = geometryOf(place(name, props, theme).doom)
  expect(geometryOf(switched.after)).not.toEqual(fresh)

  const root = doom.childrenOf(switched.after, before.slides[0]!)[0]!
  const { w, h } = doom.propOf(root, "box")!
  const { base, next } = rebuildOf(doom.propOf(root, "origin")!, {}, { theme, size, room: { w, h } })
  let minted = 0
  const compiled = doom.intentWrites(switched.after, [{ op: "rebuild", target: root.id, base, next }], {
    mint: () => doom.nodeId(`rebuilt:${String((minted += 1))}`),
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  const rebuilt = doom.land(switched.after, compiled.writes, { ...by, once: "rebuild" })
  if (doom.isRefusal(rebuilt)) throw new Error(JSON.stringify(rebuilt))
  expect(geometryOf(rebuilt.after)).toEqual(fresh)
})
