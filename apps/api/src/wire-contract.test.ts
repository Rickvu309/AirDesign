import { randomBytes } from "node:crypto"
import { deckRoutes, doomRoutes, oauthRoutes, signInRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"
import { ask, browser, cookieFrom, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { routes } from "./server.js"
import { readSignInMail } from "./account/testing/read-sign-in-mail.js"

let base = ""
let cookie = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session)
  const deck = openPool(info.deck)
  const listen = new DeckListen(info.listen)
  const mails: Mail[] = []
  const signed = { url: "https://storage.example/original", expires: "2026-11-11T10:00:00.000Z" }
  const served = await serve({
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => {
      mails.push(mail)
    },
    originals: {
      read: async () => undefined,
      part: async () => new Uint8Array(),
      write: async () => true,
      copy: async () => false,
      upload: async () => ({ ...signed, headers: { "content-length": "5" } }),
      download: async () => signed,
      size: async () => 5,
      delete: async () => {},
    },
  })
  base = served.base
  close = async () => {
    await served.close()
    await listen.close()
    await session.end()
    await deck.end()
  }
  const email = `wire${randomBytes(6).toString("hex")}@example.com`
  const asker = browser()
  await asker.ask(base, "POST", signInRoutes.email.path, { email })
  const { code } = readSignInMail(mails[0]?.text ?? "")
  const response = await asker.ask(base, "POST", signInRoutes.code.path, { email, code })
  cookie = cookieFrom(response.headers) ?? ""
  if (cookie === "") throw new Error("cookie")
})

afterAll(async () => {
  await close()
})

it("serves every catalog deck path with POST and the matching session refusal", async () => {
  for (const route of Object.values(deckRoutes)) {
    expect(routes.filter((served) => served.path === route.path && served.method === "POST")).toHaveLength(1)
    const response = await ask(base, "POST", route.path, {})
    expect(response.status).toBe(401)
    expect(route.result(response.json)).toEqual({ ok: false, refusal: "session" })
  }
})

it("serves every catalog oauth path with POST", () => {
  for (const route of Object.values(oauthRoutes)) {
    expect(routes.filter((served) => served.path === route.path && served.method === route.method)).toHaveLength(1)
  }
})

it("decodes the API's real answers for every deck route without changing their shape", async () => {
  const deck = `wire${randomBytes(6).toString("hex")}`
  expect((await ask(base, "POST", doomRoutes.create.path, { deck }, cookie)).status).toBe(200)
  const calls = [
    { route: deckRoutes.list, body: {} },
    { route: deckRoutes.mediaUpload, body: { deck, bytes: 5, sha256: "a".repeat(64) } },
    { route: deckRoutes.trash, body: { deck } },
    { route: deckRoutes.list, body: {} },
    { route: deckRoutes.restore, body: { deck } },
    { route: deckRoutes.trash, body: { deck } },
    { route: deckRoutes.delete, body: { decks: [deck] } },
  ]
  for (const { route, body } of calls) {
    expect(route.read(body).ok).toBe(true)
    const response = await ask(base, "POST", route.path, body, cookie)
    expect(response.status).toBe(200)
    const decoded = route.result(response.json)
    expect(decoded.ok).toBe(true)
    expect(decoded).toEqual(response.json)
  }
})
