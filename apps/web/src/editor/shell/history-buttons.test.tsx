import { act } from "react"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

let window: Window & typeof globalThis
let createRoot: typeof import("react-dom/client").createRoot
let HistoryButtons: typeof import("./history-buttons").HistoryButtons

beforeAll(async () => {
  const module = "jsdom"
  const { JSDOM } = await import(module)
  window = new JSDOM("<!doctype html><html><body></body></html>").window
  for (const [name, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(name, value)
  createRoot = (await import("react-dom/client")).createRoot
  HistoryButtons = (await import("./history-buttons")).HistoryButtons
})

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

function pointer(type: string, pointerType: string, at = { x: 5, y: 5 }) {
  const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: at.x, clientY: at.y })
  Object.defineProperty(event, "pointerType", { value: pointerType })
  Object.defineProperty(event, "pointerId", { value: 7 })
  return event
}

async function shown() {
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const onHistory = vi.fn()
  const root = createRoot(host)
  await act(async () => root.render(<HistoryButtons onHistory={onHistory} />))
  const undo = host.querySelector<HTMLButtonElement>('[aria-label="Undo"]')
  if (undo === null) throw new Error("no Undo button")
  undo.getBoundingClientRect = () => new window.DOMRect(0, 0, 32, 32)
  const press = async (event: Event) => act(async () => void undo.dispatchEvent(event))
  return { onHistory, press, done: () => act(async () => root.unmount()) }
}

it("undoes when a finger lifts on Undo, even when the browser sends no click after a fling", async () => {
  const { onHistory, press, done } = await shown()
  await press(pointer("pointerdown", "touch"))
  await press(pointer("pointerup", "touch"))
  expect(onHistory).toHaveBeenCalledExactlyOnceWith("undo")
  await press(new window.MouseEvent("click", { bubbles: true, detail: 1 }))
  expect(onHistory).toHaveBeenCalledOnce()
  await done()
})

it("does nothing when the finger slides off Undo before it lifts", async () => {
  const { onHistory, press, done } = await shown()
  await press(pointer("pointerdown", "touch"))
  await press(pointer("pointerup", "touch", { x: 80, y: 5 }))
  expect(onHistory).not.toHaveBeenCalled()
  await done()
})

it("undoes once for a mouse click and for Enter after a tap that sent no click", async () => {
  const { onHistory, press, done } = await shown()
  await press(pointer("pointerdown", "mouse"))
  await press(pointer("pointerup", "mouse"))
  await press(new window.MouseEvent("click", { bubbles: true, detail: 1 }))
  expect(onHistory).toHaveBeenCalledOnce()
  await press(pointer("pointerdown", "touch"))
  await press(pointer("pointerup", "touch"))
  await press(new window.MouseEvent("click", { bubbles: true, detail: 0 }))
  expect(onHistory).toHaveBeenCalledTimes(3)
  await done()
})
