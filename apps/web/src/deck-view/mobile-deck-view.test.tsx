import { deckFormat } from "@airdesign/catalog"
import { doomFromTree, type Edit } from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { memoryDoomRemote, type DeckStatus, type DoomRemote } from "@airdesign/live"
import { act, lazy, Suspense } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, onTestFinished, vi } from "vitest"
import { airaStarters, airaFileCopy } from "@/copy/aira-copy"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { productCopy } from "@/copy/product-copy"
import { slideViewCopy } from "@/copy/slide-view-copy"
import { DeckSaveLine } from "./deck-save-line"
import "./mobile-deck-view"

const id = "quarterly"
const deck: Parameters<typeof doomFromTree>[0] = {
  theme: testTheme,
  name: "Quarterly review",
  slides: [
    {
      children: [
        {
          type: "shape",
          name: "Growth",
          props: {
            box: { x: 0, y: 0, w: 500, h: 300, rotation: 0, flipH: false, flipV: false },
            geometry: { kind: "preset", name: "rect" },
            fills: [{ kind: "solid", color: { var: "accent1" } }],
          },
        },
      ],
    },
    { children: [] },
    { children: [] },
  ],
}
const grown = doomFromTree(deck)

const MobileDeckView = lazy(() => import("./mobile-deck-view"))

let host: HTMLDivElement
let root: Root
let browser: Window & typeof globalThis
let inSight = Infinity

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", { url: `http://localhost/s/${id}` }).window
  Object.defineProperties(browser.HTMLElement.prototype, {
    clientWidth: { value: 360 },
    clientHeight: { value: 220 },
    scrollIntoView: { value: () => undefined },
    animate: { value: () => ({ finished: Promise.resolve(), cancel: () => undefined }) },
  })
  Object.defineProperty(browser, "matchMedia", {
    value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    configurable: true,
  })
  for (const [key, value] of Object.entries({
    window: browser,
    location: browser.location,
    document: browser.document,
    navigator: browser.navigator,
    HTMLElement: browser.HTMLElement,
    HTMLInputElement: browser.HTMLInputElement,
    HTMLTextAreaElement: browser.HTMLTextAreaElement,
    Element: browser.Element,
    Node: browser.Node,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IntersectionObserver: class {
      private readonly tell: (entries: { isIntersecting: boolean }[]) => void
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        this.tell = tell
      }
      observe(cell: Element) {
        const slides = [...host.querySelectorAll("[data-phone-slide-grid] li")]
        this.tell([{ isIntersecting: slides.findIndex((each) => each.contains(cell)) < inSight }])
      }
      disconnect() {}
    },
    requestAnimationFrame: (run: FrameRequestCallback) => {
      run(0)
      return 1
    },
    cancelAnimationFrame: () => undefined,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: vi.fn<typeof fetch>(async () => new Response("{}", { status: 500 })),
  }))
    vi.stubGlobal(key, value)
})

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

afterAll(() => {
  browser.close()
  vi.unstubAllGlobals()
})

function button(name: string): HTMLButtonElement {
  const found = host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
  if (found === null) throw new Error(`Missing button ${name}`)
  return found
}

const shownSlide = () => host.querySelector("[data-phone-slide] [data-view-slide]")?.getAttribute("data-view-slide")
const chip = () => host.querySelector("[data-aira-target]")?.textContent
const click = async (at: HTMLElement) => act(async () => at.click())

function holdUprightTablet() {
  const screen = browser.document.documentElement
  Object.defineProperties(screen, {
    clientWidth: { value: 768, configurable: true },
    clientHeight: { value: 1024, configurable: true },
  })
  const fine = browser.matchMedia
  Object.defineProperty(browser, "matchMedia", {
    value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
    configurable: true,
  })
  onTestFinished(() => {
    Reflect.deleteProperty(screen, "clientWidth")
    Reflect.deleteProperty(screen, "clientHeight")
    Object.defineProperty(browser, "matchMedia", { value: fine, configurable: true })
  })
}

async function open(remote: DoomRemote = memoryDoomRemote(grown.edit)) {
  expect((await remote.create({ deck: id })).ok).toBe(true)
  await act(async () =>
    root.render(
      <Suspense>
        <MobileDeckView id={id} remote={remote} onSignIn={() => undefined} />
      </Suspense>,
    ),
  )
  await vi.waitFor(
    async () => {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
      expect(host.querySelector("[data-phone-slide] [data-view-slide]")).not.toBeNull()
    },
    { timeout: 10_000 },
  )
}

