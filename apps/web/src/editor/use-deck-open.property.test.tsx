import * as doom from "@airdesign/doom"
import { memoryDoomRemote, memoryStorage, type DoomRemote } from "@airdesign/live"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import type { Opening } from "./deck-session/index"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  localStorage: window.localStorage,
  sessionStorage: window.sessionStorage,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { useDoomDeck, whenLeft } = await import("./deck-session/index")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const [deckNode, row] = [doom.nodeId("o:1"), doom.nodeId("o:2")]
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: { id: deckNode, at: doom.orderKeyBetween(null, null) } },
  ],
}

type Refusal = Exclude<Awaited<ReturnType<DoomRemote["open"]>>, { readonly ok: true }>["refusal"]

const shownFor: Record<Refusal, Opening["status"]> = {
  session: "signed-out",
  deck: "missing",
  owner: "missing",
  field: "missing",
  payload: "missing",
  cursor: "missing",
  size: "missing",
  stale: "missing",
  server: "missing",
  expired: "missing",
  limit: "full",
  large: "missing",
  newer: "newer",
  edit: "missing",
}

type Answer =
  | { readonly kind: "refused"; readonly refusal: Refusal }
  | { readonly kind: "opened"; readonly gone: boolean }

const answers: readonly Answer[] = [
  ...Object.keys(shownFor).map((refusal) => ({ kind: "refused" as const, refusal: refusal as Refusal })),
  { kind: "opened", gone: false },
  { kind: "opened", gone: true },
]

async function settle() {
  for (let round = 0; round < 8; round += 1) await act(async () => new Promise((done) => setTimeout(done, 0)))
}

it.each(answers.map((answer) => [JSON.stringify(answer), answer] as const))(
  "opens a deck once through any number of renders, and never stays loading: %s",
  async (_, answer) => {
    const memory = memoryDoomRemote(start)
    const deck = crypto.randomUUID()
    await memory.create({ deck })
    let opens = 0
    let release = () => undefined as void
    const gone = new Promise<void>((done) => {
      release = done
    })
    const remote: DoomRemote = {
      ...memory,
      open: async (body) => {
        opens += 1
        if (answer.kind === "refused") {
          return answer.refusal === "edit"
            ? { ok: false, refusal: "edit", refused: "shape" }
            : { ok: false, refusal: answer.refusal }
        }
        return memory.open(body)
      },
      since: async () => {
        if (answer.kind === "opened" && answer.gone) {
          await gone
          return { ok: false, refusal: "deck" }
        }
        return new Promise(() => undefined)
      },
    }
    const storage = memoryStorage()
    const seen: Opening["status"][] = []
    function Probe(props: { readonly round: number }) {
      seen.push(useDoomDeck(deck, { remote, storage, measure: () => null, reload: () => false }).status)
      return <i data-round={props.round} />
    }
    const root = createRoot(window.document.createElement("div"))
    for (let round = 0; round < 3; round += 1) {
      await act(async () => root.render(<Probe round={round} />))
      await settle()
    }
    release()
    await settle()
    expect(opens).toBe(1)
    const last = seen.at(-1)
    expect(last).not.toBe("loading")
    if (answer.kind === "refused") expect(last).toBe(shownFor[answer.refusal])
    else expect(last).toBe(answer.gone ? "missing" : "ready")
    await act(async () => root.unmount())
  },
)

it("tells work that still runs when the deck is left", async () => {
  const memory = memoryDoomRemote(start)
  const deck = crypto.randomUUID()
  await memory.create({ deck })
  const storage = memoryStorage()
  let opening: Opening = { status: "loading" }
  function Probe() {
    opening = useDoomDeck(deck, { remote: memory, storage, measure: () => null, reload: () => false })
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  await act(async () => root.render(<Probe />))
  await settle()
  const left = vi.fn()
  const opened = opening as Opening
  if (opened.status !== "ready") throw new Error(opened.status)
  whenLeft(opened.deck, left)
  await act(async () => root.render(<Probe />))
  expect(left).not.toHaveBeenCalled()
  await act(async () => root.unmount())
  expect(left).toHaveBeenCalledOnce()
})
