import { randomBytes } from "node:crypto"

import { forwardSecretHeader, visitorAddressHeader } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { ask, browser, postgresInfo, serve, type Browser } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { readSignInMail } from "./account/testing/read-sign-in-mail.js"

const publicOrigin = "https://app.example"
const siteOrigin = "https://site.example"
const elsewhere = `${siteOrigin}/sign-in/elsewhere`
const proxySecret = "forward-secret-test-value-12345"

const address = (local = "person") => `${local}${randomBytes(4).toString("hex")}@example.com`

describe("sign-in bound to the asking browser, with capped guesses and mail", () => {
  const mails: Mail[] = []
  let proxied = ""
  let direct = ""
  let admin = ""
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    admin = info.admin
    const session = openPool(info.session, "sign-in-limits")
    const deck = openPool(info.deck, "sign-in-limits-deck")
    const listen = new DeckListen(info.listen)
    const shared = {
      session,
      deck,
      listen,
      publicOrigin,
      siteOrigin,
      cookieDomain: "app.example",
      send: async (mail: Mail) => {
        mails.push(mail)
      },
    }
    const behindProxy = await serve({ ...shared, forwardSecret: proxySecret })
    const alone = await serve(shared)
    proxied = behindProxy.base
    direct = alone.base
    close = async () => {
      await behindProxy.close()
      await alone.close()
      await listen.close()
      await session.end()
      await deck.end()
    }
  })

  afterAll(async () => {
    await close()
  })

  beforeEach(async () => {
    mails.length = 0
    await sql("delete from session.sent")
  })

  async function sql(statement: string, values: readonly unknown[] = []): Promise<void> {
    const client = new Client({ connectionString: admin })
    await client.connect()
    try {
      await client.query(statement, [...values])
    } finally {
      await client.end()
    }
  }

  function mailTo(email: string): { readonly link: string; readonly code: string } {
    const mail = mails.findLast((each) => each.to === email)
    return readSignInMail(mail?.text ?? "")
  }

  function from(visitor: string): Record<string, string> {
    return { [visitorAddressHeader]: visitor, [forwardSecretHeader]: proxySecret }
  }

  async function askFor(person: Browser, email: string, base = proxied, extra?: Record<string, string>) {
    return person.ask(base, "POST", "/sign-in/email", { email }, extra)
  }

  function opened(link: string): string {
    const url = new URL(link)
    return `${url.pathname}${url.search}`
  }

  const wrongFor = (code: string) => (code === "000000" ? "111111" : "000000")

  it("sets a lasting sign-in cookie that only the sign-in routes read", async () => {
    const asked = await askFor(browser(), address())
    expect(asked.status).toBe(202)
    const set = asked.headers["set-cookie"]?.[0] ?? ""
    expect(set).toMatch(/^airdesign\.sign-in=[A-Za-z0-9_-]{43};/)
    for (const part of [
      "HttpOnly",
      "Secure",
      "SameSite=Lax",
      "Path=/sign-in",
      "Max-Age=34560000",
      "Domain=app.example",
    ])
      expect(set).toContain(part)
  })

  it("signs in by code only the browser that asked", async () => {
    const email = address()
    const laptop = browser()
    await askFor(laptop, email)
    const { code } = mailTo(email)
    expect((await ask(proxied, "POST", "/sign-in/code", { email, code })).status).toBe(401)
    const other = browser()
    await askFor(other, address())
    expect((await other.ask(proxied, "POST", "/sign-in/code", { email, code })).status).toBe(401)
    const signed = await laptop.ask(proxied, "POST", "/sign-in/code", { email, code })
    expect(signed.status).toBe(200)
  })

  it("sends a link opened in another browser to the page that says where to open it, and keeps it for the browser that asked", async () => {
    const email = address()
    const laptop = browser()
    await askFor(laptop, email)
    const { link } = mailTo(email)
    const phone = await ask(proxied, "GET", opened(link))
    expect(phone.status).toBe(302)
    expect(phone.headers.location).toBe(elsewhere)
    expect(phone.headers["set-cookie"]).toBeUndefined()
    const signed = await laptop.ask(proxied, "GET", opened(link))
    expect(signed.headers.location).toBe("/")
    expect(String(signed.headers["set-cookie"] ?? "")).toContain("airdesign.session=")
  })

  it("keeps both sign-ins when one browser asks for two addresses in two tabs", async () => {
    const person = browser()
    const [first, second] = [address(), address()]
    await askFor(person, first)
    await askFor(person, second)
    for (const email of [first, second]) {
      const signed = await person.ask(proxied, "POST", "/sign-in/code", { email, code: mailTo(email).code })
      expect(signed.status).toBe(200)
    }
  })

  it("counts wrong codes for an address across new mails, and forgets them after a day", async () => {
    const email = address()
    const attacker = browser()
    await askFor(attacker, email)
    for (let attempt = 0; attempt < 10; attempt += 1)
      await attacker.ask(proxied, "POST", "/sign-in/code", { email, code: wrongFor(mailTo(email).code) })
    await askFor(attacker, email)
    const locked = await attacker.ask(proxied, "POST", "/sign-in/code", { email, code: mailTo(email).code })
    expect(locked.status).toBe(401)
    await sql("update session.code set missed = missed - interval '25 hours' where email = $1", [email])
    const signed = await attacker.ask(proxied, "POST", "/sign-in/code", { email, code: mailTo(email).code })
    expect(signed.status).toBe(200)
  })

  it("still takes the link from the asking browser while wrong codes lock the address", async () => {
    const email = address()
    const person = browser()
    await askFor(person, email)
    for (let attempt = 0; attempt < 10; attempt += 1)
      await ask(proxied, "POST", "/sign-in/code", { email, code: wrongFor(mailTo(email).code) })
    await askFor(person, email)
    expect((await person.ask(proxied, "GET", opened(mailTo(email).link))).headers.location).toBe("/")
  })

  it("caps mail to one mailbox whatever its case and plus tags, and Gmail's dots", async () => {
    const tag = randomBytes(4).toString("hex")
    const forms = [
      `ann.lee${tag}@gmail.com`,
      `annlee${tag}+deck@gmail.com`,
      `ANN.LEE${tag}@Gmail.com`,
      `a.n.n.l.e.e${tag}+1@gmail.com`,
      `annlee${tag}+2@gmail.com`,
      `ann.lee${tag}+3@gmail.com`,
    ]
    for (const email of forms.slice(0, 5)) expect((await askFor(browser(), email)).status).toBe(202)
    const refused = await askFor(browser(), forms[5] ?? "")
    expect(refused.status).toBe(429)
    expect(refused.json).toEqual({ ok: false, refusal: "busy", minutes: 15 })
    expect(mails).toHaveLength(5)
  })

  async function signedInBrowser(email: string, extra?: Record<string, string>): Promise<Browser> {
    const person = browser()
    await askFor(person, email, proxied, extra)
    expect((await person.ask(proxied, "POST", "/sign-in/code", { email, code: mailTo(email).code })).status).toBe(200)
    return person
  }

  async function strangersFill(mailbox: string, email: string): Promise<void> {
    await sql(
      `insert into session.sent (email, code, token, issued, mailbox, browser, source)
       select $1, 'c', 't' || n || $2, now(), $2, 'stranger' || n, case when n <= 5 then null else '198.51.100.' || n end
       from generate_series(1, 40) n`,
      [email, mailbox],
    )
  }

  it("never lets strangers' asks for an address stop the person's own browser that signed in there before", async () => {
    const tag = randomBytes(4).toString("hex")
    const email = `ann.lee${tag}@gmail.com`
    const person = await signedInBrowser(email)
    await strangersFill(`annlee${tag}@gmail.com`, email)
    expect((await askFor(browser(), `annlee${tag}+x@gmail.com`)).status).toBe(429)
    mails.length = 0
    const own = await askFor(person, email)
    expect(own.status).toBe(202)
    expect(mails.map((mail) => mail.to)).toEqual([email])
    expect((await person.ask(proxied, "GET", opened(mailTo(email).link))).headers.location).toBe("/")
  })

  it("gives the person's own browser five mails in fifteen minutes of its own, then says when to try again", async () => {
    const email = address()
    const person = await signedInBrowser(email)
    for (let count = 0; count < 4; count += 1) expect((await askFor(person, email)).status).toBe(202)
    const capped = await askFor(person, email)
    expect(capped.status).toBe(429)
    expect(capped.json).toEqual({ ok: false, refusal: "busy", minutes: 15 })
    expect((await askFor(browser(), email, proxied, from("203.0.113.40"))).status).toBe(202)
  })

  it("counts a stranger's asks for an address per visitor, so a new device elsewhere still gets its mail", async () => {
    const email = address()
    for (let count = 0; count < 5; count += 1)
      expect((await askFor(browser(), email, proxied, from("198.51.100.20"))).status).toBe(202)
    expect((await askFor(browser(), email, proxied, from("198.51.100.20"))).status).toBe(429)
    mails.length = 0
    expect((await askFor(browser(), email, proxied, from("203.0.113.30"))).status).toBe(202)
    expect(mails.map((mail) => mail.to)).toEqual([email])
  })

  it("caps mail to one mailbox from every visitor together at forty an hour, and says so", async () => {
    const email = address()
    await strangersFill(email, email)
    const capped = await askFor(browser(), email, proxied, from("203.0.113.31"))
    expect(capped.status).toBe(429)
    expect(capped.json).toMatchObject({ ok: false, refusal: "busy", minutes: 60 })
    expect(mails).toHaveLength(0)
  })

  it("refuses to start a sign-in from another site's page or a form post, and sends no mail", async () => {
    const email = address()
    const crossSite = await askFor(browser(), email, proxied, {
      "sec-fetch-site": "cross-site",
      origin: "https://evil.example",
    })
    expect(crossSite.status).toBe(403)
    const sibling = await askFor(browser(), email, proxied, {
      "sec-fetch-site": "same-site",
      origin: "https://sibling.app.example",
    })
    expect(sibling.status).toBe(403)
    const form = await ask(proxied, "POST", "/sign-in/email", { email }, undefined, { "content-type": "text/plain" })
    expect(form.status).toBe(400)
    expect(mails).toHaveLength(0)
    expect(
      (await askFor(browser(), email, proxied, { "sec-fetch-site": "same-origin", origin: siteOrigin })).status,
    ).toBe(202)
    expect(
      (await askFor(browser(), address(), proxied, { "sec-fetch-site": "same-site", origin: siteOrigin })).status,
    ).toBe(202)
  })

  it("keeps two people whose company addresses differ only by a dot apart", async () => {
    const tag = randomBytes(4).toString("hex")
    for (let count = 0; count < 5; count += 1)
      expect((await askFor(browser(), `ann.lee${tag}@corp.example`)).status).toBe(202)
    expect((await askFor(browser(), `annlee${tag}@corp.example`)).status).toBe(202)
    expect(mails.map((mail) => mail.to)).toEqual([
      ...Array<string>(5).fill(`ann.lee${tag}@corp.example`),
      `annlee${tag}@corp.example`,
    ])
  })

  it("caps mail from one source the proxy vouches for at 200 an hour, an IPv6 network as one source", async () => {
    await sql(
      `insert into session.sent (email, code, token, issued, mailbox, source)
       select 'office' || n || '@example.com', 'c', 'o' || n, now(), 'office' || n || '@example.com', '2001:db8:5:7::/64'
       from generate_series(1, 199) n`,
    )
    expect((await askFor(browser(), address(), proxied, from("2001:db8:5:7::1"))).status).toBe(202)
    const capped = await askFor(browser(), address(), proxied, from("2001:db8:5:7:ffff::9"))
    expect(capped.status).toBe(429)
    expect(capped.json).toEqual({ ok: false, refusal: "busy", minutes: 60 })
    expect((await askFor(browser(), address(), proxied, from("2001:db8:5:8::1"))).status).toBe(202)
    expect((await askFor(browser(), address(), proxied, from("203.0.113.7"))).status).toBe(202)
    expect(mails).toHaveLength(3)
  })

  it("takes a visitor address only from the proxy that holds the secret, and no loopback peer as a source", async () => {
    const spoofed = { [visitorAddressHeader]: "198.51.100.7" }
    for (const base of [direct, proxied]) expect((await askFor(browser(), address(), base, spoofed)).status).toBe(202)
    await askFor(browser(), address(), proxied, { ...spoofed, [forwardSecretHeader]: "forward-secret-wrong-value" })
    await askFor(browser(), address(), proxied, from("198.51.100.8"))
    const client = new Client({ connectionString: admin })
    await client.connect()
    try {
      const { rows } = await client.query<{ source: string | null }>("select source from session.sent order by id")
      expect(rows.map((row) => row.source)).toEqual([null, null, null, "198.51.100.8"])
    } finally {
      await client.end()
    }
  })

  it("caps sign-in mail to addresses with no account at 2,000 an hour, never an account's own, and keeps no send record past a day", async () => {
    await sql(
      `insert into session.sent (email, code, token, issued, mailbox)
       select 'seed' || n || '@example.com', 'c', 't' || n, now(), 'seed' || n || '@example.com'
       from generate_series(1, 2000) n`,
    )
    expect((await askFor(browser(), address(), proxied, from("203.0.113.9"))).status).toBe(429)
    const member = address("member")
    await sql("insert into session.account (email) values ($1)", [member])
    expect((await askFor(browser(), member, proxied, from("203.0.113.9"))).status).toBe(202)
    await sql("delete from session.sent where email = $1", [member])
    await sql("update session.sent set issued = issued - interval '2 days'")
    expect((await askFor(browser(), address(), proxied, from("203.0.113.9"))).status).toBe(202)
    const client = new Client({ connectionString: admin })
    await client.connect()
    try {
      const { rows } = await client.query<{ count: number }>("select count(*)::int as count from session.sent")
      expect(rows[0]?.count).toBe(1)
    } finally {
      await client.end()
    }
  })
})
