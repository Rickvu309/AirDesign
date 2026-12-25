import type { ModelMessage } from "@airdesign/catalog"
import { describe, expect, it, vi } from "vitest"
import { airaChat, type AiraChat, type AiraExchange } from "@/aira/aira-loop"
import {
  chatBytes,
  chatTitle,
  chatsKept,
  droppedChats,
  leftOut,
  newestOfEach,
  readSavedChat,
  restoredChat,
  saveStep,
  savedChat,
  type SavedChat,
} from "@/aira/aira-history"

const deck = "historydeck"
const edit = "airdesign_execute"
const asked = "Make the title shorter"

function sizeOf(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length
}

function doneChat(): AiraChat {
  const exchange: AiraExchange = {
    asked,
    steps: [
      { kind: "tool", id: "t1", name: edit, state: "done" },
      { kind: "text", text: "The title is shorter." },
    ],
    end: "done",
    runs: ["run1"],
  }
  const history: ModelMessage[] = [
    { role: "user", content: asked },
    { role: "assistant", content: [{ type: "tool_use", id: "t1", name: edit, input: { deck } }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "Edited." }] },
    { role: "assistant", content: [{ type: "text", text: "The title is shorter." }] },
  ]
  return { ...airaChat(deck), history, exchanges: [exchange] }
}

function saved(chat: AiraChat, id = "c1", updated = 2_000): SavedChat {
  return savedChat(chat, { id, started: 1_000, updated })
}

describe("a chat's title", () => {
  it.each([
    ["Fix the typos on every slide", "Fix the typos on every slide"],
    [
      "Make an 8-slide investor update from my notes. Calm, data first.",
      "Make an 8-slide investor update from my notes",
    ],
    [
      "Make the Q3 investor update lead with the number. Keep it calm.",
      "Make the Q3 investor update lead with the number",
    ],
    ["Q3 investor update, please!", "Q3 investor update, please"],
    ["What's 3.5 times 2? Then put it on slide one.", "What's 3.5 times 2"],
    ["  Line one  \nline two", "Line one"],
    ["Shorten   every\ttitle.", "Shorten every title"],
    ["a".repeat(300), "a".repeat(120)],
    [`${"word ".repeat(40)}end`, "word ".repeat(24).trim()],
    ["...", "..."],
  ])("of %j is %j", (ask, title) => {
    expect(chatTitle(ask)).toBe(title)
  })
})

