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
