import type * as doom from "@airdesign/doom"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import { useDeckBlocks } from "./deck-blocks"

const loads: { readonly resolve: () => void; readonly reject: () => void }[] = []
const loaded = new Set<string>()

vi.mock("@airdesign/taste/browser", () => ({
  blocksOnDeck: () => ["kanban"],
  unloadedBlocks: (names: Iterable<string>) => [...names].filter((name) => !loaded.has(name)),
  loadBlocks: () =>
    new Promise<void>((resolve, reject) => {
      loads.push({
        resolve: () => {
          loaded.add("kanban")
          resolve()
        },
        reject: () => reject(new Error("offline")),
      })
    }),
}))

vi.mock("./refusal-told", () => ({ tellRefusal: () => undefined }))

type JsdomModule = {
  JSDOM: new (html: string, options?: { url?: string }) => { readonly window: Window & typeof globalThis }
}

let jsdom: JsdomModule | undefined

beforeAll(async () => {
  const jsdomName = "jsdom"
  jsdom = (await import(jsdomName)) as JsdomModule
})

const teardowns: (() => Promise<void> | void)[] = []

afterEach(async () => {
  for (const teardown of teardowns.splice(0).reverse()) await teardown()
  vi.unstubAllGlobals()
  loads.length = 0
  loaded.clear()
})

function openBlocks(): { readonly window: Window & typeof globalThis; readonly loading: () => boolean } {
  if (jsdom === undefined) throw new Error("jsdom")
  const { window } = new jsdom.JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/",
  })
  vi.stubGlobal("window", window)
  vi.stubGlobal("document", window.document)
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  const view = {} as doom.Doom
  const client = { view: () => view, subscribe: () => () => undefined }
  let shown = false
  function Probe() {
    shown = useDeckBlocks(client).loading
    return null
  }
  const root = createRoot(window.document.getElementById("root")!)
  act(() => root.render(<Probe />))
  teardowns.push(() => {
    act(() => root.unmount())
    window.close()
  })
  return { window, loading: () => shown }
}

it("a block load that fails after the browser came back online while it ran is tried again", async () => {
  const { window, loading } = openBlocks()
  expect(loads).toHaveLength(1)
  expect(loading()).toBe(true)

  await act(async () => {
    window.dispatchEvent(new window.Event("online"))
    loads[0]!.reject()
  })
  expect(loads).toHaveLength(2)
  expect(loading()).toBe(true)

  await act(async () => loads[1]!.resolve())
  expect(loading()).toBe(false)
})

it("a block load that fails while the browser stays offline waits for the browser to come back", async () => {
  const { window, loading } = openBlocks()
  await act(async () => loads[0]!.reject())
  expect(loads).toHaveLength(1)
  expect(loading()).toBe(false)

  await act(async () => {
    window.dispatchEvent(new window.Event("online"))
  })
  expect(loads).toHaveLength(2)
  expect(loading()).toBe(true)
})
