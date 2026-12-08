import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { feedbackRoute, mcpRoutes, onceMeta } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const mails: Mail[] = []
const feedbackEvents: { email: string; from: "person" | "agent" }[] = []
let main = ""
let db: ReturnType<typeof openPool>
let close = async () => {}
const at = Date.parse("2026-12-02T08:30:00Z")
let now = at

beforeAll(async () => {
  const info = await postgresInfo()
  db = openPool(info.session)
  const deck = openPool(info.deck)
  const listen = new DeckListen(info.listen)
  const api = await serve({
    session: db,
    deck,
    listen,
    now: () => now,
    track: (email, signal) => {
      if (signal.event === "feedback_sent" && email !== undefined) feedbackEvents.push({ email, ...signal.properties })
    },
    commit: "abc123",
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => {
      mails.push(mail)
    },
  })
  main = api.base
  close = async () => {
    await api.close()
    await listen.close()
    await Promise.all([db.end(), deck.end()])
  }
})
afterAll(() => close())

const post = (body: unknown, cookie?: string) => ask(main, "POST", feedbackRoute.path, body, cookie)

it("saves trimmed feedback with server attribution and refuses invalid reports", async () => {
  const email = "feedback@example.com"
  const cookie = await signInByCode(main, mails, email)
  expect((await post({ text: "A note" })).status).toBe(401)
  for (const body of [
    {},
    { text: " " },
    { text: "x".repeat(4001) },
    { text: "hi", from: "agent" },
    { text: "hi", page: "elsewhere" },
  ]) {
    expect((await post(body, cookie)).status).toBe(400)
  }
  expect((await post({ text: "  Lost the image  ", deck: "d1", page: "editor" }, cookie)).json).toEqual({ ok: true })
  const result = await db.query(
    "select text, deck, page, app_commit, sender, linear_issue from session.feedback where email = $1",
    [email],
  )
  expect(result.rows).toEqual([
    { text: "Lost the image", deck: "d1", page: "editor", app_commit: "abc123", sender: "person", linear_issue: null },
  ])
  expect(feedbackEvents.filter((event) => event.email === email)).toEqual([{ email, from: "person" }])
})

it("shares twenty slots across MCP and the person, even when reports arrive together", async () => {
  const email = "limit-feedback@example.com"
  const cookie = await signInByCode(main, mails, email)
  const client = new Client({ name: "feedback-test", version: "1" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, main), { requestInit: { headers: { cookie } } }),
  )
  try {
    const request = {
      name: "airdesign_send_feedback",
      arguments: { text: "Export blocked" },
      _meta: { [onceMeta]: "one-report" },
    }
    for (const result of await Promise.all([client.callTool(request), client.callTool(request)])) {
      expect(result.structuredContent).toMatchObject({ ok: true })
    }
  } finally {
    await client.close()
  }
  expect((await db.query("select sender from session.feedback where email = $1", [email])).rows).toEqual([
    { sender: "agent" },
  ])
  const replies = await Promise.all(Array.from({ length: 20 }, () => post({ text: "A report" }, cookie)))
  expect(replies.filter((reply) => reply.status === 200)).toHaveLength(19)
  expect(replies.find((reply) => reply.status === 429)?.json).toMatchObject({
    ok: false,
    refusal: "limit",
    note: expect.stringContaining("2026-12-03"),
  })
  expect(feedbackEvents.filter((event) => event.email === email)).toEqual([
    { email, from: "agent" },
    ...Array.from({ length: 19 }, () => ({ email, from: "person" })),
  ])
  now += 86_400_000
  expect((await post({ text: "Another report" }, cookie)).status).toBe(200)
})
