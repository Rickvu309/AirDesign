import { act, memo, type ReactNode } from "react"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"

const jsdomModule = "jsdom"
const { JSDOM } = await import(jsdomModule)
const win: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
}).window

let rafId = 0
const rafQueue = new Map<number, FrameRequestCallback>()
const scheduleRaf = (cb: FrameRequestCallback) => {
  const id = ++rafId
  rafQueue.set(id, cb)
  return id
}
const cancelRaf = (id: number) => {
  rafQueue.delete(id)
}
const flushRaf = () => {
  const due = [...rafQueue.values()]
  rafQueue.clear()
  for (const cb of due) cb(16)
}

for (const [name, value] of Object.entries({
  window: win,
  document: win.document,
  navigator: win.navigator,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  Event: win.Event,
  InputEvent: win.InputEvent,
  KeyboardEvent: win.KeyboardEvent,
  FocusEvent: win.FocusEvent,
  PointerEvent: win.MouseEvent,
  getComputedStyle: win.getComputedStyle.bind(win),
  devicePixelRatio: 1,
  Path2D: class {},
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
  requestAnimationFrame: scheduleRaf,
  cancelAnimationFrame: cancelRaf,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

Reflect.set(win, "requestAnimationFrame", scheduleRaf)
Reflect.set(win, "cancelAnimationFrame", cancelRaf)
Reflect.set(win, "matchMedia", () => ({
  matches: true,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
}))

let stageRenders = 0
vi.mock("@/aira/aira-stage/aira-stage", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/aira/aira-stage/aira-stage")>()
  const Orig = original.AiraStage as unknown as {
    readonly $$typeof: symbol
    readonly type: (props: Record<string, unknown>) => ReactNode
    readonly compare: ((prev: Record<string, unknown>, next: Record<string, unknown>) => boolean) | null
  }
  const counted = memo((props: Record<string, unknown>): ReactNode => {
    stageRenders += 1
    return Orig.type(props)
  }, Orig.compare ?? undefined)
  return { ...original, AiraStage: counted }
})

let priorExchangeRenders = 0
let activeExchangeRenders = 0
vi.mock("@/aira/aira-reply", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/aira/aira-reply")>()
  const Orig = original.ExchangeView as unknown as {
    readonly $$typeof: symbol
    readonly type: (props: Record<string, unknown>) => ReactNode
  }
  const counted = memo((props: Record<string, unknown>): ReactNode => {
    const exchange = props.exchange as { asked: string }
    if (exchange.asked.startsWith("Prior ")) priorExchangeRenders += 1
    else activeExchangeRenders += 1
    return Orig.type(props)
  })
  return { ...original, ExchangeView: counted }
})

const { createRoot } = await import("react-dom/client")
const { AiraPanel } = await import("@/aira/aira-panel")
const { nextTurn } = await import("@/aira/aira-turn")
const { airaChat } = await import("@/aira/aira-loop")
const { airaCopy } = await import("@/copy/aira-copy")
const { OpenProduct } = await import("@/lib/open-product")

const origRect = win.HTMLElement.prototype.getBoundingClientRect
const origCanvasCtx = win.HTMLCanvasElement.prototype.getContext
let rectReads = 0

function stubDomGeometry() {
  rectReads = 0
  win.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    rectReads += 1
    return {
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 360,
      bottom: 600,
      width: 360,
      height: 600,
      toJSON: () => "",
    }
  }
  Reflect.set(win.HTMLCanvasElement.prototype, "getContext", () => {
    const paper = { fillStyle: "black", measureText: (text: string) => ({ width: text.length * 7 }) }
    return new Proxy(paper, { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) })
  })
}

let cleanup = () => {}

afterEach(() => {
  cleanup()
  cleanup = () => {}
  rafQueue.clear()
  win.HTMLElement.prototype.getBoundingClientRect = origRect
  Reflect.set(win.HTMLCanvasElement.prototype, "getContext", origCanvasCtx)
})

afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  vi.unstubAllGlobals()
  win.close()
})

const usage = { used: 1, allowed: 100, resets: "2026-12-31T00:00:00Z" }

