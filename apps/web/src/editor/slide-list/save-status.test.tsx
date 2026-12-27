import type { DeckStatus } from "@airdesign/live"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { productCopy } from "@/copy/product-copy"
import type { SaveSource, Saving } from "@/editing/save-shown"
import { openedAs } from "@/lib/testing/opened-as"
import { GridHead, SidebarHead } from "./editor-chrome"
import { LiveSaveStatus } from "./save-status"

let domWindow: Window & typeof globalThis
let root: Root | null = null

beforeAll(async () => {
  const jsdomName = "jsdom"
  const { JSDOM } = await import(jsdomName)
  domWindow = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  const shared: [string, unknown][] = [
    ["window", domWindow],
    ["document", domWindow.document],
    ["HTMLElement", domWindow.HTMLElement],
    ["Element", domWindow.Element],
    ["Node", domWindow.Node],
    ["Event", domWindow.Event],
    ["IS_REACT_ACT_ENVIRONMENT", true],
  ]
  for (const [name, value] of shared) vi.stubGlobal(name, value)
})

afterEach(() => {
  if (root !== null) {
    act(() => root?.unmount())
    root = null
  }
  domWindow.document.body.innerHTML = ""
  vi.useRealTimers()
})

afterAll(() => {
  vi.unstubAllGlobals()
})

function makeClient(initial: DeckStatus) {
  let current = initial
  const listeners = new Set<() => void>()
  return {
    client: {
      status: () => current,
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    },
    setStatus(next: DeckStatus) {
      current = next
      for (const listener of listeners) listener()
    },
  }
}

function mount(source: SaveSource, className?: string) {
  const host = domWindow.document.createElement("div")
  domWindow.document.body.append(host)
  root = createRoot(host)
  act(() => {
    root?.render(<LiveSaveStatus source={source} {...(className === undefined ? {} : { className })} />)
  })
  return host
}

function sampleSource(sample: Saving): SaveSource {
  return { client: makeClient(sample.status).client, sample }
}

function statusNode(host: HTMLElement): HTMLElement {
  const node = host.querySelector<HTMLElement>("[data-save-status]")
  if (node === null) throw new Error("Missing [data-save-status]")
  return node
}

