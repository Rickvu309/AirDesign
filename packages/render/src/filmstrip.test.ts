import { act, createElement, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Filmstrip } from "./index.js"

const hosts: { host: HTMLDivElement; root: Root }[] = []

afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const mounted of hosts.splice(0)) {
    await act(async () => {
      mounted.root.unmount()
    })
    mounted.host.remove()
  }
})

async function render(node: ReactNode): Promise<HTMLDivElement> {
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  hosts.push({ host, root })
  await act(async () => {
    root.render(node)
  })
  return host
}

function observerOf(): {
  readonly observed: Element[]
  readonly unobserved: Element[]
  readonly stats: { instances: number; disconnects: number }
  report(cell: Element, isIntersecting: boolean): Promise<void>
} {
  const observed: Element[] = []
  const unobserved: Element[] = []
  const stats = { instances: 0, disconnects: 0 }
  const callbacks = new Map<Element, IntersectionObserverCallback>()
  class FakeObserver {
    private readonly callback: IntersectionObserverCallback
    constructor(callback: IntersectionObserverCallback) {
      this.callback = callback
      stats.instances += 1
    }
    observe(cell: Element): void {
      observed.push(cell)
      callbacks.set(cell, this.callback)
    }
    disconnect(): void {
      stats.disconnects += 1
    }
    unobserve(cell: Element): void {
      unobserved.push(cell)
      callbacks.delete(cell)
    }
    takeRecords(): IntersectionObserverEntry[] {
      return []
    }
  }
  vi.stubGlobal("IntersectionObserver", FakeObserver)
  return {
    observed,
    unobserved,
    stats,
    async report(cell, isIntersecting) {
      const callback = callbacks.get(cell)
      if (callback === undefined) throw new Error("missing observer")
      await act(async () => {
        callback([{ target: cell, isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver)
      })
    },
  }
}

function framesOf(): { readonly frames: FrameRequestCallback[]; flush(index: number): Promise<void> } {
  const frames: FrameRequestCallback[] = []
  let nextFrame = 1
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    const id = nextFrame
    nextFrame += 1
    frames.push(callback)
    return id
  })
  vi.stubGlobal("cancelAnimationFrame", () => undefined)
  return {
    frames,
    async flush(index: number) {
      const draw = frames[index]
      if (draw === undefined) throw new Error("missing frame")
      await act(async () => {
        draw(0)
      })
    },
  }
}

