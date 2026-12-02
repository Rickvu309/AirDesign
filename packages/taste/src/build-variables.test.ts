import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { block, formats, newDeckTheme, placementRules, rebuildOf, startRules, variablesOf } from "./index.js"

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

const place = (name: string, props: unknown, size: doom.Props["size"]) => {
  const theme = newDeckTheme
  return doom.doomFromTree({ theme, size, slides: [{ children: [block(name, props, { theme, size })] }] })
}

function rebuildInFormat(before: ReturnType<typeof place>, size: doom.Props["size"]): doom.Doom {
  const theme = newDeckTheme
  const measure = doom.measureWith({})
  const by: doom.LandBy = {
    author: { kind: "person", id: "test" },
    once: "format",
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
  expect(targetOf(rebuildInFormat(before, standard!.size))).toEqual(expected)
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
  expect(fadeOf(rebuildInFormat(before, standard!.size))).toEqual(fadeOf(fresh.doom))
})

it("follows the format's outcome rank share when rebuilding a decision tree after a switch", () => {
  const [wide, standard] = formats
  const before = place("decision-tree", {}, wide!.size)
  const fresh = place("decision-tree", {}, standard!.size)
  expect(lastRankOf(before.doom)).toEqual({ fr: 1.6 })
  expect(lastRankOf(fresh.doom)).toEqual({ fr: 2.4 })
  expect(lastRankOf(rebuildInFormat(before, standard!.size))).toEqual(lastRankOf(fresh.doom))
})
