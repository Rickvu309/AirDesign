import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool } from "../index.js"
import { memoryDecks } from "../testing/memory-decks.js"

const card = (name: string, x: number): doom.TreeNode => ({
  type: "shape",
  name,
  props: { box: { x, y: 0, w: 50, h: 50, rotation: 0, flipH: false, flipV: false }, geometry: { kind: "rect" } },
})

const grown = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      children: [
        card("under", 0),
        card("lone", 60),
        card("over", 120),
        {
          type: "frame",
          name: "frame",
          props: { box: { x: 300, y: 300, w: 400, h: 100, rotation: 0, flipH: false, flipV: false } },
          children: [card("a", 0), card("b", 60), card("c", 120), card("d", 180)],
        },
      ],
    },
  ],
})

const placed = (view: doom.Doom) => [...view.nodes.values()].map((node) => [node.id, doom.parentOf(node)])

async function agentReorder(targets: readonly string[], direction: doom.Direction) {
  const decks = memoryDecks(() => grown.doom, new Map([["order", grown.doom]]))
  const script = `reorder({ targets: ${JSON.stringify(targets)}, direction: "${direction}" })`
  const answer = await callTool(
    "airdesign_execute",
    { deck: "order", script },
    { agent: "order", mint: () => "m" },
    decks,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  return decks.decks.get("order" as DeckId)!
}

function personReorder(ids: readonly doom.NodeId[], direction: doom.Direction) {
  const writes = doom.reorderWrites(grown.doom, ids, direction)
  expect(writes.length, direction).toBeGreaterThan(0)
  const author = { kind: "person", id: "person" } as const
  const landed = doom.applyEdit(grown.doom, { once: "person", author, writes, rev: doom.rev(grown.doom.rev + 1) })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  return landed
}

it.each([
  ["one layer on a slide", ["lone"]],
  ["two layers inside a frame", ["a", "c"]],
] as const)("leaves %s in the order a person's reorder leaves, in every direction", async (_, names) => {
  const ids = names.map((name) => grown.ids[name]!)
  for (const direction of ["forward", "backward", "front", "back"] as const)
    expect(placed(await agentReorder(ids, direction)), direction).toEqual(placed(personReorder(ids, direction)))
})
