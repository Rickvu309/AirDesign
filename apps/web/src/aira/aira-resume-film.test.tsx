import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import { airaCopy } from "@/copy/aira-copy"
import { openedAs } from "@/lib/testing/opened-as"
import { closedSources, readSavedChat, restoredChat, savedChat } from "./aira-history"
import { airaChat, type AiraChat, type AiraExchange } from "./aira-loop"
import { ExchangeView } from "./aira-reply"
import { filmPaused, resumeAira } from "./aira-resume"
import { returnedRequest } from "./aira-returned"
import { leaveSizeOnAuto } from "./auto-size"
import { deck, ended, scripted } from "./testing/aira-loop-script"

const asked = "Make the launch video"
const working: AiraExchange = {
  asked,
  end: "working",
  steps: [{ kind: "text", text: "Orders pile in, one press folds them." }],
  runs: ["run-1"],
}
const at = { id: "chat-1", started: 1, updated: 2 }
const closed = (chat = { ...airaChat(deck), exchanges: [working] }) =>
  readSavedChat(savedChat(restoredChat(savedChat(chat, at)), at), deck)!

it("offers to go on with a film whose page closed, and not with one the person stopped", () => {
  const exchange = closed().exchanges.at(-1)!
  const view = (shown: AiraExchange) =>
    renderToStaticMarkup(
      openedAs(
        "motion",
        <ExchangeView
          exchange={shown}
          resets={undefined}
          onUndo={undefined}
          onRetry={undefined}
          onResume={() => undefined}
        />,
      ),
    )
  expect(view(exchange)).toContain(airaCopy.videoPaused.title)
  expect(view(exchange)).not.toContain(airaCopy.requestStopped)
  expect(view({ ...working, end: "stopped" })).toContain(airaCopy.requestStopped)
  expect(filmPaused("deck", exchange)).toBe(false)
})

it.each([
  ["a first film", []],
  [
    "a later change",
    [
      { role: "user" as const, content: "Hello" },
      { role: "assistant" as const, content: [{ type: "text" as const, text: "Hi" }] },
    ],
  ],
])("goes on with what was asked and said when the page closed in %s", async (_which, history) => {
  const chat = { ...airaChat(deck), history, requestAt: history.length, exchanges: [working] }
  const link = scripted([{ lines: [ended([{ type: "text", text: "Done" }])] }], [])
  const done = await resumeAira(restoredChat(savedChat(chat, at)), {
    product: "motion",
    signal: new AbortController().signal,
    fetch: link.send,
    show: () => undefined,
  })
  expect(done.exchanges).toMatchObject([{ asked, end: "done", runs: ["run-1"] }])
  const sent = link.turnsSent()[0]!
  expect(sent.slice(-3, -1)).toEqual([
    { role: "user", content: asked },
    { role: "assistant", content: [{ type: "text", text: "Orders pile in, one press folds them." }] },
  ])
  expect(JSON.stringify(sent.at(-1))).toContain("Keep every shot that is in it")
})

it("says one calm line while the connection is away, and offers to go on once it is back", () => {
  const lost: AiraExchange = {
    ...working,
    end: "connection-lost",
    steps: [
      ...working.steps,
      { kind: "tool", id: "t1", name: "airdesign_execute", state: "refused", refusal: "unreached" },
    ],
  }
  const view = (onResume: (() => void) | undefined) =>
    renderToStaticMarkup(
      openedAs(
        "motion",
        <ExchangeView
          exchange={lost}
          resets={undefined}
          onUndo={undefined}
          onRetry={() => undefined}
          onResume={onResume}
        />,
      ),
    )
  expect(view(undefined)).toContain(airaCopy.videoSafe)
  expect(view(undefined)).not.toContain(airaCopy.retry)
  expect(view(undefined)).not.toContain("Couldn")
  expect(view(() => undefined)).toContain(airaCopy.videoPaused.title)
})

it("gives back the words and screenshots of a request stopped before anything landed", () => {
  const files = [{ name: "orders.png", bytes: 3, kind: "image" as const }]
  const source = {
    type: "image" as const,
    source: { type: "base64" as const, media_type: "image/png" as const, data: "AA==" },
  }
  const stopped: AiraExchange = { asked, files, end: "stopped", steps: [], runs: [] }
  const chat = { ...airaChat(deck), openingSources: [source], exchanges: [stopped] } as AiraChat
  const returned = { text: asked, files: [{ details: files[0], source }], whole: true }
  expect(returnedRequest("motion", chat)).toEqual(returned)
  expect(returnedRequest("deck", chat)).toBeUndefined()
  const { openingSources: _, ...replied } = chat
  const history = [{ role: "user" as const, content: [source, { type: "text" as const, text: asked }] }]
  expect(returnedRequest("motion", { ...replied, history, requestAt: 0 })).toEqual(returned)
  expect(returnedRequest("motion", { ...chat, exchanges: [{ ...stopped, runs: ["run-1"] }] })).toBeUndefined()
})

it("says the screenshots are gone, keeps the size note and passes on what was added when it goes on", async () => {
  leaveSizeOnAuto(deck)
  const exchange: AiraExchange = {
    ...working,
    files: [{ name: "orders.png", bytes: 3, kind: "image" }],
    steps: [...working.steps, { kind: "added", text: "Use our logo too" }],
  }
  const link = scripted([{ lines: [ended([{ type: "text", text: "Done" }])] }], [])
  await resumeAira(restoredChat(closed({ ...airaChat(deck), exchanges: [exchange] })), {
    product: "motion",
    signal: new AbortController().signal,
    fetch: link.send,
    show: () => undefined,
  })
  const [first, , last] = link.turnsSent()[0]!.map((message) => JSON.stringify(message))
  expect(first).toContain(closedSources)
  expect(first).toContain(asked)
  expect(first).toContain("on Auto")
  expect(last).toContain("Use our logo too")
})

it("waits while the server still holds the reply that was cut off", async () => {
  vi.useFakeTimers()
  const link = scripted(
    [{ status: 409, body: { refusal: "open" } }, { lines: [ended([{ type: "text", text: "Done" }])] }],
    [],
  )
  const going = resumeAira(restoredChat(closed()), {
    product: "motion",
    signal: new AbortController().signal,
    fetch: link.send,
    show: () => undefined,
  })
  await vi.advanceTimersByTimeAsync(10_000)
  vi.useRealTimers()
  expect((await going).exchanges.at(-1)?.end).toBe("done")
})