describe("a saved chat", () => {
  it("reopens source chips and fits a chat without retaining the files' contents", () => {
    const chat = doneChat()
    const files = [{ name: "Board brief.txt", bytes: 90_000, kind: "document" as const }]
    const data = "Private board figures. ".repeat(4_000)
    const source: ModelMessage = {
      role: "user",
      content: [
        {
          type: "document",
          title: "Board brief.txt",
          source: { type: "text", media_type: "text/plain", data },
        },
        { type: "text", text: asked },
      ],
    }
    const first = chat.exchanges[0]!
    const snapshot = saved({ ...chat, exchanges: [{ ...first, files }], history: [source, ...chat.history.slice(1)] })
    expect(sizeOf(snapshot)).toBeLessThan(chatBytes)
    expect(JSON.stringify(snapshot)).not.toContain("Private board figures.")
    const read = readSavedChat(JSON.parse(JSON.stringify(snapshot)), deck)
    expect(read?.exchanges[0]?.files).toEqual(files)
    expect(read?.history[0]?.content).toEqual(expect.stringContaining(asked))
  })

  it("restores a Run with its checked and unfinished rows after an interrupted request", () => {
    const chat = doneChat()
    const run = {
      brief: { audience: "Board", answer: "Renewals led growth", style: "Quiet", sources: "Q3 figures" },
      rows: [
        {
          key: "s1",
          job: "opening",
          title: "Renewals led growth",
          slide: "s:1",
          state: "done",
          attempts: 1,
          looked: true,
          problems: [],
        },
        {
          key: "s2",
          job: "forecast",
          title: "Margins recover next quarter",
          state: "left",
          attempts: 0,
          looked: false,
          reason: "No forecast",
        },
        {
          key: "s3",
          job: "risks",
          title: "Churn remains a risk",
          slide: "s:3",
          state: "checking",
          attempts: 1,
          looked: true,
          problems: ["Move the title onto the slide."],
        },
      ],
    } as const
    const exchange = { ...chat.exchanges[0], asked, steps: [], runs: [], end: "working" as const, run }
    const read = readSavedChat(JSON.parse(JSON.stringify(saved({ ...chat, exchanges: [exchange] }))), deck)
    expect(read && restoredChat(read).exchanges[0]).toMatchObject({ run, end: "stopped" })
    const unplanned = readSavedChat(
      JSON.parse(JSON.stringify(saved({ ...chat, exchanges: [{ ...exchange, unplanned: true }] }))),
      deck,
    )
    expect(unplanned?.exchanges[0]).toMatchObject({ run, unplanned: true })
  })

  it("reads a chat saved with a slide review step and keeps every other step", () => {
    const chat = doneChat()
    const stored = JSON.parse(JSON.stringify(saved(chat))) as { exchanges: { steps: unknown[] }[] }
    stored.exchanges[0]?.steps.push({ kind: "review", state: "done", fixes: 1 })
    expect(readSavedChat(stored, deck)?.exchanges[0]?.steps).toEqual(chat.exchanges[0]?.steps)
  })

  it("keeps which other files a request worked on", () => {
    const chat = doneChat()
    const others = [
      { deck: "story", run: "run2", rev: 3 },
      { deck: "feed", run: "run3", rev: 4, closed: true as const },
    ]
    const exchanges = chat.exchanges.map((exchange) => ({ ...exchange, others }))
    const kept = readSavedChat(JSON.parse(JSON.stringify(saved({ ...chat, exchanges }))), deck)
    expect(kept?.exchanges[0]?.others).toEqual(others)
  })

  it("keeps the first ask whole, the title from it, the steps, the runs, and no usage", () => {
    const kept = saved({ ...doneChat(), usage: { used: 1, allowed: 2, resets: "2026-11-16T00:00:00.000Z" } })
    expect(kept).toMatchObject({ id: "c1", deck, title: asked, asked, started: 1_000, updated: 2_000 })
    expect(kept.exchanges[0]?.runs).toEqual(["run1"])
    expect(kept).not.toHaveProperty("usage")
    expect(readSavedChat(JSON.parse(JSON.stringify(kept)), deck)).toEqual(kept)
  })

  it("reopens a completed long chat with the original request and its closing reply", () => {
    const chat = doneChat()
    const history: ModelMessage[] = [{ role: "user", content: asked }]
    for (let index = 0; index < 99; index += 1) {
      const id = `call_${String(index)}`
      history.push(
        { role: "assistant", content: [{ type: "tool_use", id, name: edit, input: { deck } }] },
        { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "Edited." }] },
      )
    }
    const closing: ModelMessage = {
      role: "assistant",
      content: [{ type: "text", text: "Every label now uses the same units." }],
    }
    const restored = readSavedChat(saved({ ...chat, history: [...history, closing] }), deck)
    expect(restored?.history[0]).toEqual(history[0])
    expect(restored?.history.at(-1)).toEqual(closing)
    expect(restored?.exchanges[0]?.runs).toEqual(["run1"])
  })

  it("keeps recent model context when the model and visible chat together exceed storage", () => {
    const text = "Aira inspected another section. ".repeat(120)
    const chat = doneChat()
    const first = chat.exchanges[0]!
    const message = { type: "text", text } as const
    const history: ModelMessage[] = [{ role: "user", content: asked }]
    const steps: AiraExchange["steps"] = Array.from({ length: 36 }, () => ({ kind: "text", text }))
    for (let index = 0; index < 36; index += 1) {
      const id = `read_${String(index)}`
      history.push(
        { role: "assistant", content: [message, { type: "tool_use", id, name: edit, input: { deck } }] },
        { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "Read." }] },
      )
    }
    const closing: ModelMessage = { role: "assistant", content: [{ type: "text", text: "Finished reviewing." }] }
    const kept = saved({ ...chat, history: [...history, closing], exchanges: [{ ...first, steps }] })
    const restored = readSavedChat(kept, deck)
    expect(sizeOf(kept)).toBeLessThanOrEqual(chatBytes)
    expect(restored?.history[0]).toEqual(history[0])
    expect(restored?.history.at(-1)).toEqual(closing)
    expect(restored?.exchanges[0]?.steps).toEqual(steps)
  })

  it("reopens the request when a pending tool result also has to fit storage", () => {
    const chat = doneChat()
    const first = chat.exchanges[0]!
    const steps: AiraExchange["steps"] = [{ kind: "text", text: "Read another section. ".repeat(7_200) }]
    const kept = saved({
      ...chat,
      history: chat.history.slice(0, 2),
      answers: [{ type: "tool_result", tool_use_id: "t1", content: "x".repeat(120_000) }],
      exchanges: [{ ...first, steps, end: "failed" }],
    })
    const restored = readSavedChat(kept, deck)
    expect(sizeOf(kept)).toBeLessThanOrEqual(chatBytes)
    expect(restored?.history).toEqual(chat.history.slice(0, 2))
    expect(restored?.answers).toEqual([
      { type: "tool_result", tool_use_id: "t1", content: expect.stringContaining("too large") },
    ])
  })

  it("keeps a failed Undo and its remaining runs when the saved chat is restored", () => {
    const chat = doneChat()
    const exchange: AiraExchange = { ...chat.exchanges[0]!, undoFailed: true, runs: ["remaining"] }
    const kept = saved({ ...chat, exchanges: [exchange] })
    const read = readSavedChat(JSON.parse(JSON.stringify(kept)), deck)
    expect(read?.exchanges).toEqual([exchange])
    expect(read && restoredChat(read).exchanges).toEqual([exchange])
  })

  it("keeps the layers an Undo left in place when the saved chat is restored", () => {
    const chat = doneChat()
    const exchange: AiraExchange = {
      ...chat.exchanges[0]!,
      end: "undone",
      kept: ["“Revenue”", "a group"],
      left: ["“Card”"],
    }
    const read = readSavedChat(JSON.parse(JSON.stringify(saved({ ...chat, exchanges: [exchange] }))), deck)
    expect(read?.exchanges).toEqual([exchange])
  })

  it("keeps why a step was refused and where the request was tried again", () => {
    const chat = doneChat()
    const exchange: AiraExchange = {
      asked,
      steps: [
        { kind: "tool", id: "t1", name: edit, state: "refused", refusal: "stale" },
        { kind: "retry" },
        { kind: "tool", id: "t2", name: edit, state: "done" },
      ],
      end: "done",
      runs: ["run1"],
    }
    const kept = saved({ ...chat, exchanges: [exchange] })
    expect(readSavedChat(JSON.parse(JSON.stringify(kept)), deck)?.exchanges).toEqual([exchange])
  })

  it("keeps a held question with the decks it names, and drops a list past its bound or on a question Aira asked", () => {
    const chat = doneChat()
    const asked5 = 'Copy words from 5 files into "Team update", which 3 other people can see?'
    const detail = `From ${'"Quarterly board pay review for the whole leadership team", which only you can see; '.repeat(3)}and 2 more.`
    const options = ["Copy words", "Don't copy"]
    const step = { kind: "question", id: "q1", question: { question: asked5, options }, answer: "Copy words" } as const
    const exchange: AiraExchange = { asked, steps: [{ ...step, held: true, detail }], end: "done", runs: [] }
    const kept = saved({ ...chat, exchanges: [exchange] })
    expect(readSavedChat(JSON.parse(JSON.stringify(kept)), deck)?.exchanges).toEqual([exchange])
    const read = (steps: AiraExchange["steps"]) =>
      readSavedChat(JSON.parse(JSON.stringify(saved({ ...chat, exchanges: [{ ...exchange, steps }] }))), deck)
        ?.exchanges[0]?.steps
    expect(read([{ ...step, held: true, detail: "x".repeat(601) }])).toEqual([{ ...step, held: true }])
    expect(read([{ ...step, detail }])).toEqual([step])
  })

  it("keeps the summary Aira gave a step and drops one that does not read", () => {
    const chat = doneChat()
    const exchange: AiraExchange = {
      asked,
      steps: [{ kind: "tool", id: "t1", name: edit, state: "done", summary: "Add the pricing slide" }],
      end: "done",
      runs: ["run1"],
    }
    const kept = JSON.parse(JSON.stringify(saved({ ...chat, exchanges: [exchange] }))) as SavedChat
    expect(readSavedChat(kept, deck)?.exchanges).toEqual([exchange])
    const blank = { ...kept, exchanges: [{ ...exchange, steps: [{ ...exchange.steps[0], summary: " " }] }] }
    expect(readSavedChat(blank, deck)?.exchanges[0]?.steps[0]).toEqual({
      kind: "tool",
      id: "t1",
      name: edit,
      state: "done",
    })
  })

  it("drops the word-hop marks a chat saved before the hop was removed", () => {
    const chat = doneChat()
    const exchange: AiraExchange = {
      asked,
      steps: [{ kind: "tool", id: "t1", name: edit, state: "done" }],
      end: "done",
      runs: ["run1"],
    }
    const kept = JSON.parse(JSON.stringify(saved({ ...chat, exchanges: [exchange] }))) as SavedChat
    const old = {
      ...kept,
      exchanges: [{ ...exchange, steps: [{ ...exchange.steps[0], named: ["n:4"], lone: ["n:4"], cleared: ["n:4"] }] }],
    }
    expect(readSavedChat(old, deck)?.exchanges[0]?.steps[0]).toEqual(exchange.steps[0])
  })

  it("reads the whole first sentence as the title of a chat saved with a shorter one", () => {
    const kept = saved(doneChat())
    const older = {
      ...JSON.parse(JSON.stringify(kept)),
      title: "Make the",
      asked: "Make the title shorter. Keep it calm.",
    }
    expect(readSavedChat(older, deck)?.title).toBe("Make the title shorter")
  })

  it("leaves out the oldest tool results first when the chat is over its bytes, and stays continuable", () => {
    const big = "x".repeat(chatBytes)
    const chat = doneChat()
    const history = chat.history.map((message, index): ModelMessage =>
      index === 2 ? { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: big }] } : message,
    )
    const kept = saved({ ...chat, history })
    expect(sizeOf(kept)).toBeLessThanOrEqual(chatBytes)
    expect(kept.history[2]?.content).toEqual([{ type: "tool_result", tool_use_id: "t1", content: leftOut }])
    expect(kept.exchanges).toEqual(chat.exchanges)
  })

  it("serializes a long chat over its bytes a bounded number of times, not once per message", () => {
    const result = "r".repeat(5_000)
    const history = Array.from({ length: 240 }, (_, index): ModelMessage =>
      index % 2 === 0
        ? { role: "assistant", content: [{ type: "text", text: `step ${String(index)}` }] }
        : { role: "user", content: [{ type: "tool_result", tool_use_id: `t${String(index)}`, content: result }] },
    )
    const chat = { ...doneChat(), history }
    const stringify = vi.spyOn(JSON, "stringify")
    try {
      const kept = saved(chat)
      const written = stringify.mock.results.reduce((sum, each) => sum + String(each.value).length, 0)
      expect(sizeOf(kept)).toBeLessThanOrEqual(chatBytes)
      expect(written).toBeLessThan(6 * sizeOf(chat))
    } finally {
      stringify.mockRestore()
    }
  })

  it("keeps the record without the model's messages when its words alone are over the bytes", () => {
    const words = "y".repeat(7_000)
    const exchanges = Array.from({ length: 40 }, (_, index) => ({
      asked: `${String(index)} ${words}`,
      steps: [{ kind: "text" as const, text: words }],
      end: "done" as const,
      runs: [],
    }))
    const history = exchanges.flatMap((exchange): ModelMessage[] => [
      { role: "user", content: exchange.asked },
      { role: "assistant", content: [{ type: "text", text: words }] },
    ])
    const kept = saved({ ...airaChat(deck), history, exchanges })
    expect(sizeOf(kept)).toBeLessThanOrEqual(chatBytes)
    expect(kept.history).toEqual([])
    expect(kept.exchanges.at(-1)).toEqual(exchanges.at(-1))
    expect(kept.exchanges.length).toBeLessThan(exchanges.length)
    expect(kept.asked).toBe(exchanges[0]?.asked)
  })

  it("reads nothing from a value that is not a saved chat of this deck, and drops model messages that do not read", () => {
    const kept = saved(doneChat())
    for (const bad of [
      null,
      "chat",
      { ...kept, deck: "otherdeck" },
      { ...kept, id: 4 },
      { ...kept, exchanges: [{}] },
    ]) {
      expect(readSavedChat(bad, deck)).toBeUndefined()
    }
    expect(readSavedChat({ ...kept, history: [{ role: "assistant", content: "x" }] }, deck)).toEqual({
      ...kept,
      history: [],
      answers: [],
    })
  })
})

