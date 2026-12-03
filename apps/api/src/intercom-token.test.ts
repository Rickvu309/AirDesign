import { accountRoutes, intercomTokenRoute } from "@airdesign/catalog"
import { createHmac, timingSafeEqual } from "node:crypto"
import { afterAll, beforeAll, expect, it } from "vitest"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const messengerSecret = "intercom-messenger-secret-for-tests"
const userSecret = "u".repeat(40)
const clock = Date.UTC(2026, 11, 3, 12, 0, 0, 400)
const mails: Mail[] = []
let base = ""
let bareBase = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "intercom-token-session")
  const deck = openPool(info.deck, "intercom-token-deck")
  const listen = new DeckListen(info.listen)
  const shared = {
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    now: () => clock,
    send: async (mail: Mail) => {
      mails.push(mail)
    },
  }
  const served = await serve({ ...shared, intercom: { messengerSecret, userSecret } })
  const bare = await serve(shared)
  base = served.base
  bareBase = bare.base
  close = async () => {
    await served.close()
    await bare.close()
    await listen.close()
    await Promise.all([session.end(), deck.end()])
  }
})

afterAll(async () => close())

function decoded(part: string | undefined): unknown {
  return JSON.parse(Buffer.from(part ?? "", "base64url").toString("utf8"))
}

function verified(token: string): unknown {
  const [header, payload, signature] = token.split(".")
  const expected = createHmac("sha256", messengerSecret).update(`${header}.${payload}`).digest()
  const given = Buffer.from(signature ?? "", "base64url")
  expect(given.length === expected.length && timingSafeEqual(given, expected)).toBe(true)
  expect(decoded(header)).toEqual({ alg: "HS256", typ: "JWT" })
  return decoded(payload)
}

function tokenOf(text: string): string {
  const answer = JSON.parse(text) as { readonly token: string }
  expect(Object.keys(answer)).toEqual(["token"])
  return answer.token
}

it("refuses a signed-out caller", async () => {
  const answer = await ask(base, intercomTokenRoute.method, intercomTokenRoute.path)
  expect(answer.status).toBe(401)
  expect(answer.text).not.toContain("token")
})

it("signs the opaque account id, email and a ten-minute expiry with the Messenger secret", async () => {
  const email = "intercom-one@example.com"
  const cookie = await signInByCode(base, mails, email)
  const answer = await ask(base, intercomTokenRoute.method, intercomTokenRoute.path, undefined, cookie)
  expect(answer.status).toBe(200)
  expect(answer.headers["cache-control"]).toBe("no-store")
  expect(verified(tokenOf(answer.text))).toEqual({
    user_id: createHmac("sha256", userSecret).update(email).digest("hex"),
    email,
    exp: Math.floor(clock / 1000) + 600,
  })
})

it("adds the account's name when it has one", async () => {
  const email = "intercom-two@example.com"
  const cookie = await signInByCode(base, mails, email)
  expect(
    (await ask(base, accountRoutes.name.method, accountRoutes.name.path, { name: "Ada Lovelace" }, cookie)).status,
  ).toBe(200)
  const answer = await ask(base, intercomTokenRoute.method, intercomTokenRoute.path, undefined, cookie)
  expect(verified(tokenOf(answer.text))).toMatchObject({ email, name: "Ada Lovelace" })
})

it("answers 404 when no Messenger secret is set", async () => {
  const cookie = await signInByCode(bareBase, mails, "intercom-three@example.com")
  const answer = await ask(bareBase, intercomTokenRoute.method, intercomTokenRoute.path, undefined, cookie)
  expect(answer.status).toBe(404)
  expect(answer.text).not.toContain("token")
})
