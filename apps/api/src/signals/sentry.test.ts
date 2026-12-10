import { productVersion } from "@airdesign/catalog"
import * as Sentry from "@sentry/node"
import { afterEach, expect, it, vi } from "vitest"
import { sentryCollects, startSentry } from "./sentry.js"

vi.mock("@sentry/node", async (actual) => ({ ...(await actual<typeof Sentry>()), init: vi.fn() }))

const dsn = "https://public@o1.ingest.us.sentry.io/2"
const commit = "4acc95d3ec1b2a7f0e9d8c6b5a4f3e2d1c0b9a87"

afterEach(() => {
  vi.mocked(Sentry.init).mockReset()
})

function started() {
  const [options] = vi.mocked(Sentry.init).mock.calls[0] ?? []
  if (options === undefined) throw new Error("Sentry did not start")
  return options
}

it("stays off without a DSN", () => {
  startSentry({ dsn: undefined, environment: "production", commit: undefined })
  expect(Sentry.init).not.toHaveBeenCalled()
})

it("starts in development with every trace, and collects no bodies, prompts, tool arguments, cookies or headers", () => {
  startSentry({ dsn, environment: "development", commit: undefined })
  expect(Sentry.init).toHaveBeenCalledOnce()
  expect(started()).toMatchObject({
    dsn,
    environment: "development",
    tracesSampleRate: 1,
  })
  expect(started()).toMatchObject({
    release: `airdesign@${productVersion}+unknown`,
    initialScope: { tags: { commit: "unknown", version: productVersion } },
  })
  expect(started().dataCollection).toBe(sentryCollects)
  expect(sentryCollects).toMatchObject({
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    stackFrameVariables: false,
  })
})

it("samples a tenth of production traces and names the release by version and commit", () => {
  startSentry({ dsn, environment: "production", commit })
  expect(started()).toMatchObject({
    environment: "production",
    release: `airdesign@${productVersion}+${commit}`,
    initialScope: { tags: { commit, version: productVersion } },
    tracesSampleRate: 0.1,
  })
})

it("says unknown rather than a wrong commit when the platform gives no full commit", () => {
  startSentry({ dsn, environment: "production", commit: "abc123" })
  expect(started()).toMatchObject({ release: `airdesign@${productVersion}+unknown` })
})

it("leaves process crashes to the API's own handler", () => {
  startSentry({ dsn, environment: "development", commit: undefined })
  const { integrations } = started()
  if (typeof integrations !== "function") throw new Error("integrations must filter the defaults")
  const names = integrations(Sentry.getDefaultIntegrations({})).map(({ name }) => name)
  expect(names).toContain("Http")
  expect(names).not.toContain("OnUncaughtException")
  expect(names).not.toContain("OnUnhandledRejection")
})