describe("LiveSaveStatus", () => {
  it("stays sr-only and calm when saved", () => {
    const host = mount(sampleSource({ status: { kind: "saved" }, online: true }))
    const node = statusNode(host)
    expect(node.getAttribute("role")).toBe("status")
    expect(node.getAttribute("data-save-status")).toBe("saved")
    expect(node.textContent).toBe(productCopy.saved)
    expect(node.className).toContain("sr-only")
    expect(node.querySelector("svg")).toBeNull()
  })

  it("visibly renders a status pill when offline", () => {
    const host = mount(sampleSource({ status: { kind: "offline" }, online: false }))
    const node = statusNode(host)
    expect(node.getAttribute("data-save-status")).toBe("offline")
    expect(node.textContent).toBe(productCopy.savedOffline)
    expect(node.getAttribute("title")).toBe(productCopy.savedOffline)
    expect(node.className).not.toContain("sr-only")
    expect(node.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true")
  })

  it("visibly renders a status pill when the server is unreachable or failing", () => {
    for (const kind of ["failing", "blocked", "offline"] as const) {
      const host = mount(sampleSource({ status: { kind }, online: true }))
      const node = statusNode(host)
      expect(node.getAttribute("data-save-status")).toBe("unreached")
      expect(node.textContent).toBe(productCopy.savedUnreached)
      expect(node.getAttribute("title")).toBe(productCopy.savedUnreached)
      expect(node.className).not.toContain("sr-only")
      expect(node.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true")
      act(() => root?.unmount())
      root = null
      host.remove()
    }
  })

  it("visibly renders a danger-styled status pill when unsaved", () => {
    const host = mount(sampleSource({ status: { kind: "set-aside", edits: 1, tooLarge: false }, online: true }))
    const node = statusNode(host)
    expect(node.getAttribute("data-save-status")).toBe("unsaved")
    expect(node.textContent).toBe(productCopy.unsaved)
    expect(node.className).not.toContain("sr-only")
    expect(node.className).toContain("text-danger-text")
    expect(node.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true")
  })

  it("stays calm while saving under 3s, then visibly renders with motion-safe spinner after 3s", () => {
    vi.useFakeTimers()
    const { client, setStatus } = makeClient({ kind: "saving" })
    const host = mount({ client })

    expect(statusNode(host).getAttribute("data-save-status")).toBe("saving")
    expect(statusNode(host).className).toContain("sr-only")

    act(() => {
      vi.advanceTimersByTime(2_999)
    })
    expect(statusNode(host).className).toContain("sr-only")

    act(() => {
      vi.advanceTimersByTime(1)
    })
    const visible = statusNode(host)
    expect(visible.className).not.toContain("sr-only")
    expect(visible.textContent).toBe(productCopy.saving)
    const svg = visible.querySelector("svg")
    expect(svg?.getAttribute("aria-hidden")).toBe("true")
    expect(svg?.getAttribute("class")).toContain("motion-safe:animate-spin")

    act(() => {
      setStatus({ kind: "saved" })
    })
    expect(statusNode(host).getAttribute("data-save-status")).toBe("saved")
    expect(statusNode(host).className).toContain("sr-only")
  })

  it("cancels the saving timer when saved arrives before 3s and never flashes visible", () => {
    vi.useFakeTimers()
    const { client, setStatus } = makeClient({ kind: "saving" })
    const host = mount({ client })

    act(() => {
      vi.advanceTimersByTime(1_500)
      setStatus({ kind: "saved" })
    })
    expect(statusNode(host).className).toContain("sr-only")

    act(() => {
      vi.advanceTimersByTime(5_000)
    })
    expect(statusNode(host).getAttribute("data-save-status")).toBe("saved")
    expect(statusNode(host).className).toContain("sr-only")
  })

  it("returns automatically to calm sr-only when reconnected and synced", () => {
    const { client, setStatus } = makeClient({ kind: "failing" })
    const host = mount({ client })
    expect(statusNode(host).getAttribute("data-save-status")).toBe("unreached")
    expect(statusNode(host).className).not.toContain("sr-only")

    act(() => {
      setStatus({ kind: "saved" })
    })
    expect(statusNode(host).getAttribute("data-save-status")).toBe("saved")
    expect(statusNode(host).className).toContain("sr-only")
  })

  it("cleans up pending saving timer on unmount", () => {
    vi.useFakeTimers()
    const { client } = makeClient({ kind: "saving" })
    mount({ client })
    expect(vi.getTimerCount()).toBe(1)

    act(() => root?.unmount())
    root = null
    expect(vi.getTimerCount()).toBe(0)
  })

  it("resets the 3s saving delay after leaving and re-entering saving", () => {
    vi.useFakeTimers()
    const { client, setStatus } = makeClient({ kind: "saving" })
    const host = mount({ client })

    act(() => {
      vi.advanceTimersByTime(3_000)
    })
    expect(statusNode(host).className).not.toContain("sr-only")

    act(() => {
      setStatus({ kind: "offline" })
    })
    expect(statusNode(host).getAttribute("data-save-status")).toBe("unreached")
    expect(statusNode(host).className).not.toContain("sr-only")

    act(() => {
      setStatus({ kind: "saving" })
    })
    expect(statusNode(host).getAttribute("data-save-status")).toBe("saving")
    expect(statusNode(host).className).toContain("sr-only")

    act(() => {
      vi.advanceTimersByTime(2_999)
    })
    expect(statusNode(host).className).toContain("sr-only")

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(statusNode(host).className).not.toContain("sr-only")
  })

  it("renders visibly in SidebarHead and GridHead when offline and stays sr-only when saved", () => {
    const host = domWindow.document.createElement("div")
    domWindow.document.body.append(host)
    root = createRoot(host)

    act(() => {
      root?.render(
        openedAs(
          "deck",
          <>
            <SidebarHead title="Deck" save={sampleSource({ status: { kind: "offline" }, online: false })} />
            <GridHead
              title="Deck"
              save={sampleSource({ status: { kind: "failing" }, online: true })}
              canAdd
              onAdd={() => undefined}
              onSlides={() => undefined}
            />
          </>,
        ),
      )
    })

    const pills = [...host.querySelectorAll<HTMLElement>("[data-save-status]")]
    expect(pills).toHaveLength(2)
    expect(pills[0]?.getAttribute("data-save-status")).toBe("offline")
    expect(pills[0]?.className).not.toContain("sr-only")
    expect(pills[1]?.getAttribute("data-save-status")).toBe("unreached")
    expect(pills[1]?.className).not.toContain("sr-only")

    act(() => {
      root?.render(
        openedAs(
          "deck",
          <>
            <SidebarHead title="Deck" save={sampleSource({ status: { kind: "saved" }, online: true })} />
            <GridHead
              title="Deck"
              save={sampleSource({ status: { kind: "saved" }, online: true })}
              canAdd
              onAdd={() => undefined}
              onSlides={() => undefined}
            />
          </>,
        ),
      )
    })

    const saved = [...host.querySelectorAll<HTMLElement>("[data-save-status]")]
    expect(saved).toHaveLength(2)
    expect(saved[0]?.className).toContain("sr-only")
    expect(saved[1]?.className).toContain("sr-only")
  })
})
