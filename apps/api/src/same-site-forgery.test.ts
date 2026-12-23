import { deckRoutes, doomRoutes, mcpRoutes, sessionCookieName, shareRoutes, signInCookieName } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { keepSessionFor } from "./own-page.js"
import { routes } from "./server.js"
import { words, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
})

afterAll(async () => {
  await stack.close()
})

const sibling = { origin: "https://sibling.app.example", "sec-fetch-site": "same-site" }

function sent(path: string, body: unknown, headers: Record<string, string>) {
  return fetch(`${stack.base}${path}`, {
    method: "POST",
    headers: { cookie: owner.cookie, ...headers },
    body: JSON.stringify(body),
  })
}

const forged = (path: string, body: unknown) => sent(path, body, { "content-type": "text/plain", ...sibling })

async function deckRow(deck: string) {
  const rows = await stack.admin.query<{ link_access: string; trashed: Date | null }>(
    "select link_access, trashed from deck.doom where id = $1",
    [deck],
  )
  return rows.rows[0]
}

async function sharedWith(deck: string, email: string): Promise<boolean> {
  const rows = await stack.admin.query("select 1 from deck.deck_share where deck_id = $1 and email = $2", [deck, email])
  return rows.rows.length === 1
}

it("refuses a same-site page's plain-text posts that would share, open, edit, trash and delete a deck", async () => {
  const deck = await stack.deckOf(owner)
  const other = stack.emailOf("forger")
  const edit = {
    deck,
    edit: {
      once: "forged",
      author: { kind: "person", id: "tab" },
      writes: [{ node: startIds.title, prop: "text", value: words("Forged"), base: 1 }],
    },
  }
  const asked = [
    await forged(shareRoutes.share.path, { deck, email: other, role: "can-edit" }),
    await forged(shareRoutes.link.path, { deck, access: "everyone", role: "can-edit" }),
    await forged(doomRoutes.edit.path, edit),
    await forged(deckRoutes.trash.path, { deck }),
    await forged(deckRoutes.delete.path, { decks: [deck] }),
  ]
  expect(asked.map((answer) => answer.status)).toEqual([403, 403, 403, 403, 403])
  expect(await sharedWith(deck, other)).toBe(false)
  expect(await deckRow(deck)).toEqual({ link_access: "restricted", trashed: null })
  expect(stack.mailsTo(other)).toEqual([])
  const opened = await stack.post(doomRoutes.open.path, { deck }, owner)
  expect(JSON.stringify(opened)).not.toContain("Forged")
})

it("refuses a plain-text body from the app's own page and keeps the deck", async () => {
  const deck = await stack.deckOf(owner)
  const other = stack.emailOf("plain")
  const own = { origin: "https://app.example", "sec-fetch-site": "same-origin" }
  const plain = await sent(
    shareRoutes.share.path,
    { deck, email: other, role: "can-view" },
    {
      "content-type": "text/plain",
      ...own,
    },
  )
  expect(plain.status).toBe(400)
  expect(await sharedWith(deck, other)).toBe(false)
  const json = await sent(
    shareRoutes.share.path,
    { deck, email: other, role: "can-view" },
    {
      "content-type": "application/json",
      ...own,
    },
  )
  expect(json.status).toBe(200)
  expect(await sharedWith(deck, other)).toBe(true)
})

it("accepts the app's pages on the sign-in origin and refuses an origin the settings do not name", async () => {
  const deck = await stack.deckOf(owner)
  const json = { "content-type": "application/json" }
  const fromSite = await sent(
    deckRoutes.trash.path,
    { deck },
    {
      ...json,
      origin: "https://site.example",
      "sec-fetch-site": "same-site",
    },
  )
  expect(fromSite.status).toBe(200)
  const restored = await stack.post(deckRoutes.restore.path, { deck }, owner)
  expect(restored.ok).not.toBe(false)
  const oldBrowser = await sent(deckRoutes.trash.path, { deck }, { ...json, origin: "http://localhost:5173" })
  expect(oldBrowser.status).toBe(403)
  const crossSite = await sent(deckRoutes.trash.path, { deck }, { ...json, "sec-fetch-site": "cross-site" })
  expect(crossSite.status).toBe(403)
  expect((await deckRow(deck))?.trashed).toBeNull()
})

it("refuses a same-site page on every route that declares its caller to be our own page and changes something", async () => {
  const fromOwnPage = routes.filter((route) => route.caller === "own-page" && route.method !== "GET")
  expect(fromOwnPage.length).toBeGreaterThan(40)
  const answers: Record<string, unknown> = {}
  for (const route of fromOwnPage) {
    const answer = await forged(route.path, {})
    answers[route.path] = { status: answer.status, body: await answer.json().catch(() => undefined) }
  }
  const refused = { status: 403, body: { ok: false, refusal: "origin" } }
  expect(answers).toEqual(Object.fromEntries(Object.keys(answers).map((path) => [path, refused])))
})

it("refuses an origin it does not serve on the agent route, which declares agents its callers", async () => {
  const agents = routes.filter((route) => route.caller === "agent")
  expect(agents.map((route) => route.path)).toEqual([mcpRoutes.mcp.path])
  for (const route of agents) expect((await forged(route.path, {})).status).toBe(403)
})

it("hides the session cookie from every route that declares neither our own page nor an agent", () => {
  const headers = { cookie: `${sessionCookieName}=held; ${signInCookieName}=kept` }
  for (const caller of ["oauth-client", "link-or-token", "anyone"] as const) {
    const seen = { ...headers }
    keepSessionFor(caller, seen)
    expect(seen.cookie.trim()).toBe(`${signInCookieName}=kept`)
  }
  const alone = { cookie: `${sessionCookieName}=held` }
  keepSessionFor("anyone", alone)
  expect(alone).toEqual({ cookie: "" })
  for (const caller of ["own-page", "admin", "agent"] as const) {
    const seen = { ...headers }
    keepSessionFor(caller, seen)
    expect(seen).toEqual(headers)
  }
})

it("never asks for a session on a route that declares a caller without one, so such a route cannot hold a cookie session", async () => {
  const sessionless = routes.filter((route) => !["own-page", "admin", "agent"].includes(route.caller))
  expect(sessionless.length).toBeGreaterThan(15)
  const asked: Record<string, unknown> = {}
  for (const route of sessionless) {
    const method = route.method === "GET" ? "GET" : "POST"
    const answer = await fetch(`${stack.base}${route.path}`, {
      method,
      redirect: "manual",
      headers: { cookie: owner.cookie, "content-type": "application/json" },
      ...(method === "GET" ? {} : { body: "{}" }),
    })
    asked[route.path] = answer.status === 401 ? await answer.json().catch(() => undefined) : "no session asked"
  }
  expect(asked).toEqual(Object.fromEntries(sessionless.map((route) => [route.path, "no session asked"])))
})
