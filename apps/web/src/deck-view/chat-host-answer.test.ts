import { expect, it } from "vitest"
import { connectChatHost, modelContextOf, type HostLine } from "./chat-host"

type Sent = { readonly jsonrpc: "2.0"; readonly id?: number; readonly method?: string; readonly params?: unknown }

function fakeHost(answer: (sent: Sent) => unknown) {
  const sent: Sent[] = []
  let heard: (message: never) => void = () => undefined
  const line: HostLine = {
    post: (message) => {
      const each = message as Sent
      sent.push(each)
      const result = each.id !== undefined && each.method !== undefined ? answer(each) : undefined
      if (result !== undefined) queueMicrotask(() => heard({ jsonrpc: "2.0", id: each.id, result } as never))
    },
    listen: (listener) => {
      heard = listener as never
      return () => undefined
    },
  }
  const tell = (method: string, params: unknown, id?: number) =>
    heard({ jsonrpc: "2.0", method, params, ...(id === undefined ? {} : { id }) } as never)
  return { line, sent, tell }
}

it("reads the deck and its revision from the answer's text when the chat leaves out the structured answer", async () => {
  const host = fakeHost(() => ({}))
  const chat = await connectChatHost(host.line)
  host.tell("ui/notifications/tool-input", { arguments: { deck: "d1", runId: "r1" } })
  host.tell("ui/notifications/tool-result", {
    content: [{ type: "text", text: JSON.stringify({ ok: true, deck: "d1", rev: 7, runId: "r1" }) }],
  })
  expect(chat.state().shown).toEqual({ deck: "d1", rev: 7 })
  host.tell("ui/notifications/tool-result", { content: [{ type: "text", text: "The run has stopped." }] })
  expect(chat.state().shown).toEqual({ deck: "d1" })
})

it("takes back what it told the model, and tells nothing when there is nothing to take back", async () => {
  const host = fakeHost(() => ({ hostCapabilities: { updateModelContext: {} } }))
  const chat = await connectChatHost(host.line)
  const viewed = { deck: "d1", slide: "s1", slideNumber: 1, selected: ["n1"] }
  chat.tellModel?.(null)
  chat.tellModel?.(viewed)
  chat.tellModel?.(null)
  chat.tellModel?.(viewed)
  expect(host.sent.filter((each) => each.method === "ui/update-model-context").map((each) => each.params)).toEqual([
    modelContextOf(viewed),
    { content: [], structuredContent: {} },
    modelContextOf(viewed),
  ])
})
