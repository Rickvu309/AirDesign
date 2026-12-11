import { randomBytes } from "node:crypto"
import type { IncomingMessage } from "node:http"
import { sessionCookieName } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { fontLane } from "./font-lane.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"
import { postgresInfo, serve, signInByCode } from "./testing/harness.js"

const mails: Mail[] = []
let session: Sql
let base = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  session = openPool(info.session, "font-lane-session")
  const deck = openPool(info.deck, "font-lane-deck")
  const listen = new DeckListen(info.listen)
  const api = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    send: async (mail) => void mails.push(mail),
  })
  base = api.base
  close = async () => {
    await api.close()
    await listen.close()
    await session.end()
    await deck.end()
  }
})

afterAll(async () => {
  await close()
})

const asked = (headers: Record<string, string>) =>
  ({ headers, socket: { remoteAddress: "203.0.113.7" } }) as unknown as IncomingMessage

it("loads a signed-in person's fonts in their own lane and every other caller's in the lane of where they come from", async () => {
  const email = `font${randomBytes(4).toString("hex")}@example.com`
  const cookie = await signInByCode(base, mails, email)
  const visitor = "visitor 203.0.113.7"
  expect(await fontLane(session, asked({ cookie }), undefined)).toBe(email)
  expect(await fontLane(session, asked({}), undefined)).toBe(visitor)
  const forged = `${sessionCookieName}=${randomBytes(32).toString("base64url")}`
  expect(await fontLane(session, asked({ cookie: forged }), undefined)).toBe(visitor)
  await session.query("delete from session.access where email = $1", [email])
  expect(await fontLane(session, asked({ cookie }), undefined)).toBe(visitor)
  expect(
    await fontLane(session, asked({ authorization: `Bearer ${randomBytes(24).toString("hex")}` }), undefined),
  ).toBe(visitor)
}, 60_000)
