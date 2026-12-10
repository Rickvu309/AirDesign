import { presentMediaPath, presentPagePath } from "@airdesign/catalog"
import * as Sentry from "@sentry/react"
import { afterAll, expect, it } from "vitest"
import { sentryScrubbing } from "./sentry"

const token = "Qx7_kP2mZr9aBcDeFgHiJk"
const deckText = "Quarterly plan only the owner reads"
const release = "release-under-test"
const sent: string[] = []

afterAll(async () => {
  await Sentry.close(1_000)
})

it("sends a guest's error and trace from a present page with the release kept and the link's token hidden", async () => {
  const page = `https://studio.airdesign.app${presentPagePath(token)}`
  Sentry.init({
    dsn: "https://public@o1.ingest.example/1",
    release,
    tracesSampleRate: 1,
    ...sentryScrubbing,
    transport: (options) =>
      Sentry.createTransport(options, async (request) => {
        sent.push(typeof request.body === "string" ? request.body : new TextDecoder().decode(request.body))
        return { statusCode: 200 }
      }),
  })
  Sentry.addBreadcrumb({ category: "fetch", data: { url: presentMediaPath(token, "a".repeat(64)) } })
  Sentry.addBreadcrumb({ category: "console", message: deckText })
  await Sentry.startSpan({ name: presentPagePath(token), attributes: { "url.full": page } }, () => Promise.resolve())
  Sentry.captureEvent({ message: `Could not open ${page}`, request: { url: page } })
  await Sentry.flush(2_000)
  const all = sent.join("\n")
  expect(all).toContain(release)
  expect(all).toContain("/p/[Filtered]")
  expect(all).not.toContain(token)
  expect(all).not.toContain(deckText)
})
