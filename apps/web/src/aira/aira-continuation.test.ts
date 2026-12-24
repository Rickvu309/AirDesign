import { airaBodyCap, airaMessageCap, airaRoutes, airaWordBytes, readTurn, type ReplyBlock } from "@airdesign/catalog"
import { describe, expect, it, vi } from "vitest"
import { airaCopy, airaFileCopy } from "@/copy/aira-copy"
import { airaChat, askAira, retryAira } from "./aira-loop"
import {
  asking,
  call,
  deck,
  edit,
  editCall,
  edited,
  ended,
  read,
  said,
  scripted,
  stop,
  usage,
} from "./testing/aira-loop-script"

describe("long Aira requests", () => {
  it("continues a cut reply through its finished tool calls and accepts the next complete reply", async () => {
    const link = scripted(
      [{ lines: [{ ...ended([editCall]), stop: "max_tokens" }] }, { lines: [ended([{ type: "text", text: "Done" }])] }],
      [edited],
    )
    const { done, shown } = await asking(airaChat(deck), "Retitle", link)
    expect(link.toolsSent()).toEqual([edit, stop])
    expect(link.turnsSent()[1]?.at(-1)).toMatchObject({
      content: [
        { type: "tool_result", tool_use_id: "call_1" },
        { type: "text", text: expect.stringMatching(/continue/iu) },
      ],
    })
    expect(shown.slice(0, -1).map((chat) => chat.exchanges[0]?.end)).not.toContain("done")
    expect(done.exchanges[0]?.end).toBe("done")
  })

  it("ends as cut off after a continued cut adds nothing, even when the tool input cap leaves no reply blocks", async () => {
    const cut = { lines: [{ ...ended([]), stop: "max_tokens" }] }
    const link = scripted([cut, cut, { lines: [ended([{ type: "text", text: "Done" }])] }], [])
    const { done, shown } = await asking(airaChat(deck), "Retitle", link)
    expect(done.exchanges[0]?.end).toBe("cut-off")
    expect(shown.map((chat) => chat.exchanges[0]?.end)).not.toContain("done")
    expect(link.turnsSent()).toHaveLength(2)
    for (const messages of link.turnsSent()) expect(readTurn({ deck, messages }).ok).toBe(true)
    const retried = await retryAira(done, {
      product: "deck",
      fetch: link.send,
      signal: new AbortController().signal,
      show: () => {},
    })
    expect(retried.exchanges[0]?.end).toBe("done")
    expect(link.turnsSent()[2]?.at(-1)).toMatchObject({ role: "user", content: expect.stringMatching(/continue/iu) })
    expect(link.toolsSent()).toEqual([])
  })

  it("says Aira declined, takes back the half reply and keeps the chat open for the next request", async () => {
    const declined = { lines: [said("First I will"), { ...ended([]), stop: "refusal" }] }
    const link = scripted([declined, { lines: [ended([{ type: "text", text: "Done" }])] }], [])
    const { done } = await asking(airaChat(deck), "Write about toxins", link)
    expect(done.exchanges[0]).toMatchObject({ end: "done", steps: [{ kind: "text", text: airaCopy.declined }] })
    const next = await asking(done, "Then write about bees", link)
    expect(next.done.exchanges[1]?.end).toBe("done")
    for (const messages of link.turnsSent()) expect(readTurn({ deck, messages }).ok).toBe(true)
  })

  it.each([
    ["nothing", []],
    ["only thinking", [{ type: "thinking", thinking: "", signature: "signed" }]],
  ] satisfies [string, ReplyBlock[]][])(
    "says so and keeps the chat open when Aira answers a tool result with %s",
    async (_, blocks) => {
      const link = scripted(
        [
          { lines: [ended([editCall])] },
          { lines: [ended(blocks)] },
          { lines: [ended([{ type: "text", text: "Done" }])] },
        ],
        [edited],
      )
      const { done } = await asking(airaChat(deck), "Retitle", link)
      expect(done.exchanges[0]).toMatchObject({ end: "done", runs: ["run-1"] })
      expect(done.exchanges[0]?.steps.at(-1)).toEqual({ kind: "text", text: airaFileCopy.deck.noReply })
      const next = await asking(done, "Now the next slide", link)
      expect(next.done.exchanges[1]?.end).toBe("done")
      for (const messages of link.turnsSent()) expect(readTurn({ deck, messages }).ok).toBe(true)
    },
  )

  it("keeps continuing a cut reply while each cut adds to the answer", async () => {
    const cut = { lines: [{ ...ended([{ type: "text", text: "Still working" }]), stop: "max_tokens" }] }
    const link = scripted([cut, cut, cut, cut, cut, { lines: [ended([{ type: "text", text: "Done" }])] }], [])
    const { done } = await asking(airaChat(deck), "Write the presenter notes", link)
    expect(done.exchanges[0]?.end).toBe("done")
    expect(link.turnsSent()).toHaveLength(6)
  })

  it("continues cut replies on both sides of a complete tool turn", async () => {
    const cut = { lines: [{ ...ended([{ type: "text", text: "Still working" }]), stop: "max_tokens" }] }
    const link = scripted(
      [cut, cut, { lines: [ended([editCall])] }, cut, cut, { lines: [ended([{ type: "text", text: "Done" }])] }],
      [edited],
    )
    const { done } = await asking(airaChat(deck), "Retitle", link)
    expect(done.exchanges[0]).toMatchObject({ end: "done", runs: ["run-1"] })
    expect(link.turnsSent()).toHaveLength(6)
    expect(link.toolsSent()).toEqual([edit, stop])
  })

  it.each([
    { name: "a stream that ends early", turn: { lines: [said("Working on it")] } },
    { name: "a dropped stream", turn: { lines: [said("Working on it")], then: "drop" as const } },
    { name: "a call the server dropped", turn: { lines: [{ type: "end", ok: false, refusal: "dropped", usage }] } },
    {
      name: "a model call that never started",
      turn: { lines: [{ type: "end", ok: false, refusal: "unavailable", usage }] },
    },
  ])("re-sends the same request after $name and shows only the reply that came through", async ({ turn }) => {
    vi.useFakeTimers()
    try {
      const link = scripted(
        [{ lines: [ended([editCall])] }, turn, { lines: [said("Done"), ended([{ type: "text", text: "Done" }])] }],
        [edited],
      )
      const pending = asking(airaChat(deck), "Retitle", link)
      await vi.advanceTimersByTimeAsync(1_999)
      expect(link.turnsSent()).toHaveLength(2)
      await vi.advanceTimersByTimeAsync(1)
      const { done } = await pending
      expect(link.turnsSent()).toHaveLength(3)
      expect(link.turnsSent()[2]).toEqual(link.turnsSent()[1])
      expect(link.toolsSent()).toEqual([edit, stop])
      expect(done.exchanges[0]).toMatchObject({
        end: "done",
        steps: [
          { kind: "tool", id: "call_1", state: "done" },
          { kind: "text", text: "Done" },
        ],
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it("keeps retrying while the server still holds the dropped call open", async () => {
    vi.useFakeTimers()
    try {
      const link = scripted(
        [
          { lines: [said("Half")] },
          { status: 409, body: { refusal: "open", usage } },
          { lines: [said("Done"), ended([{ type: "text", text: "Done" }])] },
        ],
        [],
      )
      const pending = asking(airaChat(deck), "Retitle", link)
      await vi.advanceTimersByTimeAsync(7_000)
      const { done } = await pending
      expect(link.turnsSent()).toHaveLength(3)
      expect(done.exchanges[0]).toMatchObject({ end: "done", steps: [{ kind: "text", text: "Done" }] })
    } finally {
      vi.useRealTimers()
    }
  })

  it("ends as connection lost after three retries spaced 2, 5 and 10 seconds apart", async () => {
    vi.useFakeTimers()
    try {
      const drop = { lines: [said("Half")] }
      const link = scripted([drop, drop, drop, drop, { lines: [ended([{ type: "text", text: "Done" }])] }], [])
      const pending = asking(airaChat(deck), "Retitle", link)
      for (const [wait, sent] of [
        [0, 1],
        [2_000, 2],
        [5_000, 3],
        [10_000, 4],
      ] as const) {
        await vi.advanceTimersByTimeAsync(wait)
        expect(link.turnsSent()).toHaveLength(sent)
      }
      const { done } = await pending
      expect(done.exchanges[0]).toMatchObject({ end: "connection-lost", steps: [{ kind: "text", text: "Half" }] })
      expect(link.turnsSent()).toHaveLength(4)
    } finally {
      vi.useRealTimers()
    }
  })

  it("stops while waiting to re-send a dropped request", async () => {
    vi.useFakeTimers()
    try {
      const link = scripted([{ lines: [said("Half")], then: "drop" }], [])
      const controller = new AbortController()
      const pending = askAira(airaChat(deck), "Retitle", {
        product: "deck",
        signal: controller.signal,
        fetch: link.send,
        show: () => {},
      })
      await vi.advanceTimersByTimeAsync(1)
      controller.abort()
      const done = await pending
      expect(done.exchanges[0]?.end).toBe("stopped")
      expect(link.turnsSent()).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([
    { turn: { lines: [{ type: "end", ok: false, refusal: "overloaded", usage }] }, end: "overloaded" },
    { turn: { status: 502, body: {} }, end: "failed" },
    { turn: { status: 409, body: { refusal: "open", usage } }, end: "turn-open" },
    { turn: { status: 402, body: { refusal: "allowance", usage } }, end: "out-of-usage" },
  ])("ends a refused or interrupted turn as $end", async ({ turn, end }) => {
    const link = scripted([turn], [])
    const { done } = await asking(airaChat(deck), "Retitle", link)
    expect(done.exchanges[0]?.end).toBe(end)
    expect(link.toolsSent()).toEqual([])
  })

  it.each([
    { count: 105, result: "A slide read" },
    { count: 30, result: "🟢".repeat(2_500) },
  ])("keeps the request, its plan and recent tool calls after $count calls", async ({ count, result }) => {
    const calls = Array.from({ length: count }, (_, index) => call(`call_${String(index)}`, read, { deck }))
    const plan = call("plan", "airdesign_plan", {
      brief: { audience: "Board", answer: "Show consistent figures", style: "Quiet" },
      rows: [{ key: "s1", job: "results", title: "The results use consistent units" }],
    })
    const link = scripted(
      [
        { lines: [ended([plan])] },
        ...calls.map((each) => ({ lines: [ended([each])] })),
        { lines: [ended([{ type: "text", text: "Done" }])] },
      ],
      calls.map(() => ({ text: result })),
    )
    const request = "Review every slide and fix inconsistent units"
    const { done } = await asking(airaChat(deck), request, link)
    expect(done.exchanges[0]?.end).toBe("done")
    expect(link.toolsSent()).toHaveLength(count)
    const turns = link.sent.filter((sent) => sent.path === airaRoutes.turn.path)
    for (const turn of turns) {
      const parsed = readTurn(turn.body)
      expect(parsed.ok).toBe(true)
      if (parsed.ok) expect(airaWordBytes(parsed.messages)).toBeLessThanOrEqual(airaBodyCap)
    }
    const last = link.turnsSent().at(-1)
    expect(last?.[0]).toMatchObject({ role: "user", content: expect.stringContaining(request) })
    expect(last?.length).toBeLessThanOrEqual(airaMessageCap)
    expect(last?.slice(1, 3)).toMatchObject([
      { role: "assistant", content: [{ id: "plan" }] },
      { role: "user", content: [{ tool_use_id: "plan" }, { text: expect.stringContaining("Slide outline") }] },
    ])
    expect(JSON.stringify(last)).toContain("Slide outline")
    expect(JSON.stringify(last)).toContain("Unlisted rows are planned")
    expect(link.turnsSent().at(-1)?.at(-1)).toMatchObject({
      content: [{ tool_use_id: `call_${String(count - 1)}`, content: result }],
    })
  })

  it("carries a correction forward with an ask that already fills its text limit", async () => {
    const asked = "Fix the labels. ".padEnd(8_000, "x")
    const correction = "Only edit slide 3."
    const calls = Array.from({ length: 15 }, (_, index) => call(`call_${String(index)}`, read, { deck }))
    const link = scripted(
      [...calls.map((each) => ({ lines: [ended([each])] })), { lines: [ended([{ type: "text", text: "Done" }])] }],
      calls.map(() => ({ text: "x".repeat(30_000) })),
    )
    const added = [correction]
    await asking(airaChat(deck), asked, link, {
      added: () => {
        const text = added.shift()
        return text === undefined ? undefined : { text }
      },
    })
    const last = link.turnsSent().at(-1)
    expect(last?.[0]).toEqual({ role: "user", content: asked })
    expect(last).toContainEqual({
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "call_0", content: expect.any(String) },
        { type: "text", text: correction },
      ],
    })
  })

  it("keeps a new request after the previous reply when trimming an older conversation", async () => {
    const largeRead = call("large", read, { deck })
    const link = scripted(
      [
        { lines: [ended([largeRead])] },
        { lines: [ended([{ type: "text", text: "Those figures are consistent." }])] },
        { lines: [ended([{ type: "text", text: "Done" }])] },
      ],
      [{ text: "x".repeat(262_000) }],
    )
    const { done } = await asking(airaChat(deck), "Check the figures", link)
    const next = "Rename the title to last quarter’s results and include " + "revenue".repeat(50)
    await asking(done, next, link)
    const messages = link.turnsSent().at(-1)
    expect(messages?.[0]).toEqual({ role: "user", content: "Check the figures" })
    expect(messages?.slice(-2)).toEqual([
      { role: "assistant", content: [{ type: "text", text: "Those figures are consistent." }] },
      { role: "user", content: next },
    ])
  })

  it("fits an oversized result without replacing the other answer in the batch", async () => {
    const large = call("large", read, { deck })
    const link = scripted(
      [{ lines: [ended([large, editCall])] }, { lines: [ended([{ type: "text", text: "Done" }])] }],
      [{ text: "x".repeat(airaBodyCap) }, edited],
    )
    await asking(airaChat(deck), "Retitle", link)
    expect(link.turnsSent()[1]?.at(-1)).toEqual({
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "large", content: expect.stringContaining("too large") },
        { type: "tool_result", tool_use_id: "call_1", content: JSON.stringify(edited.structuredContent) },
      ],
    })
  })

  it("waits for the turn limit to reset and sends the same tool result without repeating the edit", async () => {
    vi.useFakeTimers()
    try {
      const link = scripted(
        [
          { lines: [ended([editCall])] },
          { status: 429, body: { refusal: "rate" }, headers: { "retry-after": "2" } },
          { lines: [ended([{ type: "text", text: "Done" }])] },
        ],
        [edited],
      )
      const pending = asking(airaChat(deck), "Retitle", link)
      await vi.advanceTimersByTimeAsync(1_999)
      expect(link.turnsSent()).toHaveLength(2)
      await vi.advanceTimersByTimeAsync(1)
      const { done } = await pending
      expect(link.turnsSent()).toHaveLength(3)
      expect(link.turnsSent()[2]).toEqual(link.turnsSent()[1])
      expect(link.toolsSent()).toEqual([edit, stop])
      expect(done.exchanges[0]).toMatchObject({ end: "done", runs: ["run-1"] })
    } finally {
      vi.useRealTimers()
    }
  })

  it("stops during a rate-limit wait and closes the edits already made", async () => {
    const link = scripted(
      [{ lines: [ended([editCall])] }, { status: 429, body: { refusal: "rate" }, headers: { "retry-after": "300" } }],
      [edited],
    )
    vi.useFakeTimers()
    try {
      const controller = new AbortController()
      const pending = askAira(airaChat(deck), "Retitle", {
        product: "deck",
        signal: controller.signal,
        fetch: link.send,
        show: () => undefined,
      })
      await vi.advanceTimersByTimeAsync(1)
      expect(link.turnsSent()).toHaveLength(2)
      controller.abort()
      const done = await pending
      expect(done.exchanges[0]).toMatchObject({ end: "stopped", runs: ["run-1"] })
    } finally {
      vi.useRealTimers()
    }
    expect(link.toolsSent()).toEqual([edit, stop])
    expect(link.turnsSent()).toHaveLength(2)
  })

  it("starts a new request after a long chat full of earlier instructions", async () => {
    const words = "🔵".repeat(4_000)
    const turns = Array.from({ length: 13 }, () => ({ lines: [ended([{ type: "text", text: words }])] }))
    const link = scripted(turns, [])
    let chat = airaChat(deck)
    for (let index = 0; index < turns.length; index += 1) {
      const ask = `${String(index)} ${words.slice(2)}`
      chat = (await asking(chat, ask, link)).done
      expect(chat.exchanges.at(-1)?.end).toBe("done")
      expect(link.turnsSent().at(-1)?.at(-1)).toEqual({ role: "user", content: ask })
    }
    expect(link.turnsSent()).toHaveLength(13)
  })
})