describe("Filmstrip", () => {
  it("fifty thumbs stay mounted and unpainted until one is near", async () => {
    const { frames, flush } = framesOf()
    const { report, stats } = observerOf()
    const thumbs = Array.from({ length: 50 }, (_, index) =>
      createElement(Filmstrip, {
        key: index,
        width: 32,
        height: 18,
        paint: () => createElement("span", { "data-painted": String(index) }, `Mark ${index}`),
      }),
    )
    const host = await render(createElement("div", { "data-slide-list": true }, thumbs))
    expect(stats.instances).toBe(1)
    expect(host.querySelectorAll("[data-slide-thumb]")).toHaveLength(50)
    expect(host.querySelector("[data-painted]")).toBeNull()
    expect(frames).toHaveLength(0)
    const cell = host.querySelector("[data-slide-thumb]")
    if (!(cell instanceof HTMLElement)) throw new Error("missing thumb")
    expect(cell.style.contentVisibility).toBe("auto")
    expect(cell.style.containIntrinsicSize).toBe("auto 32px auto 18px")
    expect(cell.getAttribute("aria-hidden")).toBe("true")
    expect(cell.style.pointerEvents).toBe("none")
    await report(cell, false)
    expect(frames).toHaveLength(0)
    await report(cell, true)
    expect(frames).toHaveLength(1)
    expect(host.querySelector("[data-painted]")).toBeNull()
    await flush(0)
    expect(host.querySelector("[data-painted]")?.textContent).toBe("Mark 0")
    expect(host.querySelectorAll("[data-painted]")).toHaveLength(1)
  })

  it("shares one IntersectionObserver across 100 rows per root and cleans up on unmount", async () => {
    const { frames, flush } = framesOf()
    const { observed, unobserved, stats, report } = observerOf()
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    hosts.push({ host, root })
    const makeRows = (count: number) =>
      createElement(
        "div",
        { "data-slide-list": true },
        Array.from({ length: count }, (_, index) =>
          createElement(Filmstrip, {
            key: index,
            width: 32,
            height: 18,
            paint: () => createElement("span", { "data-painted": String(index) }, `Slide ${index}`),
          }),
        ),
      )

    await act(async () => {
      root.render(makeRows(100))
    })
    expect(stats.instances).toBe(1)
    expect(observed).toHaveLength(100)

    const cells = host.querySelectorAll("[data-slide-thumb]")
    await report(cells[42]!, true)
    expect(frames).toHaveLength(1)
    await flush(0)
    expect(host.querySelectorAll("[data-painted]")).toHaveLength(1)
    expect(host.querySelector('[data-painted="42"]')?.textContent).toBe("Slide 42")

    await act(async () => {
      root.render(makeRows(99))
    })
    expect(unobserved).toHaveLength(1)
    expect(stats.disconnects).toBe(0)

    await act(async () => {
      root.render(makeRows(0))
    })
    expect(unobserved).toHaveLength(100)
    expect(stats.disconnects).toBe(1)
  })

  it("uses separate shared observers for distinct slide lists", async () => {
    framesOf()
    const { stats } = observerOf()
    await render(
      createElement(
        "div",
        null,
        createElement(
          "div",
          { "data-slide-list": true },
          createElement(Filmstrip, { width: 32, height: 18, paint: () => null }),
          createElement(Filmstrip, { width: 32, height: 18, paint: () => null }),
        ),
        createElement(
          "div",
          { "data-slide-list": true },
          createElement(Filmstrip, { width: 32, height: 18, paint: () => null }),
        ),
      ),
    )
    expect(stats.instances).toBe(2)
  })

  it("a thumb that leaves view before the frame does not paint", async () => {
    const { frames, flush } = framesOf()
    const { report } = observerOf()
    const host = await render(
      createElement(Filmstrip, {
        width: 32,
        height: 18,
        paint: () => createElement("span", { "data-painted": "yes" }, "Slide"),
      }),
    )
    const cell = host.querySelector("[data-slide-thumb]")
    if (!(cell instanceof HTMLElement)) throw new Error("missing thumb")
    await report(cell, true)
    expect(frames).toHaveLength(1)
    await report(cell, false)
    await flush(0)
    expect(host.querySelector("[data-painted]")).toBeNull()
  })

  it("paints a thumb the list can see and clears it when the list cannot", async () => {
    const { frames, flush } = framesOf()
    const { observed, report } = observerOf()
    const host = await render(
      createElement(
        "div",
        { "data-slide-list": true },
        createElement(Filmstrip, {
          width: 32,
          height: 18,
          paint: () => createElement("span", { "data-painted": "yes" }, "Seen"),
        }),
      ),
    )
    expect(observed).toHaveLength(1)
    const cell = host.querySelector("[data-slide-thumb]")
    if (cell === null) throw new Error("missing thumb")
    await report(cell, false)
    expect(frames).toHaveLength(0)
    expect(host.querySelector("[data-painted]")).toBeNull()
    await report(cell, true)
    expect(frames).toHaveLength(1)
    await flush(0)
    expect(host.querySelector("[data-painted]")?.textContent).toBe("Seen")
    await report(cell, false)
    expect(host.querySelector("[data-painted]")).toBeNull()
  })

  it("attributes synchronous untargeted observe entries only to the observed cell", async () => {
    const { frames, flush } = framesOf()
    let seen = 0
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        private readonly tell: (entries: { isIntersecting: boolean }[]) => void
        constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
          this.tell = tell
        }
        observe() {
          seen += 1
          this.tell([{ isIntersecting: seen <= 2 }])
        }
        disconnect() {}
      },
    )
    const thumbs = Array.from({ length: 3 }, (_, index) =>
      createElement(Filmstrip, {
        key: index,
        width: 32,
        height: 18,
        paint: () => createElement("span", { "data-painted": String(index) }, `Slide ${index}`),
      }),
    )
    const host = await render(createElement("div", { "data-slide-list": true }, thumbs))
    expect(frames).toHaveLength(2)
    await flush(0)
    await flush(1)
    expect([...host.querySelectorAll("[data-painted]")].map((each) => each.getAttribute("data-painted"))).toEqual([
      "0",
      "1",
    ])
  })
})
