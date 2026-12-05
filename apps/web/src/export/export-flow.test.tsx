import { emptyDoom } from "@airdesign/doom"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { useExport, type ExportFlow, type ExportTarget } from "./export-flow"

let root: Root
let close: () => void
let flow: ExportFlow

const target: ExportTarget = {
  name: "Plan",
  live: { view: () => emptyDoom, subscribe: () => () => undefined },
  slides: ["s:1", "s:2", "s:3"] as unknown as ExportTarget["slides"],
  current: 0,
  skipped: [false, false, false],
  assetUrl: () => undefined,
}

function Harness() {
  flow = useExport(target)
  return null
}

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>")
  close = () => window.close()
  for (const [key, value] of Object.entries({ window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true }))
    vi.stubGlobal(key, value)
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<Harness />))
})

afterAll(async () => {
  await act(async () => root.unmount())
  close()
  vi.unstubAllGlobals()
})

const run = () => flow.control.printing?.run ?? -1

it("marks each finished export once, until dismissed", async () => {
  expect(flow.exported).toBe(false)
  await act(async () => flow.control.print(flow.control.choice))
  expect(flow.exported).toBe(false)
  await act(async () => flow.control.printed(run()))
  expect(flow.exported).toBe(true)
  await act(async () => flow.dismissExported())
  expect(flow.exported).toBe(false)
  await act(async () => flow.control.print(flow.control.choice))
  await act(async () => flow.control.printed(run()))
  expect(flow.exported).toBe(true)
})

it("does not mark an export that failed", async () => {
  await act(async () => flow.dismissExported())
  await act(async () => flow.control.print(flow.control.choice))
  await act(async () => flow.control.fail(run(), "paint"))
  expect(flow.exported).toBe(false)
})
