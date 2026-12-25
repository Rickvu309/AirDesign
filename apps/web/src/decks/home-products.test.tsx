import { deckFormat, deckRoutes, formatHeader, templateRoutes } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest"
import { Home } from "@/decks/home"

const page = await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM('<!doctype html><html dir="ltr"><body></body></html>', { url: "http://localhost/" })
  window.matchMedia = () =>
    ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (run: FrameRequestCallback) => setTimeout(() => run(0), 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  return window
})

type Section = "recents" | "all-decks" | "trash"
type File = {
  deck: string
  name: string
  product?: Product
  starred?: boolean
  size?: { w: number; h: number }
  copiedFrom?: string
}

const paths: Record<Section, string> = { recents: "/", "all-decks": "/all", trash: "/trash" }
const listed = ({ deck, name, product, starred, size, copiedFrom }: File, at: number) => ({
  deck,
  name,
  edited: new Date(Date.UTC(2026, 11, 20 - at)).toISOString(),
  created: "2026-12-01T00:00:00.000Z",
  trashed: "2026-12-20T00:00:00.000Z",
  starred: starred === true,
  ...(product === undefined ? {} : { product }),
  ...(size === undefined ? {} : { size }),
  ...(copiedFrom === undefined ? {} : { copiedFrom }),
  doom: { rev: 1 },
})

let host: HTMLDivElement
let root: Root | undefined
let decks: File[] = []
let trash: File[] = []
let listReady: Promise<void> | undefined
const opened: string[] = []
const formats: (string | null)[] = []

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string, init: { body: string; headers: HeadersInit }) => {
    const path = String(url)
    if (path.endsWith(deckRoutes.list.path)) {
      formats.push(new Headers(init.headers).get(formatHeader))
      await listReady
      return Response.json({
        ok: true,
        account: { email: "person@example.com" },
        decks: decks.map(listed),
        trash: trash.map(listed),
      })
    }
    if (path.endsWith(deckRoutes.restore.path)) {
      const { deck } = JSON.parse(init.body) as { deck: string }
      decks = [...decks, ...trash.filter((each) => each.deck === deck)]
      trash = trash.filter((each) => each.deck !== deck)
      return Response.json({ ok: true })
    }
    if (path.endsWith(deckRoutes.trash.path)) {
      const { deck } = JSON.parse(init.body) as { deck: string }
      trash = [...trash, ...decks.filter((each) => each.deck === deck)]
      decks = decks.filter((each) => each.deck !== deck)
      return Response.json({ ok: true })
    }
    if (path.endsWith(templateRoutes.make.path)) {
      const { deck } = JSON.parse(init.body) as { deck: string }
      if (deck !== poster.deck) return Response.json({ ok: false, refusal: "large" })
      return Response.json({ ok: true, template: posterTemplate })
    }
    return Response.json({ ok: false, refusal: "gone" })
  })
})

async function leave() {
  if (root) await act(async () => root?.unmount())
  root = undefined
  host?.remove()
}

afterEach(async () => {
  listReady = undefined
  opened.length = 0
  await leave()
})

afterAll(() => {
  page.close()
  vi.unstubAllGlobals()
})

async function show(section: Section, search = "", mobile = false) {
  await leave()
  page.history.replaceState(null, "", `${paths[section]}${search}`)
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(<Home section={section} mobile={mobile} navigate={(path) => opened.push(path)} />))
}

const files = () => [...host.querySelectorAll("article h2")].map((each) => each.textContent)
const card = (name: string) =>
  [...host.querySelectorAll("article")].find((each) => each.querySelector("h2")?.textContent === name)
const mark = (name: string) => card(name)?.querySelector("[data-product-mark]")?.getAttribute("aria-label")
const filter = () => host.querySelector('[role="group"][aria-label="Show"]')
const choices = () => [...(filter()?.querySelectorAll("button") ?? [])].map((each) => each.textContent)
const chosen = () => filter()?.querySelector('[aria-pressed="true"]')?.textContent
async function press(name: string) {
  const button = [...host.querySelectorAll("button")].find((each) => each.textContent === name)
  await act(async () => button?.click())
}
function words(): string {
  const labels = ["aria-label", "placeholder", "title", "alt"].flatMap((name) =>
    [...host.querySelectorAll(`[${name}]`)].map((each) => each.getAttribute(name)),
  )
  return [host.textContent, ...labels].join("\n")
}

