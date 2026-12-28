import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import type { EditorClient } from "../deck-session/index"
import { useTextSession, type TextSession } from "./use-text-session"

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

const box = { x: 40, y: 40, w: 400, h: 120, rotation: 0, flipH: false, flipV: false }
const grown = doom.doomFromTree({
  theme: testTheme,
  slides: [
    { children: [{ type: "shape", name: "title", props: { box, text: doom.textFromMarkdown("Hi", "body") } }] },
    { children: [] },
  ],
})
const [first, second] = grown.slides as [doom.NodeId, doom.NodeId]
const title = grown.ids.title!
const noNotices: readonly never[] = []

function harness() {
  const pushed: doom.Write[][] = []
  const client = {
    subscribe: () => () => undefined,
    notices: () => noNotices,
    clearNotices: () => undefined,
    undo: () => ({ ok: false, reason: "nothing" }),
    push: (writes: readonly doom.Write[]) => {
      pushed.push([...writes])
      return { ok: true, once: `o:${String(pushed.length)}`, saved: Promise.resolve() }
    },
  } as unknown as EditorClient
  const latest: { current: TextSession | null } = { current: null }
  function Probe({ slide }: { readonly slide: doom.NodeId }) {
    latest.current = useTextSession(client, grown.doom, null, slide)
    return null
  }
  const root: Root = createRoot(document.createElement("div"))
  return { pushed, latest, root, Probe }
}

it("choosing another slide ends the open text session and pushes its leave writes", async () => {
  const { pushed, latest, root, Probe } = harness()
  await act(async () => root.render(<Probe slide={first} />))
  await act(async () => latest.current!.begin(title, { kind: "all" }))
  await act(async () => latest.current!.replace(0, 2, ""))
  expect(latest.current!.session?.node).toBe(title)
  await act(async () => root.render(<Probe slide={second} />))
  expect(latest.current!.session).toBeNull()
  expect(pushed.flat()).toContainEqual({ node: title, prop: "parent", value: null })
  await act(async () => root.unmount())
})

it("choosing another slide pushes text typed on the slide left", async () => {
  const { pushed, latest, root, Probe } = harness()
  await act(async () => root.render(<Probe slide={first} />))
  await act(async () => latest.current!.begin(title, { kind: "end" }))
  await act(async () => latest.current!.replace(2, 2, " there"))
  await act(async () => root.render(<Probe slide={second} />))
  expect(latest.current!.session).toBeNull()
  expect(pushed.flat().find((write) => write.prop === "text")?.value).toMatchObject({ chars: "Hi there" })
  await act(async () => root.unmount())
})

it("rendering the same slide again keeps the open text session", async () => {
  const { pushed, latest, root, Probe } = harness()
  await act(async () => root.render(<Probe slide={first} />))
  await act(async () => latest.current!.begin(title, { kind: "end" }))
  await act(async () => root.render(<Probe slide={first} />))
  expect(latest.current!.session?.node).toBe(title)
  expect(pushed).toEqual([])
  await act(async () => root.unmount())
})

it("new text keeps the size it was started at, whether typed or pasted", async () => {
  const { latest, root, Probe } = harness()
  await act(async () => root.render(<Probe slide={first} />))
  const created = { id: doom.nodeId("n:900"), parent: { id: first, at: "a5" as never }, box }
  await act(async () => latest.current!.beginNew(created, "widthAndHeight", 56))
  await act(async () => latest.current!.replace(0, 0, "Big"))
  expect(latest.current!.session?.draft.spans).toEqual([{ end: 3, size: 56 }])
  await act(async () => latest.current!.beginNew(created, "widthAndHeight", 56))
  const slice = { ...doom.textFromMarkdown("Pasted", "body") }
  await act(async () => latest.current!.paste(0, 0, slice))
  expect(latest.current!.session?.draft.spans).toEqual([{ end: 6, size: 56 }])
  await act(async () => latest.current!.paste(0, 6, slice))
  expect(latest.current!.session?.draft.spans).toEqual([{ end: 6, size: 56 }])
  await act(async () => latest.current!.paste(6, 6, slice))
  expect(latest.current!.session?.draft.spans).toEqual([{ end: 12, size: 56 }])
  await act(async () => latest.current!.step("undo"))
  await act(async () => latest.current!.step("undo"))
  await act(async () => latest.current!.step("undo"))
  expect(latest.current!.session?.draft.chars).toBe("")
  await act(async () => latest.current!.replace(0, 0, "Again"))
  expect(latest.current!.session?.draft.spans).toEqual([{ end: 5, size: 56 }])
  await act(async () => latest.current!.beginNew(created, "widthAndHeight"))
  await act(async () => latest.current!.replace(0, 0, "Plain"))
  expect(latest.current!.session?.draft.spans).toEqual([])
  await act(async () => root.unmount())
})

