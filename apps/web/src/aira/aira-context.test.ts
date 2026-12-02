import { readTurn, screenshotsIn, type ModelMessage, type ResultBlock, type Run } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { runTurnContext } from "./aira-context"

const first: ModelMessage = { role: "user", content: "Create the board deck. Source: FY26 renewal data." }
const run: Run = {
  brief: { audience: "Board", answer: "Fund retention", style: "Quiet" },
  rows: [
    { key: "s1", title: "Retention rose", job: "Evidence", state: "done", slide: "s:256", attempts: 0, looked: true },
    {
      key: "s2",
      title: "Fund onboarding",
      job: "Recommendation",
      evidence: "Renewal cohort",
      state: "checking",
      slide: "s:257",
      attempts: 1,
      looked: true,
      problems: ["Title overlaps chart"],
    },
  ],
}
const image = (data: string): Extract<ResultBlock, { type: "image" }> => ({
  type: "image",
  source: { type: "base64", media_type: "image/jpeg", data },
})
const older = image("abcd")
const newest = image("efgh")
const reply = (id: string): ModelMessage => ({
  role: "assistant",
  content: [{ type: "tool_use", id, name: "airdesign_execute", input: { script: "get()" } }],
})
const result = (id: string, text: string): ModelMessage => ({
  role: "user",
  content: [{ type: "tool_result", tool_use_id: id, content: text }],
})

it("rebuilds a Run call without older exchanges and preserves the latest tool result and screenshot", () => {
  const sent: ModelMessage = {
    role: "user",
    content: [
      { type: "tool_result", tool_use_id: "recent", content: [{ type: "text", text: "Checked" }, older, newest] },
    ],
  }
  const context = runTurnContext([first, reply("old"), result("old", "Old result"), reply("recent")], sent, 0, run)
  expect(context?.messages).toEqual([
    first,
    reply("recent"),
    {
      role: "user",
      content: [{ type: "tool_result", tool_use_id: "recent", content: [{ type: "text", text: "Checked" }, newest] }],
    },
  ])
  expect(context?.runContext.outline).toContain("s1")
  expect(context?.runContext.outline).toContain("Fund onboarding")
  expect(context?.runContext.progress).toContain("s:257")
  expect(context?.runContext.progress).toContain("Title overlaps chart")
  expect(context?.runContext.outline).toContain("Renewal cohort")
  expect(context?.runContext.progress).toContain("Failed attempts")
  expect(readTurn({ deck: "deckone", ...context }).ok).toBe(true)
})

it("keeps later instructions, reuses the latest screenshot and keeps the outline stable when a row advances", () => {
  const instruction: ModelMessage = { role: "user", content: "Focus on US renewals." }
  const prior: ModelMessage = { role: "assistant", content: [{ type: "text", text: "I can revise this." }] }
  const history = [first, prior, instruction, reply("recent")]
  const sent = result("recent", "Repositioned the chart")
  const context = runTurnContext(history, sent, 2, run, newest)
  const changed: Run = { ...run, rows: run.rows.map((row) => ({ ...row, state: "done" })) }
  const next = runTurnContext(history, sent, 2, changed, newest)
  expect(context?.runContext.outline).toBe(next?.runContext.outline)
  expect(context?.runContext.progress).not.toBe(next?.runContext.progress)
  expect(context?.runContext.progress).toContain("Focus on US renewals.")
  expect(context?.runContext.screenshot).toEqual(newest)
  expect(screenshotsIn(context?.messages ?? [])).toEqual([])
  expect(readTurn({ deck: "deckone", ...context }).ok).toBe(true)
})

it("keeps attachments and the selection from a later Run request", () => {
  const source = {
    type: "document",
    title: "Revenue.csv",
    source: { type: "text", media_type: "text/plain", data: "Region,Revenue\nUS,125" },
  } as const
  const target = {
    type: "text",
    text: 'Selected edit target (stable IDs): {"slides":["s:256"],"layers":[]}',
  } as const
  const opening: ModelMessage = {
    role: "user",
    content: [source, target, { type: "text", text: "Build the review from these figures." }],
  }
  const earlierReply: ModelMessage = { role: "assistant", content: [{ type: "text", text: "Ready." }] }
  const history = [first, earlierReply, opening, reply("current")]
  const context = runTurnContext(history, result("current", "Checked"), 2, run)
  expect(context?.messages[0]).toEqual(opening)
  expect(readTurn({ deck: "deckone", ...context }).ok).toBe(true)
})

it("carries a person's answer to Aira's question through later Run turns", () => {
  const question: ModelMessage = {
    role: "assistant",
    content: [
      {
        type: "tool_use",
        id: "audience",
        name: "airdesign_ask",
        input: { question: "Who will see the deck?", options: ["Board", "Product"] },
      },
    ],
  }
  const history = [first, question, result("audience", "Board and finance"), reply("current")]
  const context = runTurnContext(history, result("current", "Checked"), 0, run)
  expect(context?.runContext.progress).toContain("Who will see the deck?")
  expect(context?.runContext.progress).toContain("Board and finance")
  expect(readTurn({ deck: "deckone", ...context }).ok).toBe(true)
})
