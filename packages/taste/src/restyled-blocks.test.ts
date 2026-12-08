import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

const swapped = vi.hoisted(() => ({ statement: undefined as unknown }))
vi.mock("./catalog/index.js", async (original) => {
  const real = await original<typeof import("./catalog/index.js")>()
  return {
    ...real,
    definitionNamed: (name: string) =>
      name === "statement" && swapped.statement !== undefined ? swapped.statement : real.definitionNamed(name),
  }
})

const { dataBlock } = await import("./families/kit/data-block.js")
const { block, placementRules, startRules, style } = await import("./index.js")

let minted = 0
const mint = () => doom.nodeId(`r:${String((minted += 1))}`)
const statementFile = fileURLToPath(new URL("./blocks/state/statement/block.json", import.meta.url))

const deckWithStatement = () => {
  swapped.statement = undefined
  const grown = doom.doomFromTree({ theme: style("neutral")!.theme, slides: [{ children: [] }] })
  const { theme, size } = doom.deckOf(grown.doom)
  const piece = block("statement", {}, { theme, size, room: {} })
  const placed = doom.intentWrites(
    grown.doom,
    [{ op: "paste", parent: grown.slides[0]!, piece, box: { x: 120, y: 200 } }],
    {
      mint,
      placement: placementRules,
      starts: startRules,
    },
  )
  if ("refused" in placed) throw new Error(JSON.stringify(placed))
  return placed.after
}

const layersOf = (fold: doom.Doom) =>
  [...fold.nodes.values()].filter((node) => node.type !== "deck").map((node) => [node.id, node.type, node.parent])

it.each([
  ["does not parse", { type: "shape", name: "Broken", $when: { slot: "missing", is: "" } }],
  ["draws a layer Doom refuses", { type: "shape", name: "Broken", props: { opacity: 5 } }],
])("resizes a deck whose block definition %s, keeping the block's layers", (_, child) => {
  const fold = deckWithStatement()
  const raw = JSON.parse(readFileSync(statementFile, "utf8")) as { root: { children: unknown[] } }
  raw.root.children.push(child)
  swapped.statement = dataBlock(raw)
  const resized = doom.intentWrites(fold, [{ op: "variables", size: { w: 1440, h: 1080 } }], {
    mint,
    placement: placementRules,
    starts: startRules,
  })
  expect("refused" in resized ? resized : layersOf(resized.after)).toEqual(layersOf(fold))
})