describe("a restored chat", () => {
  it("shows a finished chat as it was, with its runs, and runs nothing", () => {
    const chat = doneChat()
    expect(restoredChat(saved(chat))).toEqual({ ...chat, usage: null })
  })

  it("ends a reply the tab closed in as stopped, and answers its open tool calls so the chat can go on", () => {
    const working: AiraChat = {
      ...airaChat(deck),
      history: [
        { role: "user", content: asked },
        {
          role: "assistant",
          content: [
            { type: "tool_use", id: "t1", name: edit, input: { deck } },
            { type: "tool_use", id: "t2", name: edit, input: { deck } },
          ],
        },
      ],
      answers: [{ type: "tool_result", tool_use_id: "t1", content: "Edited." }],
      exchanges: [
        {
          asked,
          steps: [
            { kind: "tool", id: "t1", name: edit, state: "done" },
            { kind: "tool", id: "t2", name: edit, state: "working" },
          ],
          end: "working",
          runs: ["run1"],
        },
      ],
    }
    const restored = restoredChat(saved(working))
    expect(restored.exchanges[0]?.end).toBe("stopped")
    expect(restored.exchanges[0]?.steps[1]).toMatchObject({ id: "t2", state: "stopped" })
    expect(restored.answers.map((answer) => answer.tool_use_id)).toEqual(["t1", "t2"])
    expect(restored.answers[1]).toMatchObject({ is_error: true })
  })
})

