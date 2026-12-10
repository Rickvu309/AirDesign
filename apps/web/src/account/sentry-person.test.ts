import * as Sentry from "@sentry/react"
import { afterEach, expect, it, vi } from "vitest"
import { forgetSentryPerson, nameSentryPerson } from "./sentry-person"

afterEach(async () => Sentry.close())

it("names the signed-in person on every event and forgets them on sign-out", async () => {
  const sentry: Sentry.ErrorEvent[] = []
  Sentry.init({
    dsn: "https://public@o1.ingest.us.sentry.io/2",
    defaultIntegrations: false,
    transport: () => ({ send: async () => ({}), flush: async () => true }),
    beforeSend: (event) => {
      sentry.push(event)
      return null
    },
  })
  nameSentryPerson({ email: "ada@example.com", name: "Ada Lovelace" })
  Sentry.captureException(new Error("signed in"))
  nameSentryPerson({ email: "ada@example.com", name: null })
  Sentry.captureException(new Error("no name"))
  forgetSentryPerson()
  Sentry.captureException(new Error("signed out"))
  await vi.waitFor(() => expect(sentry).toHaveLength(3))
  expect(sentry.map(({ user }) => [user?.email, user?.username])).toEqual([
    ["ada@example.com", "Ada Lovelace"],
    ["ada@example.com", undefined],
    [undefined, undefined],
  ])
})
