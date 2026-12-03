import { crashRoute, mcpRoutes, signInRoutes } from "@airdesign/catalog"
import * as Sentry from "@sentry/node"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { address, grant } from "./testing/agents-drive.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const refused = "refused@example.com"
const mails: Mail[] = []
const sentry: Sentry.ErrorEvent[] = []
let healthyTicks = Number.POSITIVE_INFINITY
let base = ""
let close = async () => {}

beforeAll(async () => {
  Sentry.init({
    dsn: "https://public@o1.ingest.us.sentry.io/2",
    defaultIntegrations: false,
    beforeSend: (event) => {
      sentry.push(event)
      return null
    },
  })
  const info = await postgresInfo()
  const session = openPool(info.session, "api-sentry-person-session")
  const deck = openPool(info.deck, "api-sentry-person-deck")
  const listen = new DeckListen(info.listen)
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    send: async (mail) => {
      if (mail.to === refused) throw new TypeError("mail provider refused")
      mails.push(mail)
    },
    now: () => {
      if (healthyTicks-- <= 0) throw new TypeError("clock down")
      return Date.now()
    },
  })
  base = served.base
  address.base = served.base
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end()])
  }
})

afterAll(async () => {
  await Sentry.close()
  await close()
})

it("names the signed-in person or agent owner on a failing route and no one on a signed-out one", async () => {
  vi.spyOn(process.stderr, "write").mockReturnValue(true)
  const email = "sentry-person@example.com"
  const cookie = await signInByCode(base, mails, email)
  const token = await grant({ email, cookie }, "sentry-agent")
  healthyTicks = 0
  const signedIn = await ask(base, "POST", crashRoute.path, { type: "TypeError", handled: true }, cookie, {
    origin: "https://studio.example",
  })
  healthyTicks = 1
  const agent = await ask(base, "POST", mcpRoutes.mcp.path, { jsonrpc: "2.0", id: 1, method: "ping" }, undefined, {
    authorization: `Bearer ${token}`,
    host: new URL(base).host,
  })
  healthyTicks = Number.POSITIVE_INFINITY
  const signedOut = await ask(base, "POST", signInRoutes.email.path, { email: refused })
  expect([signedIn.status, agent.status, signedOut.status]).toEqual([500, 500, 500])
  expect(sentry.map((event) => [event.exception?.values?.[0]?.value, event.user?.email])).toEqual([
    ["clock down", email],
    ["clock down", email],
    ["mail provider refused", undefined],
  ])
})
