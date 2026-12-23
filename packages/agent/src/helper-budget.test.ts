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

vi.mock("./timeline/timeline-layout.js", async (original) => {
  const real = await original<typeof import("./timeline/timeline-layout.js")>()
  return {
    ...real,
    layTimeline: (asked: Parameters<typeof real.layTimeline>[0]) => {
      worked()
      return real.layTimeline(asked)
    },
  }
})

beforeEach(() => worked.mockClear())

const loop = (body: string) => `
  const label = { w: 60, h: 24 }
  const moments = Array.from({ length: 30 }, (_, at) => ({ id: "m" + at, lane: at % 2 ? "a" : "b", at, label }))
  const ask = { box: { x: 0, y: 0, w: 1800, h: 900 }, lanes: ["a", "b"], moments }
  let done = 0
  ${body}
  done`

async function run(script: string, deck: "held" | undefined) {
  const start = doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom
  const decks = memoryDecks(() => start, new Map([["held", start]]))
  const session = { agent: "helper", mint: () => "m", once: "helper" }
  const answer = await callTool(
    "airdesign_execute",
    { script, ...(deck === undefined ? {} : { deck }) },
    session,
    decks,
  )
  return { fields: answer.fields, saved: decks.decks.get("held" as DeckId) === start }
}

it.each([
  ["with a deck", "held"],
  ["without a deck", undefined],
] as const)("stops a script that loops a helper %s, and says what to change", async (_, deck) => {
  const { fields, saved } = await run(loop("for (; done < 400; done += 1) timelineGeometry(ask)"), deck)
  expect(fields).toMatchObject({ ok: false, refusal: "limit" })
  expect(String(fields.note)).toContain("timelineGeometry")
  expect(String(fields.note)).toContain("worked as long as one script may")
  expect(worked).toHaveBeenCalledTimes(Number(fields.op) - 1)
  expect(saved).toBe(true)
})

it.each([
  ["with a deck", "held"],
  ["without a deck", undefined],
] as const)("answers one call and refuses the rest of a loop that catches its refusals %s", async (_, deck) => {
  const body = "for (let at = 0; at < 400; at += 1) try { timelineGeometry(ask); done += 1 } catch {}"
  const { fields } = await run(loop(body), deck)
  const text = JSON.stringify(fields)
  const done = Number(/"result":(\d+)/.exec(text)?.[1])
  expect(done).toBeGreaterThan(0)
  expect(done).toBeLessThan(400)
})
