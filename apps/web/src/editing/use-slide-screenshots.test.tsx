import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { quietFor, useSlideScreenshots } from "./use-slide-screenshots"

type Report = {
  readonly ready: (slide: string) => boolean
  readonly capture: (slide: string) => Promise<unknown>
}

const world = vi.hoisted(() => ({ reported: 0, report: undefined as Report | undefined }))

vi.mock("./slide-screenshot-report", () => ({
  reportSlideScreenshots: async (report: Report) => {
    world.reported += 1
    world.report = report
    return true
  },
  unresolvedAssets: () => [],
  picturesOn: (_view: unknown, slide: string) => [`${slide} drawing`],
}))

vi.mock("./slide-capture", () => ({ captureSlide: async () => "shot" }))

let root: Root | null = null

beforeAll(async () => {
  const jsdomName = "jsdom"
  const jsdom = (await import(jsdomName)) as {
    JSDOM: new (html: string, options?: { url?: string }) => { readonly window: Window & typeof globalThis }
  }
  const window = new jsdom.JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  vi.stubGlobal("window", window)
  vi.stubGlobal("document", window.document)
  vi.stubGlobal("HTMLElement", window.HTMLElement)
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
})

beforeEach(() => {
  vi.useFakeTimers()
  world.reported = 0
  world.report = undefined
})

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  root = null
  vi.useRealTimers()
})

function fakeClient() {
  const listeners = new Set<() => void>()
  const state = { wanted: false }
  const fold = {}
  return {
    state,
    notify: () => {
      for (const listener of listeners) listener()
    },
    client: {
      server: () => fold,
      pending: () => [],
      reportScreenshots: async () => ({ ok: true as const, missing: [] }),
      screenshotsWanted: () => state.wanted,
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    },
  }
}

async function mount(
  client: ReturnType<typeof fakeClient>["client"],
  pictures?: Parameters<typeof useSlideScreenshots>[3],
): Promise<void> {
  function Host() {
    useSlideScreenshots(client as never, () => undefined, undefined, pictures)
    return null
  }
  root = createRoot(document.createElement("div"))
  await act(async () => {
    root?.render(createElement(Host))
  })
}

const pass = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

it("paints and reports no slide screenshot while no agent has asked for one", async () => {
  const held = fakeClient()
  await mount(held.client)
  await pass(quietFor * 10)
  held.notify()
  await pass(quietFor * 10)
  expect(world.reported).toBe(0)
})

it("reports at once when an agent asks, again a quiet moment after each change while it stays interested, and stops when the window ends", async () => {
  const held = fakeClient()
  await mount(held.client)
  held.state.wanted = true
  held.notify()
  await pass(0)
  expect(world.reported).toBe(1)
  held.notify()
  await pass(quietFor - 1)
  expect(world.reported).toBe(1)
  await pass(1)
  expect(world.reported).toBe(2)
  held.state.wanted = false
  held.notify()
  await pass(quietFor * 10)
  expect(world.reported).toBe(2)
})

it("reports a change at once when the last report is a quiet moment old, as when an agent edits and asks again", async () => {
  const held = fakeClient()
  await mount(held.client)
  held.state.wanted = true
  held.notify()
  await pass(0)
  expect(world.reported).toBe(1)
  await pass(quietFor * 3)
  held.notify()
  await pass(0)
  expect(world.reported).toBe(2)
})

it("loads a slide's drawings before it takes the screenshot, and takes none when one does not come", async () => {
  vi.useRealTimers()
  const { client, state } = fakeClient()
  state.wanted = true
  const asked: string[] = []
  let done = (_loaded: boolean) => {}
  await mount(client, {
    landed: (asset) => asset !== "far drawing",
    load: (assets) => {
      asked.push(...assets)
      return new Promise((resolve) => (done = resolve))
    },
  })
  await vi.waitFor(() => expect(world.report).toBeDefined())
  expect([world.report!.ready("near"), world.report!.ready("far")]).toEqual([true, false])
  expect(asked).toEqual([])
  const taken = vi.fn()
  const taking = world.report!.capture("near").then(taken)
  expect(asked).toEqual(["near drawing"])
  expect(taken).not.toHaveBeenCalled()
  done(true)
  await taking
  expect(taken).toHaveBeenCalledWith("shot")
  const late = world.report!.capture("near")
  done(false)
  expect(await late).toBeNull()
})
