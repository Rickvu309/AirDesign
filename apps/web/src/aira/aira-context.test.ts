import {
  airaBodyCap,
  airaMessageCap,
  airaWordBytes,
  readTurn,
  type ModelMessage,
  type ResultBlock,
  type Run,
} from "@airdesign/catalog"
import { expect, it } from "vitest"
import { conversationContext, runTurnContext } from "./aira-context"
import freightPitchLoop from "./testing/freight-pitch-loop.json"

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
const reply = (id: string, name = "airdesign_execute", input: Record<string, unknown> = { script: "get()" }) =>
  ({ role: "assistant", content: [{ type: "tool_use", id, name, input }] }) satisfies ModelMessage
const result = (id: string, text: string): ModelMessage => ({
  role: "user",
  content: [{ type: "tool_result", tool_use_id: id, content: text }],
})

const recorded = freightPitchLoop.history as ModelMessage[]
const recordedRun = freightPitchLoop.run as Run

function callsOf(messages: readonly ModelMessage[]): readonly string[] {
  return messages.flatMap((message) =>
    message.role === "assistant"
      ? message.content.flatMap((block) => (block.type === "tool_use" ? [block.id] : []))
      : [],
  )
}

function answersOf(messages: readonly ModelMessage[]): readonly string[] {
  return messages.flatMap((message) =>
    message.role === "user" && typeof message.content !== "string"
      ? message.content.flatMap((block) =>
          block.type === "tool_result" && typeof block.content === "string" ? [block.content] : [],
        )
      : [],
  )
}

it("shows a recorded Run loop every plan, guide and style read made earlier in the exchange", () => {
  for (let at = 3; at <= recorded.length; at += 2) {
    const history = recorded.slice(0, at - 1)
    const sent = recorded[at - 1]
    if (sent === undefined) throw new Error("recorded history ended early")
    const context = conversationContext(history, sent, 0, recordedRun)
    const messages = context?.request.messages ?? []
    expect(callsOf(messages)).toEqual(callsOf(history))
    expect(answersOf(messages)).toEqual(answersOf([...history, sent]))
    expect(readTurn({ deck: "deckone", ...context?.request }).ok).toBe(true)
  }
})

it("keeps the style read after a reply that only saves the plan", () => {
  const [opening, planned, saved] = recorded
  if (planned?.role !== "assistant" || saved?.role !== "user" || typeof saved.content === "string")
    throw new Error("recorded plan reply is missing")
  const planCall = planned.content.filter((block) => block.type === "tool_use" && block.name === "airdesign_plan")
  const styleCall = planned.content.filter((block) => block.type === "tool_use" && block.name === "airdesign_get_style")
  const [planAnswer, styleAnswer] = saved.content
  if (opening === undefined || planAnswer === undefined || styleAnswer === undefined)
    throw new Error("recorded answers are missing")
  const styleReply: ModelMessage = { role: "assistant", content: styleCall }
  const styleResult: ModelMessage = { role: "user", content: [styleAnswer] }
  const planReply: ModelMessage = { role: "assistant", content: planCall }
  const context = runTurnContext(
    [opening, styleReply, styleResult, planReply],
    {
      role: "user",
      content: [planAnswer],
    },
    0,
    recordedRun,
  )
  expect(context?.messages).toEqual([
    opening,
    styleReply,
    styleResult,
    planReply,
    { role: "user", content: [planAnswer] },
  ])
})

it("keeps the latest read of each guide and style when a plan and read loop outgrows the message cap", () => {
  const guide = JSON.stringify({ ok: true, name: "execute", text: "Read decks with get().".padEnd(9_000, ".") })
  const style = JSON.stringify({ ok: true, name: "editorial", text: "Warm paper, serif headlines." })
  const plan = { brief: run.brief, rows: [{ key: "s1", job: "Evidence", title: "Retention rose" }] }
  const history: ModelMessage[] = [
    first,
    reply("style", "airdesign_get_style", { name: "editorial" }),
    result("style", style),
  ]
  for (let index = 0; index < 120; index += 1) {
    history.push(reply(`plan_${String(index)}`, "airdesign_plan", plan), result(`plan_${String(index)}`, "Plan saved."))
    history.push(reply(`guide_${String(index)}`, "airdesign_read_skill", { name: "execute" }))
    if (index < 119) history.push(result(`guide_${String(index)}`, guide))
  }
  const context = runTurnContext(history, result("guide_119", guide), 0, run)
  const messages = context?.messages ?? []
  expect(messages.length).toBeLessThanOrEqual(airaMessageCap)
  expect(airaWordBytes(messages, context?.runContext)).toBeLessThanOrEqual(airaBodyCap)
  expect(messages[0]).toEqual(first)
  expect(messages.slice(1, 3)).toEqual([
    reply("style", "airdesign_get_style", { name: "editorial" }),
    result("style", style),
  ])
  expect(callsOf(messages)).toContain("plan_119")
  expect(answersOf(messages)).toContain(guide)
  expect(readTurn({ deck: "deckone", ...context }).ok).toBe(true)
})

