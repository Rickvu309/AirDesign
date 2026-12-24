import { creatorRoutes, deckRoutes, templateRoutes as templateApi } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { act } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest"
import { templateCopy } from "@/copy/template-copy"
import { sampleDeck } from "@/samples/sample-slides"
import { CommunityPage, TemplateCard } from "@/templates/community-page"
import type { TemplateSummary } from "@/templates/listed-template"
import { TemplatePreview, TemplatePreviewPage } from "@/templates/template-preview-page"
import { samplePools, samplePreviewed } from "@/templates/template-sample"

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
const pages = 30
let more: TemplateSummary[] = []
const lists: Record<string, TemplateSummary[]> = {
  community: [summary("c1", { preview: fold }), summary("c2", { tags: ["Strategy"], preview: fold })],
  shared: [summary("s1", { visibility: "restricted", preview: fold })],
  mine: [summary("m1", { mine: true, deck: "source-deck" as never, rev: 4, publishedRev: null })],
}

let host: HTMLDivElement
let root: Root
let close: () => void
const asked: { path: string; body: Record<string, unknown> }[] = []
const opened: string[] = []
let useAnswer: object = { ok: true, deck: "new-deck" }
let creatorAnswers = true

function answer(path: string, body: Record<string, unknown>): object {
  if (path === templateApi.list.path && body.scope === "community" && more.length > 0) {
    const from = body.after === undefined ? 0 : more.findIndex((each) => each.template === body.after) + 1
    const page = more.slice(from, from + Number(body.limit))
    const next = from + page.length < more.length ? page.at(-1)?.template : undefined
    return { ok: true, templates: page, ...(next === undefined ? {} : { next }) }
  }
  if (path === templateApi.list.path) return { ok: true, templates: lists[String(body.scope)] ?? [] }
  if (path === templateApi.preview.path || path === templateApi.published.path)
    return { ok: true, template: body.template, rev: 1, fold }
  if (path === templateApi.get.path) return { ok: true, template: summary(String(body.template)) }
  if (path === templateApi.use.path) return useAnswer
  if (path === creatorRoutes.profile.path && !creatorAnswers) return { ok: false, refusal: "missing" }
  if (path === creatorRoutes.profile.path)
    return {
      ok: true,
      creator: { name: "Ada Lovelace", handle: "ada-lovelace", bio: null, templates: 2, uses: 4 },
      templates: [],
    }
  if (path === deckRoutes.list.path) return { ok: true, account: { email: "person@example.com" }, decks: [], trash: [] }
  return { ok: false, refusal: "missing" }
}

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/community" })
  close = () => window.close()
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    MouseEvent: window.MouseEvent,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (path, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
      asked.push({ path: String(path), body })
      return Response.json(answer(String(path), body))
    }),
  )
})

