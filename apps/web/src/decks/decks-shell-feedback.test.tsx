import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>", {
  pretendToBeVisual: true,
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  Event: window.Event,
  KeyboardEvent: window.KeyboardEvent,
  PointerEvent: window.PointerEvent,
  MouseEvent: window.MouseEvent,
  DOMRect: window.DOMRect,
  MutationObserver: window.MutationObserver,
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  getComputedStyle: window.getComputedStyle.bind(window),
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { DecksShell } = await import("./decks-shell")
const { productVersion } = await import("@airdesign/catalog")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

it("opens Send feedback from the signed-in account menu", async () => {
  const host = window.document.body.firstElementChild
  if (!host) throw new Error("missing host")
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <DecksShell account={{ email: "person@example.com" }} onSignOut={() => {}}>
          <p>content</p>
        </DecksShell>,
      ),
    )
    const trigger = host.querySelector<HTMLButtonElement>("[data-slot='dropdown-menu-trigger']")
    if (!trigger) throw new Error("missing account trigger")
    await act(async () => {
      trigger.dispatchEvent(
        new window.PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerType: "mouse" }),
      )
      trigger.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }))
    })
    expect(trigger.getAttribute("aria-expanded")).toBe("true")
    const row = [...window.document.querySelectorAll<HTMLElement>("[role='menuitem']")].find(
      (item) => item.textContent === "Send feedback",
    )
    expect(row).toBeDefined()
    await act(async () => row?.click())
    expect(window.document.querySelector("[role='dialog'] [data-slot='dialog-title']")?.textContent).toBe(
      "Send feedback",
    )
  } finally {
    await act(async () => root.unmount())
  }
})

it("ends the signed-in account menu with the version this app was built at, as a quiet line and not an action", async () => {
  const host = window.document.body.firstElementChild
  if (!host) throw new Error("missing host")
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <DecksShell account={{ email: "person@example.com" }} onSignOut={() => {}}>
          <p>content</p>
        </DecksShell>,
      ),
    )
    const trigger = host.querySelector<HTMLButtonElement>("[data-slot='dropdown-menu-trigger']")
    if (!trigger) throw new Error("missing account trigger")
    await act(async () => {
      trigger.dispatchEvent(
        new window.PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerType: "mouse" }),
      )
      trigger.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }))
    })
    const line = window.document.querySelector<HTMLElement>("[data-product-version]")
    expect(line?.textContent).toBe(`Version ${productVersion}`)
    expect(line?.closest("[role='menuitem']")).toBeNull()
    expect(line?.parentElement?.lastElementChild).toBe(line)
  } finally {
    await act(async () => root.unmount())
  }
})