const board: File = { deck: "board", name: "Board update" }
const poster: File = { deck: "poster", name: "Launch poster", product: "page" }
const pitch: File = { deck: "pitch", name: "Seed pitch", product: "deck" }

const posterTemplate = {
  template: "t1",
  name: "Launch poster",
  description: "",
  tags: [],
  visibility: "restricted",
  author: { name: "Ada", handle: "ada" },
  slideCount: 1,
  slideOutline: [],
  themeSummary: {},
  product: "page",
  useCount: 0,
  publishedAt: null,
  publishedRev: null,
  mine: true,
  deck: "poster-template",
}

const layouts = [
  ["the grid", "", false],
  ["the list", "?view=list", false],
  ["a phone", "", true],
] as const

for (const [layout, search, mobile] of layouts)
  it(`marks each file as a deck or a page in ${layout} for a person who has both`, async () => {
    decks = [board, poster, pitch]
    trash = []
    await show("recents", search, mobile)
    expect(["Board update", "Launch poster", "Seed pitch"].map(mark)).toEqual(["Deck", "Page", "Deck"])
  })

it("names the format this code reads when it asks for the list, or the server leaves films out", async () => {
  formats.length = 0
  decks = [board]
  trash = []
  await show("recents")
  expect(formats).toEqual([String(deckFormat)])
})

it("shows every file when the address asks for a product this person has none of", async () => {
  decks = [board, poster]
  trash = []
  await show("all-decks", "?product=motion")
  expect(files()).toEqual(["Board update", "Launch poster"])
  expect(chosen()).toBe("All")
})

for (const [layout, search, mobile] of layouts)
  it(`shows a person with only decks no mark and no filter in ${layout}`, async () => {
    decks = [{ ...board, starred: true }, pitch]
    trash = [{ deck: "old", name: "Old draft" }]
    await show("recents", search, mobile)
    expect(files()).toEqual(["Board update", "Seed pitch"])
    expect(host.querySelector("[data-product-mark]")).toBeNull()
    expect(filter()).toBeNull()
  })

for (const [layout, search, mobile] of layouts)
  it(`shows one product at a time in ${layout}, keeps the choice in the address, and clears it`, async () => {
    decks = [board, poster, pitch]
    trash = []
    await show("all-decks", search, mobile)
    expect(choices()).toEqual(["All", "Decks", "Pages"])
    expect(chosen()).toBe("All")
    await press("Pages")
    expect(files()).toEqual(["Launch poster"])
    expect(chosen()).toBe("Pages")
    expect(host.querySelector('[role="status"]')?.textContent).toBe("1 page found")
    const address = page.location.search
    await show("all-decks", address, mobile)
    expect(files()).toEqual(["Launch poster"])
    await press("Decks")
    expect(files()).toEqual(["Board update", "Seed pitch"])
    await press("All")
    expect(files()).toEqual(["Board update", "Launch poster", "Seed pitch"])
    expect(page.location.search).toBe(search)
  })

it("lists the most recent pages in Recents, even when newer decks fill it", async () => {
  decks = [...Array.from({ length: 8 }, (_, at) => ({ deck: `d${at}`, name: `Deck ${at}` })), poster]
  trash = []
  await show("recents")
  expect(files()).not.toContain("Launch poster")
  await press("Pages")
  expect(files()).toEqual(["Launch poster"])
})

it("keeps the chosen product in the layout links and in a search", async () => {
  decks = [board, poster]
  trash = []
  await show("all-decks", "?product=page&q=board")
  expect(host.querySelector("main h2")?.textContent).toBe("No pages match “board”")
  expect(host.querySelector('a[aria-label="List view"]')?.getAttribute("href")).toBe(
    "/all?view=list&product=page&q=board",
  )
  await press("Clear search")
  expect(files()).toEqual(["Launch poster"])
  expect(chosen()).toBe("Pages")
})

it("keeps the chosen product when a person searches before the files have loaded", async () => {
  decks = [board, poster, { deck: "launch", name: "Launch plan" }]
  trash = []
  let load: () => void = () => undefined
  listReady = new Promise((resolve) => (load = resolve))
  await show("all-decks", "?product=page")
  const field = host.querySelector<HTMLInputElement>('input[type="search"]')
  await act(async () => {
    Object.getOwnPropertyDescriptor(page.HTMLInputElement.prototype, "value")?.set?.call(field, "launch")
    field?.dispatchEvent(new page.Event("input", { bubbles: true }))
  })
  expect(page.location.search).toBe("?product=page&q=launch")
  await act(async () => load())
  expect(files()).toEqual(["Launch poster"])
})

