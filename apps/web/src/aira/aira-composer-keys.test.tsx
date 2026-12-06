import { act, createRef } from "react"
import { afterAll, afterEach, expect, it, vi } from "vitest"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>", {
  pretendToBeVisual: true,
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { AiraComposer } = await import("@/aira/aira-composer")
const { AiraActivity } = await import("@/aira/aira-activity")
const { airaCopy } = await import("@/copy/aira-copy")

let unmount = () => {}

afterEach(() => {
  unmount()
})

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

function mount() {
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  unmount = () => {
    act(() => root.unmount())
    host.remove()
  }
  return { host, root }
}

function composer(working: boolean, onSend: () => void) {
  return (
    <AiraComposer
      plan={null}
      target={undefined}
      onRemoveTarget={() => undefined}
      answering={false}
      draft="Make the title shorter"
      working={working}
      blocked={undefined}
      field={createRef()}
      files={[]}
      reading={false}
      fileError={undefined}
      dropping={false}
      onFiles={() => undefined}
      onRemove={() => undefined}
      onDraft={() => undefined}
      onSend={onSend}
      onStop={() => undefined}
      onFocusChange={() => undefined}
    />
  )
}

function sendWith(how: "key" | "click") {
  const { host, root } = mount()
  let working = false
  const onSend = () => {
    working = true
  }
  act(() => root.render(composer(working, onSend)))
  act(() => {
    if (how === "key") {
      host
        .querySelector("textarea")
        ?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
    } else {
      host.querySelector<HTMLButtonElement>(`[aria-label="${airaCopy.send}"]`)?.click()
    }
  })
  expect(working).toBe(true)
  act(() => root.render(composer(working, onSend)))
  return host
}

it("swaps Send for Stop at once when Enter sends, keeping the orbit", () => {
  const host = sendWith("key")
  const stop = host.querySelector('[aria-label="Stop"]')
  expect(stop).not.toBeNull()
  expect(stop?.classList.contains("aira-morph-in")).toBe(false)
  expect(host.querySelector(".aira-morph-out")).toBeNull()
  expect(host.querySelector("[data-aira-orbit]")).not.toBeNull()
})

it("morphs Send into Stop when Send is clicked", () => {
  const host = sendWith("click")
  expect(host.querySelector('[aria-label="Stop"]')?.classList.contains("aira-morph-in")).toBe(true)
  expect(host.querySelector(".aira-morph-out")).not.toBeNull()
})

it("fades the status words in once, then rolls only when they change", () => {
  const { host, root } = mount()
  act(() => root.render(<AiraActivity phase="waiting" />))
  expect(host.querySelector(".aira-phase-first")?.textContent).toBe(airaCopy.thinking)
  expect(host.querySelector(".aira-phase-in")).toBeNull()
  act(() => root.render(<AiraActivity phase="waiting" />))
  expect(host.querySelector(".aira-phase-in")).toBeNull()
  act(() => root.render(<AiraActivity phase="reconnecting" />))
  expect(host.querySelector(".aira-phase-in")?.textContent).toBe(airaCopy.reconnecting)
  expect(host.querySelector(".aira-phase-out")?.textContent).toBe(airaCopy.thinking)
})
