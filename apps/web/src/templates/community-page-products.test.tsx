import { creatorRoutes, deckRoutes, templateRoutes as templateApi } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest"
import { templateCopy } from "@/copy/template-copy"
import { sampleDeck } from "@/samples/sample-slides"
import { CommunityPage } from "@/templates/community-page"
import type { TemplateSummary } from "@/templates/listed-template"
import { CreatorProfilePage } from "@/templates/creator-profile-page"
import { samplePagePreviewed } from "@/templates/template-sample"
import { TemplatePreviewPage } from "@/templates/template-preview-page"

const page = await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/community" })
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    MouseEvent: window.MouseEvent,
    requestAnimationFrame: (run: FrameRequestCallback) => setTimeout(() => run(0), 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  return window
})

const summary = (template: string, fields: Partial<TemplateSummary> = {}): TemplateSummary => ({
  template,
  name: `Template ${template}`,
  description: "",
  tags: ["Sales"],
  visibility: "community",
  author: { name: "Ada Lovelace", handle: "ada-lovelace" },
  slideCount: doom.slidesOf(sampleDeck.doom).length,
  slideOutline: [],
  themeSummary: {},
  useCount: 2,
  publishedAt: "2026-12-04T00:00:00.000Z",
  publishedRev: 3,
  mine: false,
  ...fields,
})

const fold = doom.foldToJson(sampleDeck.doom)
const pageFold = doom.foldToJson(samplePagePreviewed.doom)
let more: TemplateSummary[] = []
const onlyDecks: Record<string, TemplateSummary[]> = {
  community: [summary("c1", { preview: fold }), summary("c2", { tags: ["Strategy"], preview: fold })],
  shared: [summary("s1", { visibility: "restricted", preview: fold })],
  mine: [summary("m1", { mine: true, deck: "source-deck" as never, rev: 4, publishedRev: null })],
}

const mixed: Record<string, TemplateSummary[]> = {
  community: [
    summary("d1", { tags: ["Strategy"] }),
    summary("p1", { name: "Launch poster", product: "page" }),
    summary("d2"),
    summary("p2", { name: "Hiring notice", product: "page", tags: ["Product"] }),
  ],
  shared: [summary("s1", { visibility: "restricted" })],
  mine: [summary("m1", { mine: true }), summary("m2", { mine: true, product: "page", slideCount: 2 })],
}
let lists = onlyDecks
let olderApi = false
let listFails: (body: Record<string, unknown>) => boolean = () => false
let listWaits: (body: Record<string, unknown>) => Promise<void> | undefined = () => undefined

let host: HTMLDivElement
let root: Root
const asked: { path: string; body: Record<string, unknown> }[] = []
const opened: string[] = []
let creatorTemplates: TemplateSummary[] = []

function answer(path: string, body: Record<string, unknown>): object {
  if (path === templateApi.list.path) {
    if (listFails(body)) return { ok: false, refusal: "busy" }
    const whole = body.scope === "community" && more.length > 0 ? more : (lists[String(body.scope)] ?? [])
    const products = doom.products.filter((product) => whole.some((each) => (each.product ?? "deck") === product))
    const wanted = whole.filter((each) => body.product === undefined || (each.product ?? "deck") === body.product)
    const cursor = wanted.findIndex((each) => each.template === body.after)
    if (body.after !== undefined && cursor === -1) return { ok: false, refusal: "field", field: "after" }
    const page = wanted.slice(cursor + 1, cursor + 1 + Number(body.limit))
    const next = cursor + 1 + page.length < wanted.length ? page.at(-1)?.template : undefined
    return { ok: true, templates: page, ...(olderApi ? {} : { products }), ...(next === undefined ? {} : { next }) }
  }
  if (path === templateApi.preview.path || path === templateApi.published.path)
    return { ok: true, template: body.template, rev: 1, fold: body.template === "p1" ? pageFold : fold }
  if (path === templateApi.get.path) return { ok: true, template: summary(String(body.template)) }
  if (path === templateApi.use.path) return { ok: true, deck: "new-deck" }
  if (path === creatorRoutes.profile.path)
    return {
      ok: true,
      creator: { name: "Ada Lovelace", handle: "ada-lovelace", bio: null, templates: 2, uses: 4 },
      templates: creatorTemplates,
    }
  if (path === deckRoutes.list.path) return { ok: true, account: { email: "person@example.com" }, decks: [], trash: [] }
  return { ok: false, refusal: "missing" }
}

beforeAll(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (path, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
      asked.push({ path: String(path), body })
      if (String(path) === templateApi.list.path) await listWaits(body)
      return Response.json(answer(String(path), body))
    }),
  )
})

afterEach(async () => {
  if (root) await act(async () => root.unmount())
  host?.remove()
  asked.length = 0
  opened.length = 0
  creatorTemplates = []
  more = []
  lists = onlyDecks
  olderApi = false
  listFails = () => false
  listWaits = () => undefined
  window.history.replaceState(null, "", "/community")
})

