import { expect, it } from "vitest"
import { connectChatHost, type HostLine } from "./chat-host"

type Sent = { readonly id?: number; readonly method?: string; readonly params?: unknown }

const unanswered = Symbol("unanswered")

function fakeHost(answer: (sent: Sent) => unknown) {
  const sent: Sent[] = []
  let heard: (message: never) => void = () => undefined
  const line: HostLine = {
    post: (message) => {
      const each = message as Sent
      sent.push(each)
      const result = each.id === undefined ? unanswered : answer(each)
      if (result !== unanswered) queueMicrotask(() => heard({ jsonrpc: "2.0", id: each.id, result } as never))
    },
    listen: (listener) => {
      heard = listener as never
      return () => undefined
    },
  }
  return { line, sent }
}

it("says a message only in a chat that takes messages, and tells whether the chat took it", async () => {
  const silent = await connectChatHost(fakeHost(() => ({ hostCapabilities: { openLinks: {} } })).line)
  expect(silent.say).toBeUndefined()
  let answer: unknown = {}
  const host = fakeHost(({ method }) =>
    method === "ui/initialize" ? { hostCapabilities: { message: { text: {} } } } : answer,
  )
  const chat = await connectChatHost(host.line)
  await expect(chat.say?.("Shorter")).resolves.toBe(true)
  expect(host.sent.at(-1)).toMatchObject({
    method: "ui/message",
    params: { role: "user", content: [{ type: "text", text: "Shorter" }] },
  })
  answer = { isError: true }
  await expect(chat.say?.("Shorter")).resolves.toBe(false)
})

it("counts a message as not taken when the view closes before the chat answers", async () => {
  const host = fakeHost(({ method }) =>
    method === "ui/initialize" ? { hostCapabilities: { message: {} } } : unanswered,
  )
  const closing = new AbortController()
  const chat = await connectChatHost(host.line, closing.signal)
  const taken = chat.say?.("Shorter")
  closing.abort()
  await expect(taken).resolves.toBe(false)
})
