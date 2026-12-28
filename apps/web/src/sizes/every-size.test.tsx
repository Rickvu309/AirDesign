import { deckRoutes } from "@airdesign/catalog"
import { act, useRef, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { AiraNow, AiraRemote } from "@/aira/aira-remote"
import { EverySizePanel } from "./every-size-panel"
import { useEverySize } from "./use-every-size"

await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/s/ad" })
  for (const key of ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver"] as const)
    vi.stubGlobal(key, key === "window" ? window : window[key])
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
})

vi.mock("@/decks/thumbnail-paint", () => ({ deckThumbnail: async () => null }))

const file = (deck: string, w: number, h: number, copiedFrom?: string) => ({
  deck,
  name: `Ad ${deck}`,
  created: "2026-12-25T00:00:00.000Z",
  opened: null,
  edited: "2026-12-25T00:00:00.000Z",
  product: "page",
  size: { w, h },
  doom: { rev: 1 },
  ...(copiedFrom === undefined ? {} : { copiedFrom }),
})
const ad = file("ad", 1080, 1080)
const story = file("story", 1080, 1920, "ad")
const feed = file("feed", 1440, 1800, "ad")
const quiet: AiraNow = { count: 0, end: undefined, answering: false, settled: true, others: [], unfinished: [] }
const at = (deck: string, end: AiraNow["end"], more: Partial<AiraNow> = {}): AiraNow => ({
  count: 1,
  asked: aira.ask.mock.lastCall?.[0],
  end,
  answering: false,
  settled: end !== "working",
  others: [{ deck, run: `run-${deck}`, rev: 1 }],
  unfinished: end === "working" ? [] : [{ deck, run: `run-${deck}`, rev: 1 }],
  ...more,
})

let listed: readonly unknown[] | undefined
let trash: readonly unknown[]
let root: Root
let host: HTMLElement
let tell: (now: AiraNow) => void
const aira = {
  ask: vi.fn((_: string) => true),
  write: vi.fn(),
  focus: vi.fn(),
  stop: vi.fn(),
  attach: vi.fn(),
  wait: vi.fn(),
  ready: vi.fn(async () => ({})),
  takeBack: vi.fn(async () => "undone" as const),
} satisfies AiraRemote
const onAgent = vi.fn()
const go = vi.fn()

function Harness({ deck }: { readonly deck: string }) {
  const remote = useRef<AiraRemote>(aira)
  const [starts] = useState(true)
  const sizes = useEverySize({ deck, size: { w: 1080, h: 1080 }, remote, starts, onAgent, go })
  tell = sizes.onNow
  return sizes.open ? <EverySizePanel sizes={sizes} /> : <p>closed</p>
}

const shown = async (now?: AiraNow) => {
  await act(async () => {
    if (now !== undefined) tell(now)
  })
  return host.textContent
}
const button = (name: string) => {
  const found = [...host.querySelectorAll("button")].find((each) => (each.ariaLabel ?? each.textContent) === name)
  if (found === undefined) throw new Error(`no button ${name} in ${host.textContent}`)
  return found
}
const press = (name: string) => act(async () => button(name).click())
const box = (name: string) =>
  [...host.querySelectorAll("[role=checkbox]")].find((each) => each.textContent?.startsWith(name))
const open = (deck = "ad") => act(async () => root.render(<Harness deck={deck} />))