it.each([
  ["deck", "No deck to show yet"],
  ["page", "This file has no pages to show."],
] as const)(
  "says what an open %s with nothing in it is missing, and leads back to all files",
  async (product, said) => {
    const bare = doomFromTree({ theme: testTheme, name: "Poster", slides: [] })
    const deck = bare.edit.writes.find((write) => "prop" in write && write.prop === "name")?.node
    const edit = {
      ...bare.edit,
      writes: [...bare.edit.writes, { node: deck, prop: "product", value: product }],
    } as Edit
    const remote = memoryDoomRemote(edit)
    expect((await remote.create({ deck: id })).ok).toBe(true)
    await act(async () =>
      root.render(
        <Suspense>
          <MobileDeckView id={id} remote={remote} onSignIn={() => undefined} />
        </Suspense>,
      ),
    )
    await vi.waitFor(
      async () => {
        await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
        expect(host.querySelector("[data-phone-slide] main")?.textContent).toBe(said)
      },
      { timeout: 10_000 },
    )
    expect(host.querySelector("header a")?.getAttribute("aria-label")).toBe("Back to files")
  },
)

it("opens the deck with its name, save status, slide and the Ask Aira field sent the slide", async () => {
  await open()
  expect(host.querySelector("h1")?.textContent).toBe("Quarterly review")
  expect(host.querySelector("[data-save-status]")?.textContent).toBe(productCopy.saved)
  expect(shownSlide()).toBe(grown.slides[0])
  expect(host.textContent).toContain(deckViewCopy.counter(1, 3))
  expect(host.querySelector(`textarea[aria-label]`)).not.toBeNull()
  expect(chip()).toBe(airaFileCopy.deck.targetSlide(1))
  for (const starter of airaStarters.deck.selection) expect(host.textContent).toContain(starter)
})

it("sends the slide shown to Aira as the person steps through the deck", async () => {
  await open()
  await click(button(slideViewCopy.deck.nextSlide))
  expect(shownSlide()).toBe(grown.slides[1])
  expect(chip()).toBe(airaFileCopy.deck.targetSlide(2))
})

it("says page for a file whose own document says it is a page file", async () => {
  const product = { node: grown.edit.writes[0]!.node, prop: "product", value: "page" } as const
  await open(memoryDoomRemote({ ...grown.edit, writes: [...grown.edit.writes, product] }))
  await click(button("Next page"))
  expect(chip()).toMatch(/^Page \d$/)
})

it("offers no editing by hand: a tap on the slide picks nothing and nothing can be typed into it", async () => {
  await open()
  const painted = host.querySelector<HTMLElement>("[data-phone-slide] [data-view-slide]")
  if (painted === null) throw new Error("no slide")
  await click(painted)
  expect(host.querySelector("[data-view-selected]")).toBeNull()
  expect(host.querySelector("[data-phone-slide] [contenteditable]")).toBeNull()
})

it("opens every slide in a grid and returns to the slide the person taps", async () => {
  await open()
  await click(button(slideViewCopy.deck.gridView))
  const grid = host.querySelector("[data-phone-slide-grid]")
  expect(grid?.querySelectorAll("li")).toHaveLength(3)
  await click(button(slideViewCopy.deck.slideName(3, 3)))
  expect(host.querySelector("[data-phone-slide-grid]")).toBeNull()
  expect(shownSlide()).toBe(grown.slides[2])
  expect(chip()).toBe(airaFileCopy.deck.targetSlide(3))
})

it("paints only the grid's slides in sight, so a slow line is not spent on the rest", async () => {
  inSight = 2
  onTestFinished(() => void (inSight = Infinity))
  await open()
  await click(button(slideViewCopy.deck.gridView))
  const painted = [...host.querySelectorAll("[data-phone-slide-grid] [data-view-slide]")]
  expect(painted.map((each) => each.getAttribute("data-view-slide"))).toEqual(grown.slides.slice(0, 2))
  expect(button(slideViewCopy.deck.slideName(3, 3))).not.toBeNull()
})

