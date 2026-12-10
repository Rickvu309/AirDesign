import { productVersion } from "@airdesign/catalog"
import * as Sentry from "@sentry/react"
import { act } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { startSentry } from "./sentry"

vi.mock("@sentry/react", async (actual) => {
  const real = await actual<typeof Sentry>()
  return {
    ...real,
    init: vi.fn(real.init),
    addIntegration: vi.fn(real.addIntegration),
    lazyLoadIntegration: vi.fn(real.lazyLoadIntegration),
  }
})

const dsn = "https://public@o1.ingest.us.sentry.io/2"
const commit = "4acc95d3ec1b2a7f0e9d8c6b5a4f3e2d1c0b9a87"
const person = { webdriver: false } as Navigator
const agent = { webdriver: true } as Navigator
const production = { hostname: "studio.airdesign.app" }
const origin = "https://studio.example"
let window: Window & typeof globalThis
let close = () => {}

beforeEach(async () => {
  const module = "jsdom"
  const { JSDOM } = await import(module)
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: `${origin}/` })
  window = dom.window
  close = () => dom.window.close()
  for (const [name, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
  }))
    vi.stubGlobal(name, value)
})

afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.mocked(Sentry.init).mockReset()
  vi.mocked(Sentry.addIntegration).mockReset()
  vi.mocked(Sentry.lazyLoadIntegration).mockClear()
  await Sentry.close()
  close()
})

function started() {
  const [options] = vi.mocked(Sentry.init).mock.calls[0] ?? []
  if (options === undefined) throw new Error("Sentry did not start")
  return options
}

it("stays off without a DSN or away from the production host", () => {
  vi.mocked(Sentry.init).mockImplementation(() => undefined)
  startSentry({ MODE: "production" }, person, production)
  startSentry({ MODE: "production", VITE_SENTRY_DSN: "" }, person, production)
  for (const hostname of ["localhost", "127.0.0.1", "airdesign-pr-12.up.railway.app", "airdesign.app"])
    startSentry({ MODE: "production", VITE_SENTRY_DSN: dsn }, person, { hostname })
  expect(Sentry.init).not.toHaveBeenCalled()
  expect(Sentry.addIntegration).not.toHaveBeenCalled()
})

it("starts on the production host for an automated browser and tags it automated", () => {
  vi.mocked(Sentry.init).mockImplementation(() => undefined)
  startSentry({ MODE: "production", VITE_SENTRY_DSN: dsn }, agent, production)
  expect(started()).toMatchObject({ dsn, initialScope: { tags: { automated: "true" } } })
})

it("starts in production with a tenth of traces, records no replay and sends no sessions, which would carry an address", () => {
  vi.mocked(Sentry.init).mockImplementation(() => undefined)
  startSentry({ MODE: "production", VITE_SENTRY_DSN: dsn, VITE_COMMIT: commit }, person, production)
  expect(Sentry.init).toHaveBeenCalledOnce()
  expect(started()).toMatchObject({
    dsn,
    release: `airdesign@${productVersion}+${commit}`,
    initialScope: { tags: { automated: "false", commit, version: productVersion } },
    environment: "production",
    tracesSampleRate: 0.1,
    tracePropagationTargets: [/^\//],
  })
  expect(started()).not.toHaveProperty("replaysSessionSampleRate")
  expect(started()).not.toHaveProperty("replaysOnErrorSampleRate")
  expect(started().dataCollection).toEqual({
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    stackFrameVariables: false,
  })
  const integrations = started().integrations
  if (typeof integrations !== "function") throw new Error("integrations must choose from the defaults")
  const defaults = Sentry.getDefaultIntegrations({})
  const chosen = integrations(defaults).map(({ name }) => name)
  expect(defaults.map(({ name }) => name)).toContain("BrowserSession")
  expect(chosen).not.toContain("BrowserSession")
  expect(chosen.slice(-2)).toEqual(["ScrubbedTrace", "BrowserTracing"])
  expect(chosen).toEqual([
    ...defaults.map(({ name }) => name).filter((name) => name !== "BrowserSession"),
    "ScrubbedTrace",
    "BrowserTracing",
  ])
  expect(Sentry.lazyLoadIntegration).not.toHaveBeenCalled()
  expect(Sentry.addIntegration).not.toHaveBeenCalled()
})

it("names its release unknown rather than a wrong commit when the build named none", () => {
  vi.mocked(Sentry.init).mockImplementation(() => undefined)
  startSentry({ MODE: "production", VITE_SENTRY_DSN: dsn, VITE_COMMIT: "unknown" }, person, production)
  expect(started()).toMatchObject({
    release: `airdesign@${productVersion}+unknown`,
    initialScope: { tags: { commit: "unknown", version: productVersion } },
  })
})

it("traces every development page load", () => {
  vi.mocked(Sentry.init).mockImplementation(() => undefined)
  startSentry({ MODE: "development", VITE_SENTRY_DSN: dsn }, person, production)
  expect(started()).toMatchObject({ environment: "development", tracesSampleRate: 1 })
})

it("sends a component's crash to Sentry and to the crash route once each, and keeps React's report", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal("fetch", fetch)
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  const sentry: Sentry.ErrorEvent[] = []
  Sentry.init({
    dsn,
    defaultIntegrations: false,
    beforeSend: (event) => {
      sentry.push(event)
      return null
    },
  })
  const reported = vi.fn()
  window.addEventListener("error", (event) => {
    reported(event.error)
    event.preventDefault()
  })
  const { watchCrashes } = await import("./crash-report")
  const { withSentry } = await import("./sentry")
  const { createRoot } = await import("react-dom/client")
  const crash = new TypeError("Could not open Q3 Board Plan")
  crash.stack = `TypeError: Could not open Q3 Board Plan\n    at open (${origin}/assets/index-B4x.js:1:9)`
  function Broken(): never {
    throw crash
  }
  const root = createRoot(window.document.getElementById("root")!, withSentry(watchCrashes(window)))
  root.render(<Broken />)
  await vi.waitFor(() => expect(reported).toHaveBeenCalledWith(crash))
  await vi.waitFor(() => expect(sentry).toHaveLength(1))
  expect(sentry[0]?.exception?.values?.[0]).toMatchObject({ type: "TypeError", value: "Could not open Q3 Board Plan" })
  expect(fetch).toHaveBeenCalledOnce()
  expect(reported).toHaveBeenCalledOnce()
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  await act(async () => root.unmount())
})
