import { act } from "react"
import { afterAll, afterEach, expect, it, vi } from "vitest"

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
const { startMessenger, stopMessenger } = await import("@/account/messenger")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

afterEach(async () => act(async () => stopMessenger(window.document)))

const show = vi.fn()
const unreadCallbacks: ((count: number) => void)[] = []
const sdk = {
  default: vi.fn(),
  show,
  update: vi.fn(),
  shutdown: vi.fn(),
  onUnreadCountChange: (callback: (count: number) => void) => {
    unreadCallbacks.push(callback)
  },
}

async function boot() {
  await act(async () =>
    startMessenger({
      appId: "n4l1ah7n",
      color: "primary-strong",
      send: async () => new Response(JSON.stringify({ token: "jwt" })),
      load: async () => sdk,
    }),
  )
}

async function openMenu(host: Element) {
  const trigger = host.querySelector<HTMLButtonElement>("[data-slot='dropdown-menu-trigger']")
  if (!trigger) throw new Error("missing account trigger")
  await act(async () => {
    trigger.dispatchEvent(
      new window.PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerType: "mouse" }),
    )
    trigger.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }))
  })
  return trigger
}

const helpRow = () => window.document.querySelector<HTMLElement>("[data-messenger-action]")

async function rendered(run: (host: Element) => Promise<void>) {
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
    await run(host)
  } finally {
    await act(async () => root.unmount())
  }
}

it("leaves Get help out of the account menu until the Messenger has booted", async () => {
  await rendered(async (host) => {
    await openMenu(host)
    expect(helpRow()).toBeNull()
    expect(window.document.querySelector("[data-feedback-action]")).not.toBeNull()
  })
})

it("opens the Messenger from Get help, just above Send feedback", async () => {
  await boot()
  await rendered(async (host) => {
    await openMenu(host)
    const row = helpRow()
    expect(row?.textContent).toBe("Get help")
    expect(row?.nextElementSibling?.hasAttribute("data-feedback-action")).toBe(true)
    expect(window.document.querySelector("[data-messenger-unread]")).toBeNull()
    await act(async () => row?.click())
    expect(show).toHaveBeenCalledOnce()
  })
})

it("marks the account button and Get help with a dot while a reply is unread", async () => {
  await boot()
  await rendered(async (host) => {
    await act(async () => unreadCallbacks.at(-1)?.(1))
    const trigger = await openMenu(host)
    expect(trigger.querySelector("[data-messenger-unread]")).not.toBeNull()
    expect(trigger.getAttribute("aria-label")).toBe("Person, person@example.com, New reply")
    expect(helpRow()?.querySelector("[data-messenger-unread]")).not.toBeNull()
    expect(helpRow()?.getAttribute("aria-label")).toBe("Get help, New reply")
    await act(async () => unreadCallbacks.at(-1)?.(0))
    expect(trigger.querySelector("[data-messenger-unread]")).toBeNull()
    expect(helpRow()?.hasAttribute("aria-label")).toBe(false)
  })
})
