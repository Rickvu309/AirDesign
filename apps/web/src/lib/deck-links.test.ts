import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { followDeckLinks } from "./deck-links"

let doc: Document
let close: () => void
let stop: () => void
const opened: string[] = []

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" })
  vi.stubGlobal("Element", window.Element)
  doc = window.document
  close = () => window.close()
  stop = followDeckLinks(doc, (path) => opened.push(path))
})

afterAll(() => {
  stop()
  close()
  vi.unstubAllGlobals()
})

beforeEach(() => {
  opened.length = 0
  doc.body.innerHTML = ""
})

function click(html: string, init: MouseEventInit = {}): boolean {
  doc.body.innerHTML = html
  const target = doc.querySelector("[data-click]") ?? doc.querySelector("a")!
  return target.dispatchEvent(new doc.defaultView!.MouseEvent("click", { bubbles: true, cancelable: true, ...init }))
}

it("opens a deck link in the page, from the link or anything inside it", () => {
  expect(click('<a href="/s/deck_1">Deck</a>')).toBe(false)
  expect(click('<a href="/s/deck-2"><span data-click>Deck</span></a>')).toBe(false)
  expect(opened).toEqual(["/s/deck_1", "/s/deck-2"])
})

it("leaves new tabs, downloads, other pages and other sites to the browser", () => {
  const followed = [
    click('<a href="/s/deck">Deck</a>', { metaKey: true }),
    click('<a href="/s/deck">Deck</a>', { ctrlKey: true }),
    click('<a href="/s/deck">Deck</a>', { shiftKey: true }),
    click('<a href="/s/deck">Deck</a>', { button: 1 }),
    click('<a href="/s/deck" target="_blank">Deck</a>'),
    click('<a href="/s/deck" download>Deck</a>'),
    click('<a href="/s/deck?from=home">Deck</a>'),
    click('<a href="/s/deck#notes">Deck</a>'),
    click('<a href="/s">New</a>'),
    click('<a href="/settings/account">Account</a>'),
    click('<a href="https://example.com/s/deck">Deck</a>'),
    click('<button data-click type="button">Deck</button>'),
  ]
  expect(followed.every(Boolean)).toBe(true)
  expect(opened).toEqual([])
})

it("leaves a click another handler already took", () => {
  doc.body.innerHTML = '<a href="/s/deck">Deck</a>'
  const link = doc.querySelector("a")!
  link.addEventListener("click", (event) => event.preventDefault())
  link.dispatchEvent(new doc.defaultView!.MouseEvent("click", { bubbles: true, cancelable: true }))
  expect(opened).toEqual([])
})