it.each([
  { name: "a Story", size: { w: 1080, h: 1920, product: "page" }, stage: ["114px", "203px"], cell: ["94px", "167px"] },
  {
    name: "an A4 page",
    size: { w: 1414, h: 2000, product: "page" },
    stage: ["144px", "204px"],
    cell: ["118px", "167px"],
  },
  {
    name: "a Square",
    size: { w: 1080, h: 1080, product: "page" },
    stage: ["204px", "204px"],
    cell: ["158px", "158px"],
  },
  { name: "a wide deck", size: { w: 1920, h: 1080 }, stage: ["360px", "203px"], cell: ["158px", "89px"] },
  { name: "a 4:3 deck", size: { w: 1440, h: 1080 }, stage: ["272px", "204px"], cell: ["158px", "119px"] },
] as const)("shows $name whole above Aira, and a full row of them in the grid", async ({ size, stage, cell }) => {
  await open(memoryDoomRemote(doomFromTree({ ...deck, size }).edit))
  const drawn = (at: string) => {
    const style = host.querySelector<HTMLElement>(`${at} [data-view-slide]`)?.style
    return [style?.width, style?.height]
  }
  expect(drawn("[data-phone-slide]")).toEqual(stage)
  await click(button(slideViewCopy.deck.gridView))
  expect(drawn("[data-phone-slide-grid]")).toEqual(cell)
})

it("says how to edit by hand only where turning the screen sideways gives the editor", async () => {
  await open()
  expect(host.querySelector("[data-turn-sideways]")).toBeNull()
  await act(async () => root.unmount())
  root = createRoot(host)
  holdUprightTablet()
  await open()
  expect(host.querySelector("[data-turn-sideways]")?.textContent).toBe(deckViewCopy.turnSideways)
})

it("shows offline saving with an icon as well as words", async () => {
  Object.defineProperty(browser.navigator, "onLine", { value: false, configurable: true })
  onTestFinished(() => {
    Reflect.deleteProperty(browser.navigator, "onLine")
  })
  const status: DeckStatus = { kind: "offline" }
  await act(async () =>
    root.render(
      <DeckSaveLine
        client={{ status: () => status, subscribe: () => () => undefined, clearNotices: () => undefined }}
      />,
    ),
  )
  const line = host.querySelector("[data-save-status]")
  expect(line?.textContent).toBe(productCopy.savedOffline)
  expect(line?.querySelector("svg")).not.toBeNull()
})

async function openSignedOut(onSignIn: () => void) {
  const remote = memoryDoomRemote(grown.edit)
  const signedOut = { ...remote, open: async () => ({ ok: false, refusal: "session" }) as const }
  await act(async () =>
    root.render(
      <Suspense>
        <MobileDeckView id={id} remote={signedOut} onSignIn={onSignIn} />
      </Suspense>,
    ),
  )
}

it("shows a signed-out visitor the sign-in page when the deck is not shared by link", async () => {
  vi.mocked(fetch).mockImplementationOnce(async () => new Response('{"ok":false,"refusal":"deck"}', { status: 404 }))
  const onSignIn = vi.fn()
  await openSignedOut(onSignIn)
  await vi.waitFor(() => expect(host.querySelector('[data-guest-page="closed"]')).not.toBeNull(), { timeout: 10_000 })
  expect(vi.mocked(fetch).mock.calls.at(-1)?.[0]).toBe(`/decks/guest/fold?deck=${id}`)
  expect(onSignIn).not.toHaveBeenCalled()
})

it("sends a signed-out visitor to sign in when the guest read fails", async () => {
  const onSignIn = vi.fn()
  await openSignedOut(onSignIn)
  await vi.waitFor(() => expect(onSignIn).toHaveBeenCalledOnce(), { timeout: 10_000 })
})

it("waits for the person to stop typing to Aira before it reloads onto newer code, then says so", async () => {
  vi.stubGlobal("sessionStorage", browser.sessionStorage)
  browser.sessionStorage.setItem("airdesign.reloaded-for", `${String(deckFormat)} `)
  onTestFinished(() => browser.sessionStorage.clear())
  const shared = memoryDoomRemote(grown.edit)
  let deployed = false
  const newer = { ok: false, refusal: "newer" } as const
  const remote: DoomRemote = {
    ...shared,
    since: async (body, signal) => {
      const answer = await shared.since(body, signal)
      return deployed ? newer : answer
    },
  }
  await open(remote)
  const field = host.querySelector<HTMLTextAreaElement>("textarea[aria-label]")
  if (field === null) throw new Error("no Ask Aira field")
  await act(async () => field.focus())
  deployed = true
  await act(async () => {
    await shared.edit({
      deck: id,
      edit: {
        once: "elsewhere",
        author: { kind: "person", id: "other" },
        writes: [{ node: grown.slides[0]!, prop: "name", value: "Moved" }],
      },
    })
  })
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))
  expect(host.querySelector("[data-phone-newer]")).toBeNull()
  await act(async () => field.blur())
  await vi.waitFor(
    () => expect(host.querySelector("[data-phone-newer]")?.textContent).toContain(productCopy.newerVersion),
    {
      timeout: 5_000,
    },
  )
})