it("says where a person's pages went when the last one is in Trash, and offers every file", async () => {
  decks = [board]
  trash = [poster]
  await show("all-decks", "?product=page")
  expect(host.textContent).toContain("No pages here")
  expect(host.textContent).toContain("Your pages are in Trash.")
  await press("Show all files")
  expect(files()).toEqual(["Board update"])
  expect(chosen()).toBe("All")
})

it("shows every deck when an address asks for pages and the person has none", async () => {
  decks = [board, pitch]
  trash = []
  await show("all-decks", "?product=page")
  expect(files()).toEqual(["Board update", "Seed pitch"])
  expect(filter()).toBeNull()
  expect(host.querySelector('a[aria-label="Grid view"]')?.getAttribute("href")).toBe("/all")
  expect(host.querySelector('a[aria-label="List view"]')?.getAttribute("href")).toBe("/all?view=list")
})

it("drops a hidden choice from the filter and the address together when a person searches", async () => {
  decks = [board, pitch]
  trash = []
  await show("all-decks", "?product=page")
  const field = host.querySelector<HTMLInputElement>('input[type="search"]')
  await act(async () => {
    Object.getOwnPropertyDescriptor(page.HTMLInputElement.prototype, "value")?.set?.call(field, "a")
    field?.dispatchEvent(new page.Event("input", { bubbles: true }))
  })
  decks = [board, poster]
  await act(async () => page.dispatchEvent(new page.Event("focus")))
  expect(page.location.search).toBe("?q=a")
  expect(chosen()).toBe("All")
})

