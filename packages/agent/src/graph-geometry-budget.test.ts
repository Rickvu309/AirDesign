import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { beforeEach, expect, it, vi } from "vitest"

import { callTool } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

vi.mock("./budget.js", async (original) => ({
  ...(await original<typeof import("./budget.js")>()),
  callHelping: { stretchMs: 1_000, callMs: 5 },
}))

const worked = vi.hoisted(() => vi.fn<() => void>())

vi.mock("./graph-geometry/index.js", async (original) => {
  const real = await original<typeof import("./graph-geometry/index.js")>()
  return {
    ...real,
    arrangeGraph: (graph: Parameters<typeof real.arrangeGraph>[0]) => {
      worked()
      return real.arrangeGraph(graph)
    },
  }
})

beforeEach(() => worked.mockClear())

const looping = `
  const boxes = Array.from({ length: 12 }, (_, at) => ({ id: "b" + at, w: 90, h: 40 }))
  const lines = boxes.slice(1).map(({ id }, at) => ({ from: boxes[at >> 1].id, to: id }))
  for (let at = 0; at < 400; at += 1) graphGeometry({ box: { x: 0, y: 0, w: 1920, h: 1080 }, boxes, lines })`

it.each([
  ["with a deck", { deck: "held" }],
  ["without a deck", {}],
])("stops a script that loops graphGeometry %s, and says what to change", async (_, deck) => {
  const start = doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom
  const decks = memoryDecks(() => start, new Map([["held", start]]))
  const session = { agent: "graph", mint: () => "m", once: "graph" }
  const { fields } = await callTool("airdesign_execute", { script: looping, ...deck }, session, decks)
  expect(fields).toMatchObject({ ok: false, refusal: "limit" })
  expect(fields["note"]).toMatch(/graphGeometry .* worked as long as one script may.* Call them fewer times/)
  expect(worked).toHaveBeenCalledTimes(Number(fields["op"]) - 1)
  expect(decks.decks.get("held" as DeckId)).toBe(start)
})
