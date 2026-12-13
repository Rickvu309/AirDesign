import { callTool } from "@airdesign/agent"
import { memoryDecks, suite } from "@airdesign/agent/testing/evals"
import { expect, it } from "vitest"

import { encode } from "./encode.js"

const readCap = 24_000

it.each(["construction", "construction-steel", "construction-stud"])(
  "answers %s in at most half the read cap",
  async (name) => {
    const decks = memoryDecks(() => suite[0]!.task.deck())
    const answer = await callTool("airdesign_read_skill", { name }, { agent: "eval", mint: () => "x" }, decks)
    expect(answer.ok, JSON.stringify(answer.fields).slice(0, 300)).toBe(true)
    expect(Buffer.byteLength(JSON.stringify(encode(answer)))).toBeLessThanOrEqual(readCap / 2)
  },
)