describe("Aira rAF text delta batching", () => {
  it("coalesces burst text chunks per animation frame without losing text", async () => {
    const encoder = new TextEncoder()
    const chunks: string[] = []
    let expected = ""
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        for (let frame = 0; frame < 10; frame += 1) {
          for (let part = 0; part < 20; part += 1) {
            const word = `w${String(frame)}_${String(part)} `
            expected += word
            controller.enqueue(encoder.encode(`${JSON.stringify({ type: "text", text: word })}\n`))
          }
          await new Promise<void>((resolve) => {
            setTimeout(() => {
              flushRaf()
              resolve()
            }, 0)
          })
        }
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({
              type: "end",
              ok: true,
              stop: "end_turn",
              content: [{ type: "text", text: expected }],
              usage,
            })}\n`,
          ),
        )
        controller.close()
      },
    })

    const fakeFetch: typeof fetch = async () =>
      new Response(stream, { status: 200, headers: { "content-type": "application/x-ndjson" } })

    const turned = await nextTurn(
      fakeFetch,
      "ask-1",
      "deck-1",
      { messages: [], requestAt: 0 },
      new AbortController().signal,
      (event) => {
        if (event.type === "text") chunks.push(event.text)
      },
    )

    expect(turned.kind).toBe("replied")
    expect(chunks).toHaveLength(10)
    expect(chunks.join("")).toBe(expected)
  })

  it("flushes buffered text immediately before tool events and on stream end without waiting for rAF", async () => {
    const encoder = new TextEncoder()
    const events: string[] = []
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: "text", text: "Hello " })}\n`))
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: "text", text: "world" })}\n`))
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: "tool-start", id: "t1", name: "execute" })}\n`))
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: "text", text: "Trailing" })}\n`))
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({
              type: "end",
              ok: true,
              stop: "end_turn",
              content: [{ type: "text", text: "Hello worldTrailing" }],
              usage,
            })}\n`,
          ),
        )
        controller.close()
      },
    })

    const fakeFetch: typeof fetch = async () =>
      new Response(stream, { status: 200, headers: { "content-type": "application/x-ndjson" } })

    await nextTurn(fakeFetch, "ask-2", "deck-1", { messages: [], requestAt: 0 }, new AbortController().signal, (ev) => {
      if (ev.type === "text") events.push(`text:${ev.text}`)
      else if (ev.type === "tool-start" || ev.type === "tool") events.push(`${ev.type}:${ev.id}`)
    })

    expect(events).toEqual(["text:Hello world", "tool-start:t1", "text:Trailing"])
    expect(rafQueue.size).toBe(0)
  })
})

const fakeUndo = async () => ({ undone: true, kept: [], later: [], left: [], waiting: [] })

describe("Aira mid-run queueing and memoized panel rendering", () => {
  it("queues a follow-up via the mid-run submit button without aborting the active run", () => {
    stubDomGeometry()
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    cleanup = () => {
      act(() => root.unmount())
      host.remove()
    }

    const workingChat = {
      ...airaChat("deck-1"),
      exchanges: [
        {
          asked: "Build a 5-slide deck",
          steps: [{ kind: "text" as const, text: "Working on slides..." }],
          runs: [],
          end: "working" as const,
        },
      ],
    }

    act(() => {
      root.render(
        <OpenProduct value="deck">
          <AiraPanel
            deck="deck-1"
            hidden={false}
            online={false}
            undo={fakeUndo}
            start={{ chat: workingChat, draft: "Add a summary slide", activity: { phase: "writing" } }}
          />
        </OpenProduct>,
      )
    })

    const submit = host.querySelector<HTMLButtonElement>(`button[type="submit"][aria-label="${airaCopy.addToRequest}"]`)
    const stop = host.querySelector<HTMLButtonElement>('button[aria-label="Stop"]')
    expect(submit).not.toBeNull()
    expect(stop).not.toBeNull()

    act(() => {
      submit?.click()
    })

    const queue = host.querySelector("[data-aira-queue]")
    expect(queue?.textContent).toContain("Add a summary slide")
    expect(host.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe("")
    expect(host.querySelector('button[aria-label="Stop"]')).not.toBeNull()
    expect(host.querySelector('button[type="submit"]')).toBeNull()
  })

  it("skips re-rendering prior exchanges and AiraStage layout reads during mid-run typing", () => {
    stubDomGeometry()
    const priorExchanges = Array.from({ length: 14 }, (_, i) => ({
      asked: `Prior ${String(i)}`,
      steps: [{ kind: "text" as const, text: `Reply ${String(i)}` }],
      runs: [],
      end: "done" as const,
    }))
    const workingChat = {
      ...airaChat("deck-1"),
      exchanges: [
        ...priorExchanges,
        {
          asked: "Active streaming request",
          steps: [{ kind: "text" as const, text: "Streaming..." }],
          runs: [],
          end: "working" as const,
        },
      ],
    }

    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    cleanup = () => {
      act(() => root.unmount())
      host.remove()
    }

    act(() => {
      root.render(
        <OpenProduct value="deck">
          <AiraPanel
            deck="deck-1"
            hidden={false}
            online={false}
            undo={fakeUndo}
            start={{ chat: workingChat, draft: "", activity: { phase: "writing" } }}
          />
        </OpenProduct>,
      )
    })

    priorExchangeRenders = 0
    activeExchangeRenders = 0
    stageRenders = 0
    rectReads = 0

    const textarea = host.querySelector("textarea")!
    const setNativeValue = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value")!.set!
    for (let i = 1; i <= 30; i += 1) {
      act(() => {
        setNativeValue.call(textarea, "a".repeat(i))
        textarea.dispatchEvent(new win.Event("input", { bubbles: true }))
      })
    }

    expect(priorExchangeRenders).toBe(0)
    expect(activeExchangeRenders).toBe(0)
    expect(stageRenders).toBe(0)
    expect(rectReads).toBe(0)
  })
})
