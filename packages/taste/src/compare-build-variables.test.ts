import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { block, formats, newDeckTheme, placementRules, rebuildOf, startRules, styles, variablesOf } from "./index.js"

import { nearbyOfferings } from "./testing/samples.js"

vi.mock("../files/styles/technical.json", async (original) => {
  const { default: technical } = await original<{ default: typeof import("../files/styles/technical.json") }>()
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
const measure = doom.measureWith({})
const by: doom.LandBy = {
  author: { kind: "person", id: "test" },
  once: "style",
  measure,
  starts: startRules,
  variables: variablesOf,
}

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
])("%s rebuilds with the same geometry as a fresh block in the new style", (name) => {
  const before = place(name, newDeckTheme)
  const deck = [...before.doom.nodes.values()].find((node) => node.type === "deck")!
  const switched = doom.land(before.doom, [{ node: deck.id, prop: "theme", value: theme }], by)
  if (doom.isRefusal(switched)) throw new Error(JSON.stringify(switched))
  const fresh = geometryOf(place(name, theme).doom)
  expect(fresh).not.toEqual(geometryOf(switched.after))

  const root = doom.childrenOf(switched.after, before.slides[0]!)[0]!
  const { w, h } = doom.propOf(root, "box")!
  const { base, next } = rebuildOf(doom.propOf(root, "origin")!, {}, { theme, size, room: { w, h } })
  let minted = 0
  const compiled = doom.intentWrites(switched.after, [{ op: "rebuild", target: root.id, base, next }], {
    mint: () => doom.nodeId(`rebuilt-${String((minted += 1))}`),
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  const rebuilt = doom.land(switched.after, compiled.writes, { ...by, once: "rebuild" })
  if (doom.isRefusal(rebuilt)) throw new Error(JSON.stringify(rebuilt))
  expect(geometryOf(rebuilt.after)).toEqual(fresh)
})
