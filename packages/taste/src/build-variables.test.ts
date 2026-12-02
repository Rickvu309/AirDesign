import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { block, formats, newDeckTheme, placementRules, rebuildOf, startRules, variablesOf } from "./index.js"

vi.mock("../files/variables/formats/standard.json", async (original) => {
  const { default: format } = await original<{ default: typeof import("../files/variables/formats/standard.json") }>()
  return { default: { ...format, "part.target-mark.radial.reach": 0.12 } }
})

const targetOf = ({ nodes }: doom.Doom) =>
  doom.propOf(
    [...nodes.values()].find((node) => doom.propOf(node, "name") === "Target"),
    "geometry",
  )

it("builds and rebuilds a gauge using the current format's radial target reach", () => {
  const [wide, standard] = formats
  const theme = newDeckTheme
  const placed = (size: doom.Props["size"]) =>
    doom.doomFromTree({ theme, size, slides: [{ children: [block("gauge", {}, { theme, size })] }] })
  const before = placed(wide!.size)
  const size = standard!.size
  const expected = targetOf(placed(size).doom)
  expect(expected).toMatchObject({ kind: "path", d: expect.any(String) })
  expect(expected).not.toEqual(targetOf(before.doom))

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
  expect(targetOf(rebuilt.after)).toEqual(expected)
})
