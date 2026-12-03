import { crashRoute } from "@airdesign/catalog"
import { act } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const origin = "https://studio.example"
let window: Window & typeof globalThis
let close = () => {}

beforeEach(async () => {
  const module = "jsdom"
  const { JSDOM } = await import(module)
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: `${origin}/` })
  window = dom.window
  close = () => dom.window.close()
  for (const [name, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
  }))
    vi.stubGlobal(name, value)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  close()
})

function thrown(type: string, line = 1): Error {
  const error = new Error("Could not open Q3 Board Plan for jane@example.com")
  error.name = type
  error.stack = `${type}: Could not open Q3 Board Plan\n    at open (${origin}/assets/index-B4x.js:${line}:9)`
  return error
}

function fail(error: unknown) {
  window.dispatchEvent(new window.ErrorEvent("error", { error }))
}

function reject(reason: unknown) {
  window.dispatchEvent(Object.assign(new window.Event("unhandledrejection"), { reason }))
}

it("sends each crash once per page load and at most ten in all", async () => {
  const { watchCrashes } = await import("./crash-report")
  const send = vi.fn()
  watchCrashes(window, send)
  fail(thrown("TypeError"))
  fail(thrown("TypeError"))
  reject(thrown("TypeError"))
  expect(send.mock.calls).toEqual([[{ type: "TypeError", stack: thrown("TypeError").stack, handled: false }]])
  fail(thrown("TypeError", 2))
  reject(thrown("RangeError"))
  for (let line = 3; line < 20; line += 1) fail(thrown("TypeError", line))
  expect(send).toHaveBeenCalledTimes(10)
})

it("sends a thrown value that is not an Error as a bare Error without a stack", async () => {
  const { watchCrashes } = await import("./crash-report")
  const send = vi.fn()
  watchCrashes(window, send)
  reject("jane@example.com")
  fail(undefined)
  expect(send.mock.calls).toEqual([[{ type: "Error", handled: false }]])
})

it("cuts a stack to the size the route reads", async () => {
  const { watchCrashes } = await import("./crash-report")
  const { crashStackLimit } = await import("@airdesign/catalog")
  const send = vi.fn()
  watchCrashes(window, send)
  const error = thrown("TypeError")
  error.stack = `${error.stack}\n${"    at deep (x.js:1:1)\n".repeat(1000)}`
  fail(error)
  expect(send.mock.calls[0]?.[0].stack).toHaveLength(crashStackLimit)
})

it("posts a component's crash to the route once, keeps React's console output, and ignores the answer", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 401 }))
  vi.stubGlobal("fetch", fetch)
  const logged = vi.spyOn(console, "error").mockImplementation(() => undefined)
  const reported = vi.fn()
  window.addEventListener("error", (event) => {
    reported(event.error)
    event.preventDefault()
  })
  const { watchCrashes } = await import("./crash-report")
  const { createRoot } = await import("react-dom/client")
  const crash = thrown("TypeError")
  function Broken(): never {
    throw crash
  }
  const root = createRoot(window.document.getElementById("root")!, watchCrashes(window))
  root.render(<Broken />)
  await vi.waitFor(() => expect(reported).toHaveBeenCalledWith(crash))
  expect(fetch.mock.calls).toEqual([
    [
      crashRoute.path,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "TypeError", stack: crash.stack, handled: false }),
        keepalive: true,
        credentials: "same-origin",
      },
    ],
  ])
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  await act(async () => root.unmount())
  logged.mockRestore()
})
