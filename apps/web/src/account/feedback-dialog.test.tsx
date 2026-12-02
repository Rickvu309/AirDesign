import { act } from "react"
import { afterAll, afterEach, expect, it, vi } from "vitest"
import { shortcutCopy } from "@/copy/shortcut-copy"

const copy = {
  title: "Send feedback",
  label: "What broke or felt off?",
  send: "Send",
  sending: "Sending…",
  sent: "Thanks for your feedback.",
  failed: "Unable to send. Try again.",
}
const { Enter, Escape } = shortcutCopy.keyNames
let root: import("react-dom/client").Root
let host: HTMLDivElement

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  MutationObserver: window.MutationObserver,
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)
const { createRoot } = await import("react-dom/client")
const { FeedbackDialog } = await import("./feedback-dialog")

afterEach(async () => {
  if (root) await act(async () => root.unmount())
  host?.remove()
  vi.useRealTimers()
})

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const button = (name: string) => {
  const found = [...window.document.querySelectorAll<HTMLButtonElement>("[role='dialog'] button")].find(
    (element) => element.textContent === name,
  )
  if (!found) throw new Error(name)
  return found
}

async function open(send: typeof fetch) {
  vi.stubGlobal("fetch", send)
  host = window.document.createElement("div")
  window.document.body.append(host)
  root = createRoot(host)
  const close = vi.fn()
  await act(async () => root.render(<FeedbackDialog source={{ page: "home" }} onClose={close} />))
  const box = window.document.querySelector("textarea")
  if (box === null) throw new Error(copy.label)
  const input = (text: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set?.call(box, text)
      box.dispatchEvent(new window.Event("input", { bubbles: true }))
    })
  const press = (key: string, init?: KeyboardEventInit) =>
    act(async () => {
      box.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }))
    })
  const click = (name: string) => act(async () => button(name).click())
  return { box, input, press, click, close }
}

it("disables Send for blank text, gives the box a visible label, and closes with Escape", async () => {
  const send = vi.fn<typeof fetch>()
  const { box, input, press, close } = await open(send)
  expect(window.document.querySelector("[role='dialog'] [data-slot='dialog-title']")?.textContent).toBe(copy.title)
  expect(box.labels?.[0]?.textContent).toBe(copy.label)
  expect(button(copy.send).disabled).toBe(true)
  await input(" \n ")
  await press(Enter, { ctrlKey: true })
  expect(send).not.toHaveBeenCalled()
  await press(Escape)
  expect(close).toHaveBeenCalledTimes(1)
})

it.each([{ ctrlKey: true }, { metaKey: true }])(
  "sends once through the shortcut, shows progress and then thanks the sender",
  async (modifier) => {
    let respond: (value: Response) => void = () => undefined
    const response = new Promise<Response>((resolve) => {
      respond = resolve
    })
    const send = vi.fn<typeof fetch>().mockReturnValue(response)
    const { box, input, press, close } = await open(send)
    await input("A report")
    await press(Enter)
    await press(Enter, { ...modifier, isComposing: true })
    expect(send).not.toHaveBeenCalled()
    await press(Enter, modifier)
    expect(box.readOnly).toBe(true)
    expect(button(copy.sending).getAttribute("aria-busy")).toBe("true")
    await press(Enter, modifier)
    expect(send).toHaveBeenCalledTimes(1)
    vi.useFakeTimers()
    await act(async () => respond(Response.json({ ok: true })))
    expect(window.document.querySelector("[role='status']")?.textContent).toBe(copy.sent)
    expect(close).not.toHaveBeenCalled()
    await act(async () => vi.runOnlyPendingTimersAsync())
    expect(close).toHaveBeenCalledTimes(1)
  },
)

it("keeps the report and lets it be retried after a failure", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(Response.json({ ok: true }))
  const { box, input, click } = await open(send)
  await input("Keep this")
  await click(copy.send)
  expect(window.document.querySelector("[role='alert']")?.textContent).toBe(copy.failed)
  expect(box.value).toBe("Keep this")
  expect(button(copy.send).disabled).toBe(false)
  await click(copy.send)
  expect(window.document.querySelector("[role='status']")?.textContent).toBe(copy.sent)
})

it.each(["edit", "reset"])("keeps the refused report and blocks another send until %s", async (unlock) => {
  const retry = new Date()
  retry.setDate(retry.getDate() + 1)
  retry.setHours(16, 29, 8, 0)
  const time = retry.toLocaleTimeString(undefined, { timeStyle: "short" })
  const note = "You can send feedback again on 2026-12-03 at 15:45:00 UTC."
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      Response.json({ ok: false, refusal: "limit", note, retryAt: retry.toISOString() }, { status: 429 }),
    )
  const { box, input, click, press } = await open(send)
  vi.useFakeTimers()
  await input("Keep this")
  await click(copy.send)
  expect(window.document.querySelector("[role='alert']")?.textContent).toBe(
    `You’ve reached the daily feedback limit. You can send another at ${time} ${retry.toDateString() === new Date().toDateString() ? "today" : "tomorrow"}.`,
  )
  expect(box.value).toBe("Keep this")
  expect(button(copy.send).disabled).toBe(true)
  await press(Enter, { ctrlKey: true })
  expect(send).toHaveBeenCalledTimes(1)
  if (unlock === "edit") await input("Updated report")
  else await act(async () => vi.advanceTimersByTimeAsync(retry.getTime() - Date.now()))
  expect(button(copy.send).disabled).toBe(false)
  expect(window.document.querySelector("[role='alert']")?.textContent).toBe("")
})
