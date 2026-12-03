import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { block, formats, newDeckTheme, placementRules, rebuildOf, startRules, style, variablesOf } from "./index.js"
import { sampleOf } from "./testing/samples.js"
import { switchStyle } from "./testing/switch-style.js"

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

vi.mock("../files/styles/editorial.json", async (original) => {
  const { default: style } = await original<{ default: typeof import("../files/styles/editorial.json") }>()
  return {
    default: {
      ...style,
      variables: {
        ...style.variables,
        "layout.region.annotatedPicture.markerReach": 0.1,
        "layout.region.documentExcerpt.photo.w": 310,
        "layout.region.figurePanels.panelShare": 12,
        "layout.region.locationMap.plot.padding": 48,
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

function rebuildWith(before: ReturnType<typeof place>, size: doom.Props["size"]): doom.Doom {
  const theme = newDeckTheme
  const measure = doom.measureWith({})
  const by: doom.LandBy = {
    author: { kind: "person", id: "test" },
    once: "switch",
    measure,
    starts: startRules,
    variables: variablesOf,
  }
  const deck = [...before.doom.nodes.values()].find(({ type }) => type === "deck")!
  const switched = doom.land(before.doom, [{ node: deck.id, prop: "size", value: size }], by)
  if (doom.isRefusal(switched)) throw new Error(JSON.stringify(switched))
  const [root] = doom.childrenOf(switched.after, before.slides[0]!)
  const { w, h } = doom.propOf(root, "box")!
  const { base, next } = rebuildOf(doom.propOf(root, "origin")!, {}, { theme, size, room: { w, h } })
  let minted = 0
  const compiled = doom.intentWrites(switched.after, [{ op: "rebuild", target: root!.id, base, next }], {
    mint: () => doom.nodeId(`rebuilt-${String((minted += 1))}`),
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  const rebuilt = doom.land(switched.after, compiled.writes, { ...by, once: "rebuild" })
  if (doom.isRefusal(rebuilt)) throw new Error(JSON.stringify(rebuilt))
  return rebuilt.after
}

it("builds and rebuilds a gauge using the current format's radial target reach", () => {
  const [wide, standard] = formats
  const before = place("gauge", {}, wide!.size)
  const expected = targetOf(place("gauge", {}, standard!.size).doom)
  expect(expected).toMatchObject({ kind: "path", d: expect.any(String) })
  expect(expected).not.toEqual(targetOf(before.doom))
  expect(targetOf(rebuildWith(before, standard!.size))).toEqual(expected)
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
  expect(fadeOf(rebuildWith(before, standard!.size))).toEqual(fadeOf(fresh.doom))
})

it("follows the format's outcome rank share when rebuilding a decision tree after a switch", () => {
  const [wide, standard] = formats
  const before = place("decision-tree", {}, wide!.size)
  const fresh = place("decision-tree", {}, standard!.size)
  expect(lastRankOf(before.doom)).toEqual({ fr: 1.6 })
  expect(lastRankOf(fresh.doom)).toEqual({ fr: 2.4 })
  expect(lastRankOf(rebuildWith(before, standard!.size))).toEqual(lastRankOf(fresh.doom))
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
