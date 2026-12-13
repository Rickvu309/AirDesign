import { callTool } from "@airdesign/agent"
import { memoryDecks, suite } from "@airdesign/agent/testing/evals"
import { expect, it } from "vitest"

import { encode } from "./encode.js"

const readCap = 24_000

it("answers kit/figure in at most half the read cap, so studio units have room for new fields", async () => {
  const decks = memoryDecks(() => suite[0]!.task.deck())
  const answer = await callTool(
    "airdesign_read_skill",
    { name: "kit/figure" },
    { agent: "eval", mint: () => "x" },
    decks,
  )
  expect(answer.ok).toBe(true)
  expect(Buffer.byteLength(JSON.stringify(encode(answer)))).toBeLessThanOrEqual(readCap / 2)
})

it("still names every figure property with its type on kit/figure", async () => {
  const decks = memoryDecks(() => suite[0]!.task.deck())
  const answer = await callTool(
    "airdesign_read_skill",
    { name: "kit/figure" },
    { agent: "eval", mint: () => "x" },
    decks,
  )
  const text = String(answer.fields.text)
  for (const key of ["title", "subtitle", "studio", "camera", "pose", "groups", "parts", "highlight", "pins"])
    expect(text).toMatch(new RegExp(`^- \`${key}\` \\(.+\\)\\. Default `, "m"))
  expect(text).toContain("the first is `{")
})
