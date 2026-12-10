import { randomBytes } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ask, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, createApi, openPool } from "./index.js"
import { logSender } from "./platform/mail.js"

const address = () => `person${randomBytes(4).toString("hex")}@example.com`

describe("sign-in with no mail service", () => {
  const logged: string[] = []
  const opened: { close: () => Promise<void> }[] = []
  let shared: Omit<Parameters<typeof createApi>[0], "publicOrigin"> | undefined
  let served: Promise<{ readonly shown: string; readonly hidden: string }> | undefined

  beforeAll(async () => {
    const info = await postgresInfo()
    const session = openPool(info.session, "sign-in-without-mail")
    const deck = openPool(info.deck, "sign-in-without-mail-deck")
    const listen = new DeckListen(info.listen)
    shared = {
      session,
      deck,
      listen,
      siteOrigin: "http://localhost:3000",
      resource: "http://localhost:3000/mcp",
      send: (mail) => logSender((line) => logged.push(line))(mail),
    }
    opened.push({
      close: async () => {
        await listen.close()
        await session.end()
        await deck.end()
      },
    })
  })

  afterAll(async () => {
    for (const each of opened.toReversed()) await each.close()
  })

  function servers(): Promise<{ readonly shown: string; readonly hidden: string }> {
    served ??= (async () => {
      if (shared === undefined) throw new Error("options")
      const local = await serve({ ...shared, publicOrigin: "http://localhost:3000", showSignInLink: true })
      const quiet = await serve({ ...shared, publicOrigin: "http://localhost:3000" })
      opened.push(local, quiet)
      return { shown: local.base, hidden: quiet.base }
    })()
    return served
  }

  it("writes the sign-in mail to the server log", async () => {
    const { hidden } = await servers()
    const email = address()
    expect((await ask(hidden, "POST", "/sign-in/email", { email })).status).toBe(202)
    const line = logged.find((each) => each.includes(email)) ?? ""
    expect(line).toContain(`No mail service is set (SMTP_URL), so this mail to ${email} is shown here instead.`)
    expect(line).toMatch(/http:\/\/localhost:3000\/sign-in\/link\?token=/)
  })

  it("hands the sign-in link to a page on localhost, and the link signs in", async () => {
    const { shown } = await servers()
    const email = address()
    const asked = await ask(shown, "POST", "/sign-in/email", { email })
    expect(asked.status).toBe(202)
    const { link } = asked.json as { readonly link: string }
    expect(link).toMatch(/^http:\/\/localhost:3000\/sign-in\/link\?token=/)
    const url = new URL(link)
    const opened = await ask(shown, "GET", `${url.pathname}${url.search}`)
    expect(opened.status).toBe(302)
    expect(String(opened.headers["set-cookie"] ?? "")).not.toBe("")
  })

  it("never hands the link to a request for another host, or when the server does not show it", async () => {
    const { shown, hidden } = await servers()
    for (const host of ["decks.example.com", "localhost.example.com", "127.0.0.1.example.com"]) {
      const asked = await ask(shown, "POST", "/sign-in/email", { email: address() }, undefined, { host })
      expect(asked.status).toBe(202)
      expect(asked.json).toEqual({ ok: true })
    }
    expect((await ask(hidden, "POST", "/sign-in/email", { email: address() })).json).toEqual({ ok: true })
  })

  it("never hands the link to a request a proxy forwarded, even with a local Host", async () => {
    const { shown } = await servers()
    const forwarded = [
      { "x-forwarded-for": "203.0.113.9" },
      { "x-forwarded-host": "decks.example.com" },
      { forwarded: "for=203.0.113.9" },
      { "x-real-ip": "203.0.113.9" },
      { via: "1.1 proxy" },
    ]
    for (const headers of forwarded) {
      const asked = await ask(shown, "POST", "/sign-in/email", { email: address() }, undefined, {
        host: "localhost:3000",
        ...headers,
      })
      expect(asked.status).toBe(202)
      expect(asked.json).toEqual({ ok: true })
    }
  })

  it("refuses to show the link on a server whose address is not local", () => {
    if (shared === undefined) throw new Error("options")
    const options = { ...shared, siteOrigin: "https://decks.example.com", resource: "https://decks.example.com/mcp" }
    expect(() => createApi({ ...options, publicOrigin: "https://decks.example.com", showSignInLink: true })).toThrow(
      "showSignInLink",
    )
  })
})
