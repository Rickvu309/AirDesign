import * as Sentry from "@sentry/node"
import { afterEach, expect, it, vi } from "vitest"
import { startSentry } from "./sentry.js"

vi.mock("@sentry/node", async (actual) => ({ ...(await actual<typeof Sentry>()), init: vi.fn() }))

const dsn = "https://public@o1.ingest.us.sentry.io/2"

afterEach(() => {
  vi.mocked(Sentry.init).mockReset()
})

function started() {
  const [options] = vi.mocked(Sentry.init).mock.calls[0] ?? []
  if (options === undefined) throw new Error("Sentry did not start")
  return options
}

it("stays off without a DSN", () => {
  startSentry({})
  startSentry({ SENTRY_DSN: "", RAILWAY_ENVIRONMENT_NAME: "production" })
  expect(Sentry.init).not.toHaveBeenCalled()
})

it("starts in development with every trace and Sentry's full default data", () => {
  startSentry({ SENTRY_DSN: dsn })
  expect(Sentry.init).toHaveBeenCalledOnce()
  expect(started()).toMatchObject({
    dsn,
    environment: "development",
    tracesSampleRate: 1,
  })
  expect(started()).not.toHaveProperty("release")
  expect(started()).not.toHaveProperty("dataCollection")
})

it("samples a tenth of production traces and names the release by commit", () => {
  startSentry({ SENTRY_DSN: dsn, RAILWAY_ENVIRONMENT_NAME: "production", RAILWAY_GIT_COMMIT_SHA: "abc123" })
  expect(started()).toMatchObject({ environment: "production", release: "abc123", tracesSampleRate: 0.1 })
})

it("leaves process crashes to the API's own handler", () => {
  startSentry({ SENTRY_DSN: dsn })
  const { integrations } = started()
  if (typeof integrations !== "function") throw new Error("integrations must filter the defaults")
  const names = integrations(Sentry.getDefaultIntegrations({})).map(({ name }) => name)
  expect(names).toContain("Http")
  expect(names).not.toContain("OnUncaughtException")
  expect(names).not.toContain("OnUnhandledRejection")
})
