import { act, createRef } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { airaRoutes, mcpRoutes } from "@airdesign/catalog"
import { AiraPanel } from "@/aira/aira-panel"
import type { AiraRemote } from "@/aira/aira-remote"
import { edit } from "@/aira/testing/aira-loop-script"
import { openedAs } from "@/lib/testing/opened-as"

const usage = { used: 0, allowed: 2, resets: "2026-12-30T00:00:00.000Z" }
const line = (value: object) => new TextEncoder().encode(`${JSON.stringify(value)}\n`)
const input = { deck: "film", base: 1, changes: [] }

let close: () => void
let createRoot: typeof import("react-dom/client").createRoot
let reply: ReadableStreamDefaultController<Uint8Array> | undefined
let runKnown: (() => void) | undefined

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/s/abc" })
  close = () => window.close()
  window.matchMedia = () =>
    ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  const aborted = (signal: AbortSignal | null | undefined, then: (why: DOMException) => void) =>
    signal?.addEventListener("abort", () => then(new DOMException("stopped", "AbortError")))
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (asked, init) => {
      if (asked === mcpRoutes.mcp.path) {
        if (reply !== undefined && runKnown === undefined)
          return new Promise((_, reject) => aborted(init?.signal, reject))
        const read = { content: [{ type: "text", text: "{}" }], structuredContent: { ok: true } }
        return Response.json({ jsonrpc: "2.0", id: 1, result: read })
      }
      if (asked === airaRoutes.stop.path) {
        const { call } = JSON.parse(String(init?.body)) as { readonly call?: string }
        if (call === undefined) return Response.json({ ok: true })
        if (runKnown === undefined) await new Promise<void>((resolve) => (runKnown = resolve))
        return Response.json({ ok: true, runId: "one" })
      }
      if (asked !== airaRoutes.turn.path) return new Response("{}", { status: 500 })
      return new Response(
        new ReadableStream<Uint8Array>({
          start: (stream) => {
            reply = stream
            aborted(init?.signal, (why) => stream.error(why))
          },
        }),
      )
    }),
  )
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

it("knows the run of an answer stopped in its first change before Undo in the bar decides", async () => {
  const host = document.createElement("div")
  document.body.append(host)
  const root: Root = createRoot(host)
  const remote = createRef<AiraRemote>()
  const undone: string[] = []
  await act(async () =>
    root.render(
      openedAs(
        "motion",
        <AiraPanel
          deck="film"
          hidden={false}
          remote={remote}
          undo={async (_, run) => {
            undone.push(run)
            return { kept: [], left: [], waiting: [], undone: true }
          }}
          store={{
            list: async () => [],
            put: async () => undefined,
            drop: async () => undefined,
            take: () => [],
            shelve: () => undefined,
          }}
          start={{
            usage: async () => ({ kind: "usage", email: "person@example.com", usage, available: true }),
          }}
        />,
      ),
    ),
  )
  await act(async () => remote.current?.ask("Move the title"))
  await act(async () => vi.waitFor(() => expect(reply).toBeDefined()))
  await act(async () => reply?.enqueue(line({ type: "tool", id: "c1", name: edit, input })))
  expect((await remote.current?.ready())?.end).toBe("working")
  expect(await remote.current?.takeBack(["one"])).toBe("working")
  expect(undone).toEqual([])

  let ready: Awaited<ReturnType<AiraRemote["ready"]>> | undefined
  await act(async () => remote.current?.stop())
  const asked = remote.current?.ready().then((now) => (ready = now))
  await act(async () => vi.waitFor(() => expect(runKnown).toBeDefined()))
  expect(ready).toBeUndefined()
  await act(async () => {
    runKnown?.()
    await asked
  })
  expect(ready).toMatchObject({ end: "stopped", answers: [["one"]] })
  await act(async () => expect(await remote.current?.takeBack(["one"])).toBe("undone"))
  expect(undone).toEqual(["one"])
  await act(async () => root.unmount())
  host.remove()
})
