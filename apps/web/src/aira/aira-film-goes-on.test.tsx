import { airaAskTool, readTurn } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import { airaCopy } from "@/copy/aira-copy"
import { openedAs } from "@/lib/testing/opened-as"
import { readSavedChat, restoredChat, savedChat } from "./aira-history"
import { airaChat, askAira, retryAira, type AiraChat, type AiraExchange } from "./aira-loop"
import { ExchangeView } from "./aira-reply"
import { resumeAira } from "./aira-resume"
import { returnedRequest } from "./aira-returned"
import { call, ended, scripted } from "./testing/aira-loop-script"

const id = "3f0c1d6e-8a53-4c8e-9a51-0d2b7c1e4f60"
const reopened = (chat: AiraChat) =>
  restoredChat(readSavedChat(savedChat(chat, { id: "chat-1", started: 1, updated: 2 }), id)!)
const options = (link: ReturnType<typeof scripted>, product: Product = "motion") => ({
  product,
  signal: new AbortController().signal,
  fetch: link.send,
  show: () => undefined,
})
const done = { lines: [ended([{ type: "text", text: "Done" }])] }
const files = [{ name: "orders.png", bytes: 3, kind: "image" as const }]

it.each([
  ["a long wish with a file", "a".repeat(7_950), files, []],
  ["a long message added", "Make it", undefined, ["b".repeat(7_900)]],
  ["three messages added", "Make it", undefined, ["b", "c", "d"].map((letter) => letter.repeat(2_700))],
])("sends what the server takes when it goes on after %s", async (_name, asked, kept, added) => {
  const exchange: AiraExchange = {
    asked,
    end: "working",
    runs: [],
    steps: [{ kind: "text", text: "The idea" }, ...added.map((text) => ({ kind: "added" as const, text }))],
    ...(kept === undefined ? {} : { files: kept }),
  }
  const link = scripted([done], [])
  await resumeAira(reopened({ ...airaChat(id), exchanges: [exchange] }), options(link))
  const messages = link.turnsSent()[0]!
  expect(readTurn({ deck: id, messages }).ok).toBe(true)
  for (const text of added) expect(JSON.stringify(messages)).toContain(text)
})

it("asks a question again that stood open when the page closed", async () => {
  const question = { question: "Which format?", options: ["Wide", "Phone"] }
  const asks = (at: string) => ({ lines: [ended([call(at, airaAskTool.name, question)])] })
  const shown: AiraChat[] = []
  const show = (chat: AiraChat) => void shown.push(chat)
  void askAira(airaChat(id), "Make it", { ...options(scripted([asks("q1")], [])), show, question: () => undefined })
  await vi.waitFor(() => expect(shown.at(-1)?.exchanges[0]?.steps.at(-1)?.kind).toBe("question"))
  const asked: string[] = []
  const answer = (at: string, resolve: (text: string) => void) => {
    asked.push(at)
    resolve("Phone")
  }
  await resumeAira(reopened(shown.at(-1)!), { ...options(scripted([asks("q2"), done], [])), question: answer })
  expect(asked).toEqual(["q2"])
})

it.each(["deck", "motion"] as const)("says that another reply is running when a %s is tried again", async (product) => {
  vi.useFakeTimers()
  const open = { status: 409, body: { refusal: "open" } }
  const chat: AiraChat = { ...airaChat(id), exchanges: [{ asked: "x", end: "turn-open", steps: [], runs: [] }] }
  const going = retryAira(chat, options(scripted([open, open, open, open, open], []), product))
  await vi.advanceTimersByTimeAsync(60_000)
  vi.useRealTimers()
  expect((await going).exchanges[0]?.end).toBe("turn-open")
})

const view = (exchange: AiraExchange, onResume?: () => void) =>
  renderToStaticMarkup(
    openedAs(
      "motion",
      <ExchangeView
        exchange={exchange}
        resets={undefined}
        onUndo={undefined}
        onRetry={() => undefined}
        onResume={onResume}
      />,
    ),
  )

it("offers to go on when every planned row was done, and never leaves a closed request without a word", () => {
  const row = { key: "a", title: "A", job: "Open", state: "done", slide: "s1", attempts: 0 }
  const run = { brief: {}, rows: [row] } as unknown as NonNullable<AiraExchange["run"]>
  const lost: AiraExchange = { asked: "Make it", end: "connection-lost", steps: [], runs: ["run-1"], run }
  expect(view(lost, () => undefined)).toContain(airaCopy.videoPaused.action)
  expect(view({ asked: "Make it", end: "stopped", pageClosed: true, steps: [], runs: [] })).toContain("Request stopped")
})

it("gives back what was added too, and tells when a file did not come back", () => {
  const stopped: AiraExchange = {
    asked: "Make it",
    end: "stopped",
    steps: [{ kind: "added", text: "Use our logo too" }],
    runs: [],
    files,
  }
  expect(returnedRequest("motion", { ...airaChat(id), exchanges: [stopped] })).toEqual({
    text: "Make it\n\nUse our logo too",
    files: [],
    whole: false,
  })
})