afterEach(async () => {
  if (root) await act(async () => root.unmount())
  host?.remove()
  asked.length = 0
  opened.length = 0
  useAnswer = { ok: true, deck: "new-deck" }
  creatorAnswers = true
  more = []
  window.history.replaceState(null, "", "/community")
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

async function show(page: React.ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(page))
  await act(async () => new Promise((settled) => setTimeout(settled, 20)))
}

const cards = () =>
  [...host.querySelectorAll<HTMLElement>("[data-template-card]")].map((card) => card.dataset.templateCard)
const tab = (id: string) => host.querySelector<HTMLButtonElement>(`[data-community-tab="${id}"]`)

it("lists Community templates, counts the other tabs, and paints each card from its list answer alone", async () => {
  await show(<CommunityPage navigate={(path) => opened.push(path)} />)
  expect(cards()).toEqual(["c1", "c2"])
  expect(tab("shared")?.textContent).toBe(`${templateCopy.sharedWithYou}1`)
  expect(tab("mine")?.textContent).toBe(`${templateCopy.yourTemplates}1`)
  expect(asked.some((each) => each.path === templateApi.preview.path)).toBe(false)
  expect(host.querySelectorAll("[data-template-card] [data-template-slide]")).toHaveLength(2)
  expect(asked.some((each) => each.path === templateApi.published.path)).toBe(false)
  const chips = [...host.querySelectorAll('[aria-label="Categories"] button')].map((chip) => chip.textContent)
  expect(chips).toEqual([templateCopy.allCategories, "Sales", "Strategy"])
  expect(host.querySelector('[data-template-card="c1"] a')?.getAttribute("href")).toBe("/t/c1")
})

it("says who shared a template, and opens the owner's own templates in the editor", async () => {
  await show(<CommunityPage navigate={(path) => opened.push(path)} />)
  await act(async () => tab("shared")?.click())
  await act(async () => new Promise((settled) => setTimeout(settled, 20)))
  expect(host.querySelector('[data-template-card="s1"]')?.textContent).toContain(templateCopy.sharedBy("Ada Lovelace"))
  expect(window.location.search).toBe("?tab=shared")
  await act(async () => tab("mine")?.click())
  expect(host.querySelector('[data-template-card="m1"] a')?.getAttribute("href")).toBe("/s/source-deck")
  expect(host.querySelector('[data-template-card="m1"] [data-access-badge="community"]')).not.toBeNull()
})

it("makes a new deck from the published template in one click and opens it", async () => {
  await show(<TemplatePreviewPage id="c1" navigate={(path) => opened.push(path)} />)
  expect(host.querySelectorAll('[role="option"]')).toHaveLength(doom.slidesOf(sampleDeck.doom).length)
  expect(host.querySelector('a[href="/u/ada-lovelace"]')?.textContent).toContain(templateCopy.templatesCount(2))
  const use = [...host.querySelectorAll("button")].find((button) => button.textContent === templateCopy.useTemplate)
  await act(async () => use?.click())
  expect(asked.filter((each) => each.path === templateApi.use.path).map((each) => each.body)).toEqual([
    { template: "c1", name: "Template c1" },
  ])
  expect(opened).toEqual(["/s/new-deck"])
})

it("keeps the person on the template when the new deck could not be made", async () => {
  useAnswer = { ok: false, refusal: "missing" }
  await show(<TemplatePreviewPage id="c1" navigate={(path) => opened.push(path)} />)
  const use = [...host.querySelectorAll("button")].find((button) => button.textContent === templateCopy.useTemplate)
  await act(async () => use?.click())
  expect(opened).toEqual([])
  expect(use?.textContent).toBe(templateCopy.useTemplate)
  expect(use?.disabled).toBe(false)
})

it("leaves out the creator's template count when their profile cannot be read, instead of saying 0", async () => {
  creatorAnswers = false
  await show(<TemplatePreviewPage id="c1" navigate={(path) => opened.push(path)} />)
  const card = host.querySelector('a[href="/u/ada-lovelace"]')
  expect(card?.textContent).toContain("Ada Lovelace")
  expect(card?.textContent).not.toContain(templateCopy.templatesCount(0))
})

it("pages through Community with the list's cursor, so templates past the first page are reachable", async () => {
  more = Array.from({ length: pages }, (_, index) => summary(`p${String(index)}`, { preview: fold }))
  await show(<CommunityPage navigate={(path) => opened.push(path)} />)
  expect(cards()).toHaveLength(24)
  const load = () => [...host.querySelectorAll("button")].find((button) => button.textContent === templateCopy.loadMore)
  await act(async () => load()?.click())
  await act(async () => new Promise((settled) => setTimeout(settled, 20)))
  expect(cards()).toHaveLength(pages)
  expect(load()).toBeUndefined()
  const listed = asked.filter((each) => each.path === templateApi.list.path && each.body.scope === "community")
  expect(listed.map((each) => each.body.after)).toEqual([undefined, "p23"])
})

const shapes = [
  { name: "a deck", size: { w: 1920, h: 1080 }, strip: 1 },
  { name: "a 4:3 deck", size: { w: 1440, h: 1080 }, strip: 1 },
  { name: "a Story", size: { w: 1080, h: 1920, product: "page" }, strip: 0.421875 },
  { name: "an A4 page", size: { w: 1414, h: 2000, product: "page" }, strip: 0.53025 },
  { name: "a Square", size: { w: 1080, h: 1080, product: "page" }, strip: 0.75 },
] as const

it.each(shapes)("frames $name at its own shape in the card, the preview and the film strip", ({ size, strip }) => {
  const { theme } = doom.deckOf(sampleDeck.doom)
  const file = doom.doomFromTree({ theme, size, slides: [{ children: [] }, { children: [] }] })
  const [listed] = samplePools.explore.templates
  const ratios = (markup: string) => [...markup.matchAll(/aspect-ratio:([\d.]+)/g)].map((found) => Number(found[1]))
  const card = renderToStaticMarkup(
    <TemplateCard template={{ ...listed!, preview: { doom: file.doom, slide: file.slides[0]! } }} tab="explore" />,
  )
  const preview = renderToStaticMarkup(
    <TemplatePreview
      template={{ ...samplePreviewed, doom: file.doom }}
      backHref="/community"
      creatorHref="/u/linh"
      link="/t/c1"
      using={false}
      onUse={() => undefined}
    />,
  )
  expect(ratios(card)).toEqual([size.w / size.h])
  expect(ratios(preview)).toEqual(Array.from({ length: 3 }, () => size.w / size.h))
  expect(Number(/--film-share:([\d.]+)/.exec(preview)?.[1])).toBeCloseTo(strip)
  expect(preview.includes("[justify-content:safe_center]")).toBe(size.h >= size.w)
})