beforeEach(() => {
  listed = [ad]
  trash = []
  vi.stubGlobal("fetch", async (path: string) => {
    if (path !== deckRoutes.list.path || listed === undefined) return new Response("{}", { status: 500 })
    return new Response(JSON.stringify({ ok: true, account: { email: "ad@example.com" }, decks: listed, trash }), {
      headers: { "content-type": "application/json" },
    })
  })
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

it("asks Aira for the picked sizes only, then shows each one as it is made", async () => {
  await open()
  expect(box("Square")?.getAttribute("aria-checked")).toBe("true")
  await press("Make 10 sizes")
  expect(aira.ask).toHaveBeenCalledTimes(1)
  expect(aira.ask.mock.lastCall?.[0]).toContain("in 10 sizes")
  expect(aira.ask.mock.lastCall?.[0]).toContain("1080x1920")
  expect(await shown({ ...at("ad", "working"), others: [] })).toContain("Aira is looking at the first ad.")

  listed = [ad, story]
  expect(await shown(at("story", "working"))).toContain("0 of 10 sizes ready")
  listed = [ad, story, feed]
  expect(await shown(at("feed", "working"))).toContain("1 of 10 sizes ready")
  await press("Stop")
  expect(aira.stop).toHaveBeenCalled()
  const after = await shown(at("feed", "stopped"))
  expect(after).toContain("1 of 10 sizes ready")
  expect(after).toContain("You stopped Aira")
  expect(after).toContain("Not finished")

  await press("Make the other 9")
  expect(aira.ask.mock.lastCall?.[0]).toContain("Finish “Ad feed” first.")
  expect(aira.ask.mock.lastCall?.[0]).toContain("in 8 sizes")
})

it("leaves out a size that is not picked, and asks for a pick when none is", async () => {
  await open()
  for (const each of [...host.querySelectorAll("[role=checkbox]")].slice(1))
    await act(async () => (each as HTMLElement).click())
  await press("Make 1 size")
  expect(aira.ask.mock.lastCall?.[0]).toContain("in 1 size, each one as its own copy of this file: Story")
  expect(aira.ask.mock.lastCall?.[0]).not.toContain("1200x628")
})

it("says why when Aira fails, and offers her question when she asks one", async () => {
  await open()
  await press("Make 10 sizes")
  listed = [ad, story]
  expect(await shown(at("story", "working", { answering: true }))).toContain("Aira has a question")
  await shown(at("story", "failed"))
  await press("See why")
  expect(onAgent).toHaveBeenCalled()
  expect(host.textContent).toBe("closed")
})

it("hands the request over to write when Aira cannot take it", async () => {
  aira.ask.mockReturnValueOnce(false)
  await open()
  await press("Make 10 sizes")
  expect(aira.write).toHaveBeenCalledWith(aira.ask.mock.lastCall?.[0])
  expect(host.textContent).toBe("closed")
})

it("waits while Aira works on something else", async () => {
  await open()
  await shown({ ...quiet, count: 1, end: "working", settled: false })
  expect(button("Make 10 sizes").disabled).toBe(true)
})

it("offers the sizes again in a new chat, and never takes another request for its own", async () => {
  await open()
  await press("Make 10 sizes")
  listed = [ad, story]
  await shown(at("story", "done", { unfinished: [] }))
  await shown(quiet)
  expect(host.textContent).toContain("1 size ready")
  expect(await shown({ ...quiet, count: 1, asked: "Make it blue", end: "working", settled: false })).toContain(
    "1 size ready",
  )
})

it("still says a size is not finished after a reload, until someone changes it", async () => {
  listed = [ad, story, feed]
  await open()
  const later = { ...quiet, count: 2, asked: "Thanks", end: "done" } as const
  await shown({ ...later, unfinished: [{ deck: "feed", run: "run-feed", rev: 1 }] })
  expect(host.textContent).toContain("1 of 2 sizes ready")
  expect(button("Make the last one").disabled).toBe(false)
  listed = [ad, story, { ...feed, doom: { rev: 2 } }]
  await act(async () => window.dispatchEvent(new window.Event("focus")))
  expect(host.textContent).toContain("2 sizes ready")
})

it("keeps a size whose own first file is in the trash with the first ad", async () => {
  const tall = file("tall", 300, 600, "story")
  listed = [ad, tall]
  trash = [{ ...story, trashed: ad.edited }]
  await open()
  expect(host.textContent).toContain("1 size ready")
  expect(host.textContent).toContain("Tall")
})

it("goes to the first ad when a size of it is open, once Aira has finished there", async () => {
  listed = [ad, story]
  await open("story")
  await shown({ ...quiet, count: 1, asked: "Make it blue", end: "working", settled: false })
  go.mockClear()
  await shown({ ...quiet, count: 2, asked: "Make it red", end: "working", settled: false })
  expect(go).not.toHaveBeenCalled()
  await shown({ ...quiet, count: 2, asked: "Make it red", end: "done" })
  expect(go).toHaveBeenCalledWith("/s/ad?sizes=on")
})

it("offers another try when the files do not load", async () => {
  listed = undefined
  await open()
  expect(host.querySelector("[role=alert]")).not.toBeNull()
  listed = [ad, story]
  await press("Try again")
  expect(host.textContent).toContain("1 size ready")
})
