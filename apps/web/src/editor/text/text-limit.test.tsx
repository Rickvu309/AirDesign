import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest"
import type { EditorClient } from "../deck-session/index"
import { refusalText } from "../deck-session/index"
import { useTextSession, type TextSession } from "./use-text-session"

const said = vi.hoisted(() => [] as string[])

vi.mock("../deck-session/index", async (original) => ({
  ...(await original<typeof import("../deck-session/index")>()),
  tellRefusal: (text: string) => said.push(text),
}))

let createRoot: typeof import("react-dom/client").createRoot
let close: () => void

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/s/abc" })
  close = () => window.close()
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    Event: window.Event,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

beforeEach(() => {
  said.length = 0
})

const person: doom.Author = { kind: "person", id: "tab" }
const box = { x: 40, y: 40, w: 400, h: 120, rotation: 0, flipH: false, flipV: false }

function textOf(paragraphs: number, spans = 0): doom.Text {
  const chars = Array.from({ length: paragraphs }, () => "abcd").join("\n")
  const ends = Array.from({ length: spans }, (_, at) => Math.round(((at + 1) * chars.length) / spans))
  return {
    chars,
    spans: [...new Set(ends)].map((end, at) => ({ end, ...(at % 2 === 0 ? { bold: true } : {}) })),
    paras: chars.split("\n").map(() => ({})),
    style: "body",
    resize: "height",
    alignV: "top",
  }
}

const noNotices: readonly never[] = []

function harness(text: doom.Text) {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [{ children: [{ type: "shape", name: "words", props: { box, text: textOf(1) } }] }],
  })
  const words = grown.ids.words!
  const json = doom.foldToJson(grown.doom) as { nodes: Record<string, { text?: unknown }> }
  json.nodes[words]!.text = text
  const fold = doom.readFold(json)!
  const pushed: doom.Write[][] = []
  let edits = 0
  const client = {
    subscribe: () => () => undefined,
    notices: () => noNotices,
    clearNotices: () => undefined,
    undo: () => ({ ok: false, reason: "nothing" }),
    push: (writes: readonly doom.Write[]) => {
      const once = `o:${String((edits += 1))}`
      const edit = doom.onTop(fold, { once, author: person, writes })
      const landed = doom.applyEdit(fold, { ...edit, rev: doom.rev(fold.rev + 1) })
      if (doom.isRefusal(landed)) return { ok: false, reason: "refused", refused: landed }
      pushed.push([...writes])
      return { ok: true, once, saved: Promise.resolve() }
    },
  } as unknown as EditorClient
  const latest: { current: TextSession | null } = { current: null }
  const slide = grown.slides[0]!
  function Probe() {
    latest.current = useTextSession(client, fold, null, slide)
    return null
  }
  const root: Root = createRoot(document.createElement("div"))
  const session = () => latest.current!
  const draft = () => session().session!.draft
  const painted = () =>
    doom.propOf(
      doom.viewOf(fold, [{ once: "text-preview", author: person, writes: session().preview }]).nodes.get(words),
      "text",
    )!
  const saved = () => pushed.flatMap((writes) => writes.filter((write) => write.prop === "text")).at(-1)?.value
  return { words, root, Probe, session, draft, painted, saved }
}

const told = (code: "text-paragraphs" | "text-spans", max: number) =>
  refusalText(doom.emptyDoom, {
    refused: "limit",
    prop: "text",
    expect: { code, max, has: max + 1 },
  })
const paragraphsTold = () => told("text-paragraphs", doom.limits.paragraphs)
const spansTold = () => told("text-spans", doom.limits.spans)

it("keeps typing after an Enter the paragraph limit refuses, with the text typed before it", async () => {
  const full = textOf(doom.limits.paragraphs)
  const { words, root, Probe, session, draft, painted, saved } = harness(full)
  await act(async () => root.render(<Probe />))
  await act(async () => session().begin(words, { kind: "end" }))
  const end = full.chars.length
  await act(async () => session().replace(end, end, "y", "typing"))
  await act(async () => session().replace(end + 1, end + 1, "\n"))
  const caret = [session().session!.anchor, session().session!.focus]
  await act(async () => session().replace(end + 1, end + 1, "x", "typing"))
  expect(painted().chars.endsWith("abcdyx")).toBe(true)
  expect(painted().paras).toHaveLength(doom.limits.paragraphs)
  expect(caret).toEqual([end + 1, end + 1])
  expect(said).toEqual([paragraphsTold()])
  await act(async () => session().flush())
  expect(saved()).toMatchObject({ chars: `${full.chars}yx` })
  await act(async () => session().step("undo"))
  expect(draft().chars).toBe(full.chars)
  await act(async () => root.unmount())
})

it("refuses pasting more paragraphs than a text holds and leaves the text and caret as they were", async () => {
  const { words, root, Probe, session, draft, painted } = harness(textOf(1))
  await act(async () => root.render(<Probe />))
  await act(async () => session().begin(words, { kind: "end" }))
  const lines = Array.from({ length: 300 }, (_, at) => `line ${String(at)}`).join("\n")
  await act(async () => session().replace(4, 4, lines))
  expect(draft().chars).toBe("abcd")
  expect([session().session!.anchor, session().session!.focus]).toEqual([4, 4])
  expect(said).toEqual([paragraphsTold()])
  await act(async () => session().replace(4, 4, "!", "typing"))
  expect(painted().chars).toBe("abcd!")
  await act(async () => root.unmount())
})

it("refuses a change of style past the span limit and keeps the text open for typing", async () => {
  const full = textOf(100, doom.limits.spans)
  const { words, root, Probe, session, draft, painted } = harness(full)
  await act(async () => root.render(<Probe />))
  await act(async () => session().begin(words, { kind: "end" }))
  await act(async () => session().select(2, 3))
  await act(async () => session().mark("italic"))
  expect(draft()).toEqual(full)
  expect([session().session!.anchor, session().session!.focus]).toEqual([2, 3])
  expect(said).toEqual([spansTold()])
  await act(async () => session().replace(3, 3, "z", "typing"))
  expect(painted().chars.startsWith("abczd")).toBe(true)
  await act(async () => root.unmount())
})

it("lets an old text over the paragraph limit be edited down and back to what it held", async () => {
  const old = textOf(doom.limits.paragraphs + 100)
  const { words, root, Probe, session, draft } = harness(old)
  await act(async () => root.render(<Probe />))
  await act(async () => session().begin(words, { kind: "end" }))
  const end = old.chars.length
  await act(async () => session().replace(end - 5, end, "", "deleting"))
  expect(draft().paras).toHaveLength(old.paras.length - 1)
  await act(async () => session().replace(end - 5, end - 5, "\n"))
  expect(draft().paras).toHaveLength(old.paras.length)
  await act(async () => session().replace(end - 4, end - 4, "\n"))
  expect(draft().paras).toHaveLength(old.paras.length)
  expect(said).toEqual([paragraphsTold()])
  await act(async () => root.unmount())
})
