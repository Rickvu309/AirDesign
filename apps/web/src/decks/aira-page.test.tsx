import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest"
import { homeCopy, productWords } from "@/copy/home-copy"
import { productCopy } from "@/copy/product-copy"
import { storyIdeas } from "@/copy/story-ideas-copy"
import { AiraPage } from "@/decks/aira-page"
import {
  clearFirstRequest,
  forgetOpeningDeck,
  handFirstRequest,
  noteOpeningDeck,
  openingDecks,
  peekFirstRequest,
} from "@/lib/first-request"

const listing = {
  ok: true,
  account: { email: "person@example.com" },
  decks: [
    { deck: "kept", name: "Board update", starred: true },
    { deck: "poster", name: "Launch poster", starred: true, product: "page" },
  ],
  trash: [],
}

let host: HTMLDivElement
let root: Root
let close: () => void
const opened: string[] = []
const asked: string[] = []

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/aira" })
  close = () => window.close()
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    KeyboardEvent: window.KeyboardEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (path) => {
      asked.push(String(path))
      if (String(path).endsWith("/open")) return Response.json({ ok: false, refusal: "deck" })
      return Response.json(String(path).endsWith("/delete") ? { ok: true, deleted: ["half-open"] } : listing)
    }),
  )
})

afterEach(async () => {
  clearFirstRequest()
  for (const deck of openingDecks()) forgetOpeningDeck(deck)
  if (root) await act(async () => root.unmount())
  host?.remove()
  opened.length = 0
  asked.length = 0
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

async function show() {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<AiraPage navigate={(path) => opened.push(path)} />))
  const field = host.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${productCopy.describeDeck}"]`)
  if (field === null) throw new Error("no describe box")
  return field
}

it("asks what to make, on the Aira page of the person's own account", async () => {
  await show()
  expect(host.querySelector("h1")?.textContent).toBe(productCopy.storyHeadline)
  expect(host.querySelector('a[aria-current="page"]')?.textContent).toBe(productCopy.agentName)
  expect(host.querySelector("[data-account-name]")?.getAttribute("title")).toBe("person@example.com")
  expect(host.textContent).toContain("Board update")
})

it("speaks of what a person makes, and marks a starred page, for a person with decks and pages", async () => {
  await show()
  const poster = host.querySelector('a[href="/s/poster"]')
  expect(poster?.querySelector("[data-product-mark]")?.getAttribute("aria-label")).toBe("Page")
  const choice = host.querySelector("[data-file-choice]")
  expect(choice?.getAttribute("aria-label")).toBe(homeCopy.makes(productWords.deck.mark))
  choice?.remove()
  const labels = [...host.querySelectorAll("[aria-label]")]
    .filter((each) => !each.hasAttribute("data-product-mark"))
    .map((each) => each.getAttribute("aria-label"))
  expect([host.textContent, ...labels].join("\n")).not.toMatch(/\bdecks?\b/i)
})

it("hands an idea's words to the editor and opens a new deck on Enter", async () => {
  const field = await show()
  await act(async () => host.querySelector<HTMLButtonElement>("[data-story-idea]")?.click())
  await act(async () => {
    field.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
  })
  expect(peekFirstRequest()).toBe(storyIdeas[0].words)
  expect(opened).toEqual(["/s"])
})

it("opens a new page in the size the words name", async () => {
  await show()
  const idea = [...host.querySelectorAll<HTMLButtonElement>("[data-story-idea]")].find((each) =>
    each.textContent?.includes("poster"),
  )
  await act(async () => idea?.click())
  expect(host.querySelector("[data-file-choice]")?.getAttribute("data-file-choice")).toBe("poster")
  await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')?.click())
  expect(peekFirstRequest()).toBe("A poster for our launch")
  expect(opened).toEqual(["/s?product=page&format=poster"])
})

it("offers the words again, and drops the half-opened deck, when the editor was left before it opened", async () => {
  handFirstRequest("A board update on Q3 revenue, numbers first")
  noteOpeningDeck("half-open")
  const field = await show()
  expect(field.value).toBe("A board update on Q3 revenue, numbers first")
  expect(asked.filter((path) => path.endsWith("/trash") || path.endsWith("/delete"))).toHaveLength(2)
})