afterAll(() => {
  page.close()
  vi.unstubAllGlobals()
})

const settled = () => act(async () => new Promise((done) => setTimeout(done, 20)))

async function show(shown: React.ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(shown))
  await settled()
}

const cards = () =>
  [...host.querySelectorAll<HTMLElement>("[data-template-card]")].map((card) => card.dataset.templateCard)
const tab = (id: string) => host.querySelector<HTMLButtonElement>(`[data-community-tab="${id}"]`)

const button = (name: string) => [...host.querySelectorAll("button")].find((each) => each.textContent === name)
async function press(name: string) {
  await act(async () => button(name)?.click())
  await settled()
}
async function openTab(id: string) {
  await act(async () => tab(id)?.click())
  await settled()
}
async function search(words: string) {
  const field = host.querySelector<HTMLInputElement>('input[type="search"]')
  await act(async () => {
    Object.getOwnPropertyDescriptor(page.HTMLInputElement.prototype, "value")?.set?.call(field, words)
    field?.dispatchEvent(new page.Event("input", { bubbles: true }))
  })
}
const filter = () => host.querySelector('[role="group"][aria-label="Show"]')
const choices = () => [...(filter()?.querySelectorAll("button") ?? [])].map((each) => each.textContent)
const chosen = () => filter()?.querySelector('[aria-pressed="true"]')?.textContent
const mark = (id: string) =>
  host.querySelector(`[data-template-card="${id}"] [data-product-mark]`)?.getAttribute("aria-label")
const community = () => show(<CommunityPage navigate={(path) => opened.push(path)} />)
const communityAt = (search: string) => {
  window.history.replaceState(null, "", `/community${search}`)
  return community()
}

function wait() {
  let go: () => void = () => undefined
  const waiting = new Promise<void>((resolve) => (go = resolve))
  return { waiting, go }
}

for (const older of [false, true])
  it(`shows no product filter and no mark while every template is a deck${older ? ", from an older API" : ""}`, async () => {
    olderApi = older
    await communityAt("?product=page")
    expect(cards()).toEqual(["c1", "c2"])
    expect(filter()).toBeNull()
    expect(host.querySelector("[data-product-mark]")).toBeNull()
    expect(asked.some((each) => each.body.product !== undefined)).toBe(false)
  })

it("marks a mixed list but offers no filter while the API is too old to filter it", async () => {
  lists = mixed
  olderApi = true
  await communityAt("?product=page")
  expect(["d1", "p1"].map(mark)).toEqual(["Deck", "Page"])
  expect(cards()).toHaveLength(4)
  expect(filter()).toBeNull()
  expect(asked.some((each) => each.body.product !== undefined)).toBe(false)
})

it("tells a page template from a deck template on every card once the list holds both", async () => {
  lists = mixed
  await community()
  expect(["d1", "p1", "d2", "p2"].map(mark)).toEqual(["Deck", "Page", "Deck", "Page"])
  const link = host.querySelector('[data-template-card="p1"] a')
  expect(document.getElementById(link?.getAttribute("aria-describedby") ?? "")?.getAttribute("aria-label")).toBe("Page")
  await openTab("shared")
  expect(mark("s1")).toBeUndefined()
  await openTab("mine")
  expect(["m1", "m2"].map(mark)).toEqual(["Deck", "Page"])
})

it("finds a page that sits past the first page of templates, then loads more of only that product", async () => {
  more = [
    ...Array.from({ length: 30 }, (_, index) => summary(`d${String(index)}`)),
    ...Array.from({ length: 30 }, (_, index) => summary(`p${String(index)}`, { product: "page" })),
  ]
  await community()
  expect(cards().some((id) => id?.startsWith("p"))).toBe(false)
  expect(choices()).toEqual(["All", "Decks", "Pages"])
  await press("Pages")
  expect(cards()).toHaveLength(24)
  await press(templateCopy.loadMore)
  expect(cards()).toEqual(Array.from({ length: 30 }, (_, index) => `p${String(index)}`))
  await press("All")
  expect(cards()).toEqual(Array.from({ length: 24 }, (_, index) => `d${String(index)}`))
})

it("starts the pages over when the template to go on from is no longer listed", async () => {
  more = [summary("d1"), ...Array.from({ length: 30 }, (_, index) => summary(`p${String(index)}`, { product: "page" }))]
  await communityAt("?product=page")
  more = more.filter((each) => each.template !== "p23")
  await press(templateCopy.loadMore)
  expect(cards()[0]).toBe("p0")
  expect(cards()).toHaveLength(24)
  expect(cards()).not.toContain("p23")
  expect(cards()).not.toContain("d1")
})

