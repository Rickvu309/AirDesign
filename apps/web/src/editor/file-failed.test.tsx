import * as doom from "@airdesign/doom"
import { memoryDoomRemote, memoryStorage, type DoomRemote } from "@airdesign/live"
import { act } from "react"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"
import { homeCopy } from "@/copy/home-copy"
import { productCopy } from "@/copy/product-copy"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/s",
}).window
window.matchMedia = () =>
  ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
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
const { useDoomDeck } = await import("./deck-session/index")
const { OpeningPage } = await import("./shell/index")
const { forgetOpeningDeck, openingDecks } = await import("@/lib/first-request")

const [deckNode, row] = [doom.nodeId("n:1"), doom.nodeId("n:2")]
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: { id: deckNode, at: doom.orderKeyBetween(null, null) } },
  ],
}

const unreached = () => new TypeError("Failed to fetch")
const broken = () => Object.assign(new TypeError("AirDesign did not answer: 500"), { status: 500 })

let host: HTMLElement
let close: () => Promise<void>

beforeEach(() => {
  vi.stubGlobal("fetch", async () => Response.json({ ok: false }))
})

afterEach(async () => {
  await close()
  for (const deck of openingDecks()) forgetOpeningDeck(deck)
})

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

async function settle() {
  for (let round = 0; round < 8; round += 1) await act(async () => new Promise((done) => setTimeout(done, 0)))
}

function server(answer: (body: { readonly deck: string }, ask: number, memory: DoomRemote) => unknown) {
  const memory = memoryDoomRemote(start)
  const made: string[] = []
  const asks = async (body: { readonly deck: string }) => {
    made.push(body.deck)
    return (await answer(body, made.length, memory)) as Awaited<ReturnType<DoomRemote["create"]>>
  }
  const remote: DoomRemote = { ...memory, create: asks, open: asks, since: () => new Promise(() => undefined) }
  return { remote, made }
}

async function show(remote: DoomRemote, id: string | null = null) {
  const storage = memoryStorage()
  function Page() {
    const opening = useDoomDeck(id, { remote, storage, measure: () => null, reload: () => false })
    return opening.status === "ready" ? <main>ready {opening.id}</main> : <OpeningPage opening={opening} id={id} />
  }
  host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  close = async () => {
    await act(async () => root.unmount())
    host.remove()
  }
  await act(async () => root.render(<Page />))
  await settle()
}

const tryAgain = () => [...host.querySelectorAll("button")].find((each) => each.textContent === productCopy.payTryAgain)

async function pressTryAgain() {
  await act(async () => tryAgain()?.click())
  await settle()
}

it.each([
  ["the network", unreached, productCopy.decksFailedBody],
  ["the server", broken, homeCopy.serverFailedBody],
] as const)("says why when %s stops a new file, and makes that one file on Try again", async (_, error, why) => {
  const { remote, made } = server((body, ask, memory) => {
    if (ask === 1) throw error()
    return memory.create(body)
  })
  await show(remote)
  expect(host.querySelector("h1")?.textContent).toBe(productCopy.deckFullTitle)
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(why)
  expect(window.document.activeElement).toBe(tryAgain())
  await pressTryAgain()
  expect(host.textContent).toBe(`ready ${String(made[0])}`)
  expect(made).toEqual([made[0], made[0]])
})

it("says a file is being made until the server answers", async () => {
  const { remote } = server(() => new Promise(() => undefined))
  await show(remote)
  expect(host.textContent).toBe(homeCopy.making)
})

it("offers Try again when a file someone already has cannot be reached", async () => {
  const { remote } = server((body, ask, memory) => {
    if (ask === 1) throw unreached()
    return memory.create(body)
  })
  await show(remote, "kept")
  expect(host.querySelector("h1")?.textContent).toBe(productCopy.deckOpenFailed)
  await pressTryAgain()
  expect(host.textContent).toBe("ready kept")
})

it("remembers the file a reload left behind, so Home can drop it", async () => {
  const first = server(() => new Promise(() => undefined))
  await show(first.remote)
  await close()
  const second = server((body, _, memory) => memory.create(body))
  await show(second.remote)
  expect(second.made).not.toEqual(first.made)
  expect(openingDecks()).toEqual(first.made)
})

it("tries again under a new id when the server says the first one is gone", async () => {
  const { remote, made } = server((body, ask, memory) =>
    ask === 1 ? { ok: false, refusal: "deck" } : memory.create(body),
  )
  await show(remote)
  await pressTryAgain()
  expect(host.textContent).toBe(`ready ${String(made[1])}`)
  expect(made[1]).not.toBe(made[0])
})
