import { act, createElement } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest"
import { useStoredMeshes } from "./stored-meshes"

let createRoot: typeof import("react-dom/client").createRoot
let root: Root | undefined
let close = () => {}

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" })
  close = () => window.close()
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
})

afterEach(async () => {
  if (root !== undefined) await act(async () => root?.unmount())
  root = undefined
  vi.useRealTimers()
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

const sofa = "d".repeat(64)
const lamp = "e".repeat(64)

it("asks again after a while for a stored model that was not uploaded yet, and never for one it read", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
  const asked: (readonly string[])[] = []
  const read = async (_deck: string, hashes: readonly string[]) => {
    asked.push(hashes)
    return new Map(hashes.filter((sha256) => sha256 === lamp).map((sha256) => [sha256, new Uint8Array([1])] as const))
  }
  function Probe() {
    useStoredMeshes("deck", [sofa, lamp], read)
    return null
  }
  const mount = createRoot(document.createElement("div"))
  root = mount
  await act(async () => mount.render(createElement(Probe)))
  expect(asked).toEqual([[sofa, lamp]])
  await act(async () => vi.advanceTimersByTime(30_000))
  expect(asked).toEqual([[sofa, lamp], [sofa]])
})