it("keeps the product in the address through a reload and across tabs, and All clears it", async () => {
  lists = mixed
  await community()
  await press("Pages")
  expect(cards()).toEqual(["p1", "p2"])
  expect(window.location.search).toBe("?product=page")
  expect(tab("mine")?.getAttribute("href")).toBe("/community?tab=mine&product=page")
  await openTab("mine")
  expect(cards()).toEqual(["m2"])
  expect(tab("mine")?.textContent).toBe(`${templateCopy.yourTemplates}2`)
  expect(window.location.search).toBe("?tab=mine&product=page")
  await act(async () => root.unmount())
  host.remove()
  await community()
  expect(cards()).toEqual(["m2"])
  expect(chosen()).toBe("Pages")
  await openTab("shared")
  expect(cards()).toEqual(["s1"])
  expect(filter()).toBeNull()
  await openTab("mine")
  await press("All")
  expect(cards()).toEqual(["m1", "m2"])
  expect(window.location.search).toBe("?tab=mine")
})

it("ignores a product the address misspells", async () => {
  lists = mixed
  await communityAt("?product=poster")
  expect(cards()).toHaveLength(4)
  expect(chosen()).toBe("All")
})

it("narrows by product, category and words together, and clears all three at once", async () => {
  lists = mixed
  await communityAt("?product=page")
  await press("Product")
  expect(cards()).toEqual(["p2"])
  await search("poster")
  expect(cards()).toEqual([])
  await press(templateCopy.clearFilters)
  expect(cards()).toHaveLength(4)
  expect(chosen()).toBe("All")
  expect(window.location.search).toBe("")
})

it("keeps the chosen category in sight when no template of the new product carries it", async () => {
  lists = mixed
  await community()
  await press("Strategy")
  await press("Pages")
  expect(cards()).toEqual([])
  expect(button("Strategy")?.getAttribute("aria-pressed")).toBe("true")
  await press(templateCopy.clearFilters)
  expect(cards()).toHaveLength(4)
})

it("puts a late answer in its own list, never in the one on screen", async () => {
  lists = mixed
  const pages = wait()
  listWaits = (body) => (body.product === "page" && body.scope === "community" ? pages.waiting : undefined)
  await community()
  await press("Pages")
  expect(host.querySelector('[data-loading="true"]')).not.toBeNull()
  await press("Decks")
  expect(cards()).toEqual(["d1", "d2"])
  await act(async () => pages.go())
  await settled()
  expect(cards()).toEqual(["d1", "d2"])
  await press("Pages")
  expect(cards()).toEqual(["p1", "p2"])
  expect(asked.filter((each) => each.body.product === "page")).toHaveLength(1)
})

it("adds a late next page to the list it was asked for while another product is on screen", async () => {
  more = [
    ...Array.from({ length: 26 }, (_, index) => summary(`p${String(index)}`, { product: "page" })),
    ...Array.from({ length: 26 }, (_, index) => summary(`d${String(index)}`)),
  ]
  const next = wait()
  listWaits = (body) => (body.product === "page" && body.after !== undefined ? next.waiting : undefined)
  await communityAt("?product=page")
  await press(templateCopy.loadMore)
  expect(button(templateCopy.loadingMore)?.disabled).toBe(true)
  await press("Decks")
  expect(cards()).toHaveLength(24)
  expect(button(templateCopy.loadMore)?.disabled).toBe(false)
  await act(async () => next.go())
  await settled()
  expect(cards()).toHaveLength(24)
  await press("Pages")
  expect(cards()).toHaveLength(26)
})

it("says when the pages did not load, keeps the rest of the gallery, and loads them on Try again", async () => {
  lists = mixed
  listFails = (body) => body.product === "page"
  await communityAt("?product=page")
  expect(host.textContent).toContain(templateCopy.loadFailedTitle)
  expect(chosen()).toBe("Pages")
  await press("All")
  expect(cards()).toHaveLength(4)
  expect(host.textContent).not.toContain(templateCopy.loadFailedTitle)
  await press("Pages")
  expect(host.textContent).toContain(templateCopy.loadFailedTitle)
  listFails = () => false
  await press(templateCopy.retry)
  expect(cards()).toEqual(["p1", "p2"])
})

it("opens a page's preview as a page, and a deck's preview as it was", async () => {
  await show(<TemplatePreviewPage id="p1" navigate={(path) => opened.push(path)} />)
  const kind = host.querySelector("aside [data-product-mark]")
  expect(kind?.textContent).toBe("Page")
  await press(templateCopy.useTemplate)
  expect(opened).toEqual(["/s/new-deck"])
  await act(async () => root.unmount())
  host.remove()
  await show(<TemplatePreviewPage id="c1" navigate={(path) => opened.push(path)} />)
  expect(host.querySelector("[data-product-mark]")).toBeNull()
})

it("marks a creator's single page template, and leaves a creator of decks as before", async () => {
  creatorTemplates = [summary("p1", { product: "page" })]
  await show(<CreatorProfilePage handle="ada-lovelace" navigate={() => undefined} />)
  expect(mark("p1")).toBe("Page")
  await act(async () => root.unmount())
  host.remove()
  creatorTemplates = [summary("c1")]
  await show(<CreatorProfilePage handle="ada-lovelace" navigate={() => undefined} />)
  expect(cards()).toEqual(["c1"])
  expect(host.querySelector("[data-product-mark]")).toBeNull()
})
