import {
  airaBodyCap,
  airaMessageCap,
  airaWordBytes,
  readTurn,
  screenshotsIn,
  type ModelMessage,
  type ResultBlock,
  type Run,
} from "@airdesign/catalog"
import { expect, it } from "vitest"
import { conversationContext } from "./aira-context"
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
    const messages = context?.messages ?? []
    expect(callsOf(messages)).toEqual(callsOf(history))
    expect(answersOf(messages)).toEqual(answersOf([...history, sent]))
    expect(readTurn({ deck: "deckone", messages }).ok).toBe(true)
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
  const context = conversationContext(
    [opening, styleReply, styleResult, planReply],
    {
      role: "user",
      content: [planAnswer],
    },
    0,
    recordedRun,
  )
  expect(context?.messages.slice(0, -1)).toEqual([opening, styleReply, styleResult, planReply])
  expect(context?.messages.at(-1)).toMatchObject({ role: "user", content: [planAnswer, { type: "text" }] })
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
  const context = conversationContext(history, result("guide_119", guide), 0, run)
  const messages = context?.messages ?? []
  expect(messages.length).toBeLessThanOrEqual(airaMessageCap)
  expect(airaWordBytes(messages)).toBeLessThanOrEqual(airaBodyCap)
  expect(messages[0]).toEqual(first)
  expect(messages.slice(1, 3)).toEqual([
    reply("style", "airdesign_get_style", { name: "editorial" }),
    result("style", style),
  ])
  expect(callsOf(messages)).toContain("plan_119")
  expect(answersOf(messages)).toContain(guide)
  expect(readTurn({ deck: "deckone", messages: context?.messages }).ok).toBe(true)
})

const shown = (id: string, count: number): ModelMessage => ({
  role: "user",
  content: [
    {
      type: "tool_result",
      tool_use_id: id,
      content: [{ type: "text", text: "Drawn" }, ...Array.from({ length: count }, () => image("abcd"))],
    },
  ],
})
const noteOf = (message: ModelMessage | undefined) => {
  const last = typeof message?.content === "string" ? undefined : message?.content.at(-1)
  return last?.type === "text" ? last.text : ""
}

it("adds a Run's outline and progress after the newest answers and leaves everything before them as it was", () => {
  const history = [first, reply("old"), result("old", "Old result"), reply("recent")]
  const sent = shown("recent", 2)
  const context = conversationContext(history, sent, 0, run)
  expect(context?.messages.slice(0, -1)).toEqual(history)
  const note = noteOf(context?.messages.at(-1))
  for (const words of ["Fund onboarding", "Renewal cohort", "s:257", "Title overlaps chart", "Failed attempts"])
    expect(note).toContain(words)
  expect(note).toMatch(/Do not repeat or answer this note\. Carry on with the request/u)
  expect(readTurn({ deck: "deckone", messages: context?.messages }).ok).toBe(true)
})

it("says only what changed since the last note: nothing, the progress, or a revised outline", () => {
  const opened = conversationContext([first, reply("a")], result("a", "Read"), 0, run)
  const after = [...(opened?.messages ?? []), reply("b")]
  const same = conversationContext(after, result("b", "Read"), 0, run)
  expect(same?.messages).toEqual([...after, result("b", "Read")])
  const done: Run = { ...run, rows: run.rows.map((row) => ({ ...row, state: "done" })) }
  const moved = noteOf(conversationContext(after, result("b", "Read"), 0, done)?.messages.at(-1))
  expect(moved).toContain("Run progress")
  expect(moved).not.toContain("Slide outline")
  const revised: Run = { ...run, rows: run.rows.map((row) => ({ ...row, title: `${row.title} again` })) }
  expect(noteOf(conversationContext(after, result("b", "Read"), 0, revised)?.messages.at(-1))).toContain(
    "Retention rose again",
  )
})

it("swaps every earlier screenshot for words in one cut once a chat would hold too many, then grows again", () => {
  const full = [first, reply("a"), shown("a", 10), reply("b"), shown("b", 10), reply("c")]
  const cut = conversationContext(full, shown("c", 1), 0, undefined)
  expect(screenshotsIn(cut?.messages ?? [])).toHaveLength(1)
  expect(cut?.messages.at(-1)).toEqual(shown("c", 1))
  const next = conversationContext([...(cut?.messages ?? []), reply("d")], shown("d", 10), 0, undefined)
  expect(screenshotsIn(next?.messages ?? [])).toHaveLength(11)
  expect(next?.messages.slice(0, -2)).toEqual(cut?.messages)
})

it("trims a chat past its size once to half, so the next replies only add to it", () => {
  const long = (at: number) => [reply(`r${String(at)}`), result(`r${String(at)}`, "x".repeat(9_000))]
  const history = [first, ...Array.from({ length: 90 }, (_, at) => long(at)).flat(), reply("end")]
  const cut = conversationContext(history, result("end", "Read"), 0, undefined)
  const messages = cut?.messages ?? []
  expect(airaWordBytes(messages)).toBeLessThanOrEqual(airaBodyCap / 2)
  const next = conversationContext(
    [...messages, reply("next")],
    result("next", "x".repeat(9_000)),
    cut?.requestAt ?? 0,
    undefined,
  )
  expect(next?.messages.slice(0, -2)).toEqual(messages)
})

it("keeps a request's attachments and selection where the person sent them while a Run goes on", () => {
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
  const context = conversationContext(history, result("current", "Checked"), 2, run)
  expect(context?.messages.slice(0, -1)).toEqual(history)
  expect(readTurn({ deck: "deckone", messages: context?.messages }).ok).toBe(true)
})

it("carries a person's answer to Aira's question through later Run turns", () => {
  const question = reply("audience", "airdesign_ask", {
    question: "Who will see the deck?",
    options: ["Board", "Product"],
  })
  const history = [first, question, result("audience", "Board and finance"), reply("current")]
  const context = conversationContext(history, result("current", "Checked"), 0, run)
  expect(context?.messages.slice(1, 3)).toEqual([question, result("audience", "Board and finance")])
  expect(readTurn({ deck: "deckone", messages: context?.messages }).ok).toBe(true)
})