it("builds a Run call from the request onward, with its screenshots in place", () => {
  const earlier: ModelMessage = { role: "user", content: "Make a title slide." }
  const earlierReply: ModelMessage = { role: "assistant", content: [{ type: "text", text: "Done." }] }
  const sent: ModelMessage = {
    role: "user",
    content: [
      {
        type: "tool_result",
        tool_use_id: "recent",
        content: [{ type: "text", text: "Checked" }, image("abcd"), image("efgh")],
      },
    ],
  }
  const history = [earlier, earlierReply, first, reply("old"), result("old", "Old result"), reply("recent")]
  const context = runTurnContext(history, sent, 2, run)
  expect(context?.messages).toEqual([first, reply("old"), result("old", "Old result"), reply("recent"), sent])
  expect(context?.runContext.outline).toContain("s1")
  expect(context?.runContext.outline).toContain("Fund onboarding")
  expect(context?.runContext.outline).toContain("Renewal cohort")
  expect(context?.runContext.progress).toContain("s:257")
  expect(context?.runContext.progress).toContain("Title overlaps chart")
  expect(context?.runContext.progress).toContain("Failed attempts")
  expect(readTurn({ deck: "deckone", ...context }).ok).toBe(true)
})

it("keeps a later instruction in its place and the outline stable when a row advances", () => {
  const instruction: ModelMessage = {
    role: "user",
    content: [
      { type: "tool_result", tool_use_id: "old", content: "Read" },
      { type: "text", text: "Focus on US renewals." },
    ],
  }
  const history = [first, reply("old"), instruction, reply("recent")]
  const sent = result("recent", "Repositioned the chart")
  const context = runTurnContext(history, sent, 0, run)
  const changed: Run = { ...run, rows: run.rows.map((row) => ({ ...row, state: "done" })) }
  const next = runTurnContext(history, sent, 0, changed)
  expect(context?.messages).toEqual([...history, sent])
  expect(context?.runContext.outline).toBe(next?.runContext.outline)
  expect(context?.runContext.progress).not.toBe(next?.runContext.progress)
  expect(readTurn({ deck: "deckone", ...context }).ok).toBe(true)
})

it("opens a later Run request with its attachments and selection but not the answers to the last exchange", () => {
  const source = {
    type: "document",
    title: "Revenue.csv",
    source: { type: "text", media_type: "text/plain", data: "Region,Revenue\nUS,125" },
  } as const
  const target = {
    type: "text",
    text: 'Selected edit target (stable IDs): {"slides":["s:256"],"layers":[]}',
  } as const
  const instruction = { type: "text", text: "Build the review from these figures." } as const
  const opening: ModelMessage = {
    role: "user",
    content: [{ type: "tool_result", tool_use_id: "earlier", content: "Read" }, source, target, instruction],
  }
  const history = [first, reply("earlier"), opening, reply("current")]
  const context = runTurnContext(history, result("current", "Checked"), 2, run)
  expect(context?.messages[0]).toEqual({ role: "user", content: [source, target, instruction] })
  expect(readTurn({ deck: "deckone", ...context }).ok).toBe(true)
})

it("carries a person's answer to Aira's question through later Run turns", () => {
  const question = reply("audience", "airdesign_ask", {
    question: "Who will see the deck?",
    options: ["Board", "Product"],
  })
  const history = [first, question, result("audience", "Board and finance"), reply("current")]
  const context = runTurnContext(history, result("current", "Checked"), 0, run)
  expect(context?.messages.slice(1, 3)).toEqual([question, result("audience", "Board and finance")])
  expect(readTurn({ deck: "deckone", ...context }).ok).toBe(true)
})
