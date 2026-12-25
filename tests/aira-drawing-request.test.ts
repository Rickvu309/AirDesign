import { airaRoutes, requestAtHeader, type ModelMessage, type ReplyBlock } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { airaChat, askAira, retryAira, type AiraChat, type AskOptions } from "@/aira/aira-loop"
import { call, deck, ended, read, scripted } from "@/aira/testing/aira-loop-script"
import { drawsNow } from "../apps/api/src/aira/drawing-model.js"

const guide = call("call_guide", "airdesign_read_skill", { name: "illustrate" })
const look = call("call_look", read, { deck })
const done = [{ type: "text", text: "Done." }] as const
const replies = (...turns: (readonly ReplyBlock[])[]) => turns.map((content) => ({ lines: [ended(content)] }))
const deckAsk = "Now make a 12-slide sales deck"

function driven(turns: Parameters<typeof scripted>[0], hooks?: Parameters<typeof scripted>[2]) {
  const link = scripted(turns, [], hooks)
  const strong: boolean[] = []
  const olderTab: boolean[] = []
  const send: typeof fetch = (input, init) => {
    if (String(input) === airaRoutes.turn.path) {
      const { messages } = JSON.parse(String(init?.body)) as { messages: readonly ModelMessage[] }
      strong.push(drawsNow(messages, new Headers(init?.headers).get(requestAtHeader)))
      olderTab.push(drawsNow(messages))
    }
    return link.send(input, init)
  }
  const options = (more: Partial<AskOptions> = {}): AskOptions => ({
    product: "deck",
    signal: new AbortController().signal,
    fetch: send,
    show: () => undefined,
    ...more,
  })
  return { link, strong, olderTab, options }
}

function lastSent(link: ReturnType<typeof scripted>): unknown {
  const last = link.turnsSent().at(-1)?.at(-1) as ModelMessage
  return typeof last.content === "string" ? "words" : last.content.map(({ type }) => type)
}

async function stoppedDrawing(stage: ReturnType<typeof driven>): Promise<AiraChat> {
  const stopping = new AbortController()
  const show = (chat: AiraChat) => {
    if (chat.exchanges[0]?.steps.some((step) => step.kind === "tool" && step.id === look.id)) stopping.abort()
  }
  return askAira(airaChat(deck), "Draw a fox", stage.options({ signal: stopping.signal, show }))
}

it("starts the request after a stopped drawing on the ordinary model", async () => {
  const stage = driven(replies([guide], [look], done))
  const stopped = await stoppedDrawing(stage)
  expect(stopped.exchanges[0]?.end).toBe("stopped")
  expect(stopped.answers).toHaveLength(1)
  await askAira(stopped, deckAsk, stage.options())
  expect(lastSent(stage.link)).toEqual(["tool_result", "text"])
  expect(stage.strong).toEqual([false, true, false])
  expect(stage.olderTab).toEqual([false, true, true])
})

it("keeps the request after a stopped drawing on the ordinary model through its own tool calls", async () => {
  const stage = driven(replies([guide], [look], [call("call_next", read, { deck })], done))
  await askAira(await stoppedDrawing(stage), deckAsk, stage.options())
  expect(stage.strong).toEqual([false, true, false, false])
})

it("keeps a stopped drawing that the person retries on the stronger model", async () => {
  const stage = driven(replies([guide], [look], done))
  await retryAira(await stoppedDrawing(stage), stage.options())
  expect(stage.strong).toEqual([false, true, true])
})

it("tells a new request after a failed turn from words added to a drawing, though both send the same blocks", async () => {
  const failed = driven([...replies([guide]), { status: 500, body: {} }, ...replies(done)])
  const cut = await askAira(airaChat(deck), "Draw a fox", failed.options())
  expect(cut.exchanges[0]?.end).toBe("failed")
  await askAira(cut, "Make it red", failed.options())
  expect(failed.strong).toEqual([false, true, false])

  const words = ["Make it red"]
  const added = driven(replies([guide], done))
  await askAira(
    airaChat(deck),
    "Draw a fox",
    added.options({
      added: () => {
        const more = words.shift()
        return more === undefined ? undefined : { text: more }
      },
    }),
  )
  expect(added.strong).toEqual([false, true])
  expect(added.link.turnsSent().at(-1)).toEqual(failed.link.turnsSent().at(-1))
})