it("applies inline marks, size, color, weight, style, align, alignV, and list on the active session with live preview", async () => {
  const { pushed, latest, root, Probe } = harness()
  await act(async () => root.render(<Probe slide={first} />))
  await act(async () => latest.current!.begin(title, { kind: "end" }))
  await act(async () => latest.current!.replace(0, 2, "Key point\nSecond line"))
  await act(async () => latest.current!.select(0, 3))

  const beforeSync = latest.current!.session!.sync
  await act(async () => latest.current!.format({ kind: "mark", mark: "bold", on: true }))
  expect(latest.current!.session!.sync).toBe(beforeSync + 1)
  await act(async () => latest.current!.format({ kind: "mark", mark: "italic", on: true }))
  await act(async () => latest.current!.format({ kind: "mark", mark: "underline", on: true }))
  await act(async () => latest.current!.format({ kind: "mark", mark: "strike", on: true }))

  const red: doom.Color = { var: "accent1" }
  const syncBeforeColor = latest.current!.session!.sync
  await act(async () => latest.current!.format({ kind: "color", color: red }))
  expect(latest.current!.session!.sync).toBe(syncBeforeColor)
  await act(async () => latest.current!.format({ kind: "size", size: 48 }))
  expect(latest.current!.session!.sync).toBe(syncBeforeColor)

  await act(async () => latest.current!.format({ kind: "weight", weight: 600, italic: false }))

  const previewText = latest.current!.preview.find((write) => write.prop === "text")?.value as doom.Text
  expect(previewText.chars).toBe("Key point\nSecond line")
  expect(previewText.spans).toEqual([
    { end: 3, bold: false, italic: false, underline: true, strike: true, color: red, size: 48, font: "Inter SemiBold" },
    { end: 21 },
  ])

  await act(async () => latest.current!.select(10, 16))
  await act(async () => latest.current!.format({ kind: "align", align: "right" }))
  await act(async () => latest.current!.format({ kind: "list", list: "bullets" }))
  await act(async () => latest.current!.format({ kind: "alignV", alignV: "center" }))
  expect(latest.current!.session!.draft.paras).toEqual([{}, { align: "right", list: "bullet" }])
  expect(latest.current!.session!.draft.alignV).toBe("center")

  await act(async () => latest.current!.format({ kind: "list", list: "numbers" }))
  expect(latest.current!.session!.draft.paras[1]).toEqual({ align: "right", list: "number" })
  await act(async () => latest.current!.format({ kind: "list", list: "none" }))
  expect(latest.current!.session!.draft.paras[1]).toEqual({ align: "right" })

  await act(async () => latest.current!.format({ kind: "style", style: "heading" }))
  expect(latest.current!.session!.draft.style).toBe("heading")
  expect(latest.current!.session!.draft.spans[0]).toEqual({
    end: 3,
    italic: false,
    underline: true,
    strike: true,
    color: red,
  })

  await act(async () => latest.current!.finish())
  const committed = pushed.flat().findLast((write) => write.prop === "text")?.value as doom.Text
  expect(committed.chars).toBe("Key point\nSecond line")
  expect(committed.style).toBe("heading")
  expect(committed.alignV).toBe("center")
  expect(committed.paras).toEqual([{}, { align: "right" }])
  expect(committed.spans[0]).toEqual({ end: 3, italic: false, underline: true, strike: true, color: red })
  await act(async () => root.unmount())
})

it("applies collapsed caret pending marks to subsequently typed text and preserves them across block controls", async () => {
  const { latest, root, Probe } = harness()
  await act(async () => root.render(<Probe slide={first} />))
  await act(async () => latest.current!.begin(title, { kind: "end" }))
  await act(async () => latest.current!.select(2, 2))

  const blue: doom.Color = { var: "accent2" }
  await act(async () => latest.current!.format({ kind: "mark", mark: "bold", on: true }))
  await act(async () => latest.current!.format({ kind: "color", color: blue }))
  await act(async () => latest.current!.format({ kind: "size", size: 28 }))
  await act(async () => latest.current!.format({ kind: "align", align: "center" }))
  expect(latest.current!.session!.pending).toEqual({ bold: true, color: blue, size: 28 })

  await act(async () => latest.current!.replace(2, 2, " there"))
  expect(latest.current!.session!.draft.chars).toBe("Hi there")
  expect(latest.current!.session!.draft.spans).toEqual([{ end: 2 }, { end: 8, bold: true, color: blue, size: 28 }])
  expect(latest.current!.session!.draft.paras).toEqual([{ align: "center" }])
  await act(async () => root.unmount())
})

it("preserves partial-range formatting across rapid typing within 700ms idle flush and undoes cleanly inside the session", async () => {
  vi.useFakeTimers()
  try {
    const { pushed, latest, root, Probe } = harness()
    await act(async () => root.render(<Probe slide={first} />))
    await act(async () => latest.current!.begin(title, { kind: "end" }))
    await act(async () => latest.current!.replace(0, 2, "Key point", "typing"))

    vi.advanceTimersByTime(200)
    await act(async () => latest.current!.select(0, 3))
    await act(async () => latest.current!.format({ kind: "mark", mark: "bold", on: true }))
    await act(async () => latest.current!.format({ kind: "color", color: { var: "accent1" } }))
    await act(async () => latest.current!.select(9, 9))
    await act(async () => latest.current!.replace(9, 9, "!", "typing"))

    expect(pushed).toEqual([])
    await act(async () => {
      vi.advanceTimersByTime(700)
    })
    expect(pushed.length).toBe(1)
    const flushed = pushed[0]!.find((write) => write.prop === "text")?.value as doom.Text
    expect(flushed.chars).toBe("Key point!")
    expect(flushed.spans).toEqual([{ end: 3, bold: true, color: { var: "accent1" } }, { end: 10 }])

    await act(async () => latest.current!.step("undo"))
    expect(latest.current!.session!.draft.chars).toBe("Key point")
    expect(latest.current!.session!.draft.spans).toEqual([
      { end: 3, bold: true, color: { var: "accent1" } },
      { end: 9 },
    ])

    await act(async () => latest.current!.step("undo"))
    expect(latest.current!.session!.draft.spans).toEqual([{ end: 3, bold: true }, { end: 9 }])

    await act(async () => latest.current!.step("undo"))
    expect(latest.current!.session!.draft.spans).toEqual([])

    await act(async () => latest.current!.step("redo"))
    expect(latest.current!.session!.draft.spans).toEqual([{ end: 3, bold: true }, { end: 9 }])
    await act(async () => root.unmount())
  } finally {
    vi.useRealTimers()
  }
})
