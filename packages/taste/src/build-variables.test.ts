import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { block, formats, newDeckTheme, startRules, style, variablesOf } from "./index.js"
import { sampleOf } from "./testing/samples.js"
import { switchStyle, switchVariables } from "./testing/switch-style.js"

vi.mock("../files/variables/formats/standard.json", async (original) => {
  const { default: format } = await original<{ default: typeof import("../files/variables/formats/standard.json") }>()
  return {
    default: {
      ...format,
      "part.target-mark.radial.reach": 0.12,
      "part.range-bar.fade.start": 0.8,
      "layout.region.decisionTree.outcomeShare": 2.4,
    },
  }
})

vi.mock("../files/procedures/choose-style/styles/editorial.json", async (original) => {
  const { default: style } = await original<{
    default: typeof import("../files/procedures/choose-style/styles/editorial.json")
  }>()
  return {
    default: {
      ...style,
      variables: {
        ...style.variables,
        "layout.region.annotatedPicture.markerReach": 0.1,
        "layout.region.documentExcerpt.photo.w": 310,
        "layout.region.figurePanels.panelShare": 12,
        "layout.region.locationMap.views.solo.w": 1000,
        "layout.region.medicalImagePanel.annotationInset": 0.025,
      },
    },
  }
})

const targetOf = ({ nodes }: doom.Doom) =>
  doom.propOf(
    [...nodes.values()].find((node) => doom.propOf(node, "name") === "Target"),
    "geometry",
  )

const lastRankOf = ({ nodes }: doom.Doom) => {
  const layout = doom.propOf(
    [...nodes.values()].find((node) => doom.propOf(node, "name") === "Decision tree"),
    "layout",
  )
  return layout?.mode === "graph" ? layout.ranks?.at(-1) : undefined
}

const place = (name: string, props: unknown, size: doom.Props["size"], theme = newDeckTheme) => {
  return doom.doomFromTree({ theme, size, slides: [{ children: [block(name, props, { theme, size })] }] })
}

it("builds and rebuilds a gauge using the current format's radial target reach", () => {
  const [wide, standard] = formats
  const before = place("gauge", {}, wide!.size)
  const expected = targetOf(place("gauge", {}, standard!.size).doom)
  expect(expected).toMatchObject({ kind: "path", d: expect.any(String) })
  expect(expected).not.toEqual(targetOf(before.doom))
  expect(targetOf(switchVariables(before.doom, { op: "variables", size: standard!.size }).after)).toEqual(expected)
})

it("refits a hand-resized block proportionally inside the new slide", () => {
  const [wide, standard] = formats
  const { doom: fold, slides } = place("disclaimer", {}, wide!.size)
  const root = doom.childrenOf(fold, slides[0]!)[0]!
  const box = doom.propOf(root, "box")!
  const resized = doom.land(fold, [{ node: root.id, prop: "box", value: { ...box, x: 80, w: 1790 } }], {
    author: { kind: "person", id: "designer" },
    once: "resize",
    measure: doom.measureWith({}),
    starts: startRules,
    variables: variablesOf,
  })
  if (doom.isRefusal(resized)) throw new Error(JSON.stringify(resized))
  const { after } = switchVariables(resized.after, { op: "variables", size: standard!.size })
  const refitted = doom.propOf(after.nodes.get(root.id), "box")!
  expect(refitted).toMatchObject({ x: 60, w: 1342.5 })
  expect(refitted.x + refitted.w).toBeLessThanOrEqual(standard!.size.w)
  expect(doom.propOf(after.nodes.get(root.id), "origin")?.block).toBe("disclaimer")
})

it("rebuilds a Gantt range bar with the same fade as a fresh placement in the new format", () => {
  const [wide, standard] = formats
  const props = {
    tasks: [{ group: "", task: "Fit store shelving", start: "2027-03-01", end: "~2027-04-16" }],
    milestones: [],
  }
  const before = place("gantt", props, wide!.size)
  const fresh = place("gantt", props, standard!.size)
  const fadeOf = ({ nodes }: doom.Doom) =>
    [...nodes.values()].flatMap((node) => doom.propOf(node, "fills") ?? []).find((fill) => fill.kind === "gradient")
  expect(fadeOf(before.doom)?.stops[1]?.at).toBe(0.5)
  expect(fadeOf(fresh.doom)?.stops[1]?.at).toBe(0.8)
  expect(fadeOf(switchVariables(before.doom, { op: "variables", size: standard!.size }).after)).toEqual(
    fadeOf(fresh.doom),
  )
})

it("follows the format's outcome rank share when rebuilding a decision tree after a switch", () => {
  const [wide, standard] = formats
  const before = place("decision-tree", {}, wide!.size)
  const fresh = place("decision-tree", {}, standard!.size)
  expect(lastRankOf(before.doom)).toEqual({ fr: 1 })
  expect(lastRankOf(fresh.doom)).toEqual({ fr: 2.4 })
  expect(lastRankOf(switchVariables(before.doom, { op: "variables", size: standard!.size }).after)).toEqual(
    lastRankOf(fresh.doom),
  )
})

const named = ({ nodes }: doom.Doom, name: string) =>
  [...nodes.values()].find((node) => doom.propOf(node, "name") === name)

it.each([
  {
    name: "annotated-picture",
    geometry: (fold: doom.Doom) => doom.propOf(named(fold, "Feature: Mast camera marker"), "plot"),
  },
  {
    name: "document-excerpt",
    geometry: (fold: doom.Doom) => doom.propOf(named(fold, "Page detail"), "box")?.w,
  },
  {
    name: "figure-panels",
    geometry: (fold: doom.Doom) => {
      const layout = doom.propOf(named(fold, "Panels"), "layout")
      return layout?.mode === "grid" ? layout.columns[1] : undefined
    },
  },
  {
    name: "location-map",
    geometry: (fold: doom.Doom) => doom.propOf(named(fold, "Land"), "box")?.x,
  },
  {
    name: "medical-image-panel",
    geometry: ({ nodes }: doom.Doom) =>
      doom.propOf(
        [...nodes.values()].find((node) => doom.propOf(node, "name")?.endsWith(" scale")),
        "plot",
      ),
  },
])("$name matches fresh geometry immediately after a style switch", ({ name, geometry }) => {
  const size = formats[0]!.size
  const theme = style("editorial")!.theme
  const props = sampleOf(name)
  const before = place(name, props, size)
  const fresh = place(name, props, size, theme)
  expect(geometry(fresh.doom)).toBeDefined()
  expect(geometry(fresh.doom)).not.toEqual(geometry(before.doom))
  expect(geometry(switchStyle(before.doom, theme).after)).toEqual(geometry(fresh.doom))
})