it("shows all files again when a person presses Escape on the filter", async () => {
  decks = [board, poster]
  trash = []
  await show("all-decks", "?product=page")
  const pages = [...(filter()?.querySelectorAll("button") ?? [])].find((each) => each.textContent === "Pages")
  await act(async () => {
    pages?.focus()
    pages?.dispatchEvent(new page.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
  })
  expect(files()).toEqual(["Board update", "Launch poster"])
  expect(chosen()).toBe("All")
  expect(page.location.search).toBe("")
  expect(document.activeElement).toBe(pages)
})

it("marks a page in Trash, and marks it again on Home once it is restored", async () => {
  decks = [board]
  trash = [poster]
  await show("trash")
  expect(mark("Launch poster")).toBe("Page")
  expect(filter()).toBeNull()
  await press("Restore")
  await show("recents")
  expect(mark("Launch poster")).toBe("Page")
  expect(mark("Board update")).toBe("Deck")
})

it("tells a starred page from a starred deck in the sidebar", async () => {
  decks = [
    { ...board, starred: true },
    { ...poster, starred: true },
  ]
  trash = []
  await show("recents")
  const starred = [...host.querySelectorAll('aside a[href^="/s/"]')]
  expect(starred.map((each) => each.querySelector("[data-product-mark]")?.getAttribute("aria-label"))).toEqual([
    "Deck",
    "Page",
  ])
})

const starredDrawing = () => host.querySelector('aside a[href^="/s/"] [data-sidebar-icon] svg')?.innerHTML

it("draws a starred page as a page for a person who has only pages, as it does beside decks", async () => {
  trash = []
  decks = [{ ...poster, starred: true }, board]
  await show("recents")
  const pageDrawing = starredDrawing()
  decks = [{ ...board, starred: true }]
  await show("recents")
  const deckDrawing = starredDrawing()
  expect(pageDrawing).toBeTruthy()
  expect(pageDrawing).not.toBe(deckDrawing)
  decks = [{ ...poster, starred: true }]
  for (const section of ["recents", "all-decks", "trash"] as const) {
    await show(section)
    expect(starredDrawing()).toBe(pageDrawing)
    expect(host.querySelector("[data-product-mark]")).toBeNull()
  }
})

it("keeps the chosen product in the layout links while the files load", async () => {
  decks = [board, poster]
  trash = []
  let load: () => void = () => undefined
  listReady = new Promise((resolve) => (load = resolve))
  const link = (name: string) => host.querySelector(`a[aria-label="${name}"]`)?.getAttribute("href")
  await show("all-decks", "?product=page")
  expect(link("List view")).toBe("/all?view=list&product=page")
  expect(link("Grid view")).toBe("/all?product=page")
  await act(async () => load())
  expect(files()).toEqual(["Launch poster"])
  expect(link("List view")).toBe("/all?view=list&product=page")
})

const pageOnly = [
  ["Recents", "recents", "", false],
  ["All files", "all-decks", "", false],
  ["the list", "all-decks", "?view=list", false],
  ["Trash", "trash", "", false],
  ["a search with no match", "recents", "?q=nothing", false],
  ["a phone", "recents", "", true],
  ["a phone search with no match", "recents", "?q=nothing", true],
] as const

for (const [place, section, search, mobile] of pageOnly)
  it(`never calls a page a deck in ${place}`, async () => {
    decks = [{ ...poster, starred: true }]
    trash = [{ deck: "flyer", name: "Old flyer", product: "page" }]
    await show(section, search, mobile)
    expect(words().replaceAll("New deck", "")).not.toMatch(/\bdecks?\b/i)
  })

it("never calls a page a deck when Trash is emptied", async () => {
  decks = []
  trash = [poster]
  await show("trash")
  await press("Empty Trash")
  const dialog = document.querySelector('[role="alertdialog"], [role="dialog"]')
  expect(dialog?.textContent).toContain("Delete 1 file for good?")
  expect(dialog?.textContent).not.toMatch(/\bdecks?\b/i)
})

it("never says deck to a person who has nothing yet", async () => {
  decks = []
  trash = []
  await show("recents")
  expect(host.textContent).toContain("No files yet")
  expect(words().replaceAll("New deck", "")).not.toMatch(/\bdecks?\b/i)
})

const square: File = { deck: "ad", name: "Hush One", product: "page", size: { w: 1080, h: 1080 } }
const sizeOf = (deck: string, w: number, h: number): File => ({
  deck,
  name: `Hush One, ${deck}`,
  product: "page",
  size: { w, h },
  copiedFrom: "ad",
})
const inSizes = [sizeOf("story", 1080, 1920), sizeOf("wide", 1200, 628), board, square, sizeOf("strip", 728, 90)]
const everyName = inSizes.map(({ name }) => name)

it("shows an ad and its sizes as one stack in All files, with the first ad on top", async () => {
  decks = inSizes
  trash = []
  await show("all-decks")
  expect(files()).toEqual(["Hush One", "Board update"])
  expect(card("Hush One")?.textContent).toContain("4 sizes, edited")
  expect(card("Hush One")?.querySelector("a")?.getAttribute("href")).toBe("/s/ad?sizes=on")
  expect(card("Hush One")?.querySelectorAll("[data-wall-sheet]")).toHaveLength(2)
  expect(card("Board update")?.querySelectorAll("[data-wall-sheet]")).toHaveLength(0)
  expect(card("Board update")?.querySelector("a")?.getAttribute("href")).toBe("/s/board")
})

for (const [place, search, mobile] of [
  ["a search", "?q=hush", false],
  ["the list", "?view=list", false],
  ["a phone", "", true],
] as const)
  it(`shows each size as its own file in ${place}`, async () => {
    decks = inSizes
    trash = []
    await show("all-decks", search, mobile)
    const each = search === "?view=list" ? [...host.querySelectorAll('main a[href^="/s/"]')].length : files().length
    expect(each).toBe(search === "?q=hush" ? 4 : everyName.length)
  })

it("puts the newest size on top when the first ad is in Trash", async () => {
  decks = inSizes.filter(({ deck }) => deck !== "ad")
  trash = [square]
  await show("all-decks")
  expect(files()).toEqual(["Hush One, story", "Board update"])
})

it("makes a template from a page file's menu and opens the template file", async () => {
  decks = [board, poster]
  trash = []
  await show("recents")
  const menu = card("Launch poster")?.querySelector<HTMLElement>('[aria-haspopup="menu"]')
  await act(async () => menu?.click())
  const make = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (each) => each.textContent === "Make template",
  )
  await act(async () => make?.click())
  await act(async () => new Promise((done) => setTimeout(done, 20)))
  expect(opened).toEqual(["/s/poster-template"])
})
