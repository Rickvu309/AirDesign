import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { block, formats, newDeckTheme, styles } from "./index.js"

import { nearbyOfferings } from "./testing/samples.js"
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
        "layout.region.benchmarkTable.barFill": 0.55,
        "layout.region.competitorGrid.nameShare": 0.24,
        "layout.region.costBenefit.operatorShare": 0.6,
        "layout.region.featureMatrix.labelShare": 0.35,
        "layout.region.gapAnalysis.barHalfThickness": 0.12,
        "layout.region.headToHead.labelBandShare": 0.32,
        "layout.region.positioningMap.markerClearance": 0.01,
        "layout.region.scenarioComparison.gutterShare": 0.1,
        "layout.region.testResult.markLine": 1.1,
        "layout.region.thenAndNow.gutterShare": 0.25,
        "layout.region.tiers.gutterShare": 0.1,
        "layout.region.vendorShortlist.gutterShare": 0.15,
      },
    },
  }
})

const size = formats[0]!.size
const theme = styles.find(({ id }) => id === "technical")!.theme
const place = (name: string, theme: doom.Theme) =>
  doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block(name, name === "positioning-map" ? nearbyOfferings : {}, { theme, size })] }],
  })

function geometryOf(fold: doom.Doom) {
  const visit = (node: doom.Node): unknown => ({
    name: doom.propOf(node, "name"),
    layout: doom.propOf(node, "layout"),
    plot: doom.propOf(node, "plot"),
    children: doom.childrenOf(fold, node.id).map(visit),
  })
  return doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id).map(visit)
}

it.each([
  "benchmark-table",
  "competitor-grid",
  "cost-benefit",
  "feature-matrix",
  "gap-analysis",
  "head-to-head",
  "positioning-map",
  "scenario-comparison",
  "test-result",
  "then-and-now",
  "tiers",
  "vendor-shortlist",
])("%s matches fresh geometry immediately after a style switch", (name) => {
  const before = place(name, newDeckTheme)
  const fresh = geometryOf(place(name, theme).doom)
  expect(geometryOf(before.doom)).not.toEqual(fresh)
  expect(geometryOf(switchStyle(before.doom, theme).after)).toEqual(fresh)
})
