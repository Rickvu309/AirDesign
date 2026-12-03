import * as Sentry from "@sentry/react"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>").window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)
vi.stubGlobal(
  "fetch",
  vi.fn(async () =>
    Response.json({ ok: true, account: { email: "ada@example.com", name: "Ada", format: "standard" } }),
  ),
)

const { createRoot } = await import("react-dom/client")
const { AccountProfile } = await import("./account-profile")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

it("names the signed-in person to Sentry once the account loads", async () => {
  const root = createRoot(window.document.querySelector("div")!)
  await act(async () => root.render(<AccountProfile>deck home</AccountProfile>))
  await vi.waitFor(() =>
    expect(Sentry.getIsolationScope().getUser()).toEqual({ email: "ada@example.com", username: "Ada" }),
  )
  await act(async () => root.unmount())
})
