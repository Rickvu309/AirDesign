import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { useConversationFollow } from "./conversation-follow"

let createRoot: typeof import("react-dom/client").createRoot
let close: () => void
const resized: (() => void)[] = []

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>")
  close = () => window.close()
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class {
      constructor(changed: () => void) {
        resized.push(changed)
      }
      observe() {}
      disconnect() {}
    },
  }))
    vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

type Followed = ReturnType<typeof useConversationFollow>

function Log({ seen }: { readonly seen: (follow: Followed) => void }) {
  const follow = useConversationFollow("chat")
  seen(follow)
  return (
    <div ref={follow.viewport} onScroll={follow.onScroll} data-log>
      <div ref={follow.content} />
    </div>
  )
}

function scrolling(box: HTMLElement, clientHeight: number) {
  let height = clientHeight
  let top = 0
  Object.defineProperties(box, {
    clientHeight: { value: clientHeight },
    scrollHeight: { get: () => height },
    scrollTop: {
      get: () => top,
      set: (value: number) => {
        top = Math.max(0, Math.min(value, height - clientHeight))
      },
    },
  })
  return { grow: (to: number) => (height = to) }
}

it("keeps following when a reply grows the chat before the scroll that followed the last one is reported", async () => {
  const host = document.createElement("div")
  document.body.append(host)
  const root: Root = createRoot(host)
  let follow: Followed | undefined
  await act(async () => root.render(<Log seen={(each) => (follow = each)} />))
  const box = host.querySelector<HTMLElement>("[data-log]")!
  const log = scrolling(box, 300)
  log.grow(600)
  await act(async () => follow!.toLatest())
  expect(box.scrollTop).toBe(300)
  log.grow(800)
  await act(async () => {
    box.dispatchEvent(new window.Event("scroll"))
  })
  await act(async () => {
    for (const changed of resized) changed()
  })
  expect(box.scrollTop).toBe(500)
  expect(follow!.away).toBe(false)
  await act(async () => root.unmount())
})

it("stops following when the person scrolls up to read", async () => {
  const host = document.createElement("div")
  document.body.append(host)
  const root: Root = createRoot(host)
  let follow: Followed | undefined
  await act(async () => root.render(<Log seen={(each) => (follow = each)} />))
  const box = host.querySelector<HTMLElement>("[data-log]")!
  const log = scrolling(box, 300)
  log.grow(600)
  await act(async () => follow!.toLatest())
  box.scrollTop = 100
  await act(async () => {
    box.dispatchEvent(new window.Event("scroll"))
  })
  log.grow(800)
  await act(async () => {
    for (const changed of resized) changed()
  })
  expect(box.scrollTop).toBe(100)
  expect(follow!.away).toBe(true)
  await act(async () => root.unmount())
})