describe("the chats this device keeps for a deck", () => {
  it(`drops the oldest beyond ${String(chatsKept)}, never the open one`, () => {
    const list = Array.from({ length: chatsKept + 2 }, (_, index) => saved(doneChat(), `c${String(index)}`, index))
    expect(droppedChats(list, "c5")).toEqual(["c1", "c0"])
    expect(droppedChats(list, "c0")).toEqual(["c2", "c1"])
    expect(droppedChats(list.slice(0, chatsKept), "c0")).toEqual([])
  })

  it("keeps the newest copy of each chat when the page's shelf and the device store both hold it", () => {
    const stored = saved(doneChat(), "c1", 1)
    const shelved = saved(doneChat(), "c1", 2)
    const other = saved(doneChat(), "c2", 3)
    const older = saved(doneChat(), "c2", 0)
    expect(newestOfEach([stored, other, shelved, older])).toEqual([shelved, other])
  })
})

describe("saving a chat as it changes", () => {
  it("writes one at a time and then only the newest change of each chat, so a closed tab loses at most the write in flight", () => {
    const one = saved(doneChat(), "c1", 1)
    const two = saved(doneChat(), "c1", 2)
    const other = saved(doneChat(), "c2", 3)
    const three = saved(doneChat(), "c1", 4)
    let step = saveStep({ writing: false, next: [] }, { type: "changed", chat: one })
    expect(step.write).toBe(one)
    step = saveStep(step.queue, { type: "changed", chat: two })
    expect(step.write).toBeNull()
    step = saveStep(step.queue, { type: "changed", chat: other })
    step = saveStep(step.queue, { type: "changed", chat: three })
    expect(step.queue).toEqual({ writing: true, next: [other, three] })
    step = saveStep(step.queue, { type: "written" })
    expect(step.write).toBe(other)
    step = saveStep(step.queue, { type: "written" })
    expect(step.write).toBe(three)
    step = saveStep(step.queue, { type: "written" })
    expect(step).toEqual({ queue: { writing: false, next: [] }, write: null })
  })
})
