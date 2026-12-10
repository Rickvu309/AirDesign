import { oauthRoutes } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { ask, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool } from "./index.js"

const registration = { client_name: "Claude", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] }

describe("anonymous client registration", () => {
  let base = ""
  let admin = ""
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    admin = info.admin
    const session = openPool(info.session, "oauth-registration")
    const deck = openPool(info.deck, "oauth-registration-deck")
    const listen = new DeckListen(info.listen)
    const served = await serve({
      session,
      deck,
      listen,
      publicOrigin: "https://app.example",
      siteOrigin: "https://site.example",
      send: async () => {},
    })
    base = served.base
    close = async () => {
      await served.close()
      await listen.close()
      await session.end()
      await deck.end()
    }
  })

  afterAll(async () => {
    await close()
  })

  async function sql<Row extends Record<string, unknown>>(
    statement: string,
    values: readonly unknown[] = [],
  ): Promise<Row[]> {
    const client = new Client({ connectionString: admin })
    await client.connect()
    try {
      return (await client.query<Row>(statement, [...values])).rows
    } finally {
      await client.end()
    }
  }

  beforeEach(async () => {
    await sql("delete from session.oauth_token")
    await sql("delete from session.oauth_grant")
    await sql("delete from session.oauth_client")
  })

  const register = () => ask(base, "POST", oauthRoutes.register.path, registration)

  it("caps all registrations at 1,000 an hour", async () => {
    await sql(
      `insert into session.oauth_client (id, name, redirect_uris)
       select 'seed-' || n, 'Seed', array['https://seed.example/cb'] from generate_series(1, 1000) n`,
    )
    const refused = await register()
    expect(refused.status).toBe(429)
    expect(refused.json).toEqual({ error: "temporarily_unavailable" })
    await sql("update session.oauth_client set registered = registered - interval '2 hours'")
    expect((await register()).status).toBe(201)
  })

  it("removes registrations no one connected within a week, and keeps used ones and client documents", async () => {
    await sql("insert into session.account (email) values ('owner@example.com') on conflict do nothing")
    await sql(
      `insert into session.oauth_client (id, name, redirect_uris, registered) values
       ('unused', 'Unused', array['https://a.example/cb'], now() - interval '8 days'),
       ('used', 'Used', array['https://b.example/cb'], now() - interval '8 days'),
       ('recent', 'Recent', array['https://c.example/cb'], now() - interval '6 days'),
       ('https://chatgpt.com/oauth/client.json', 'ChatGPT', array['https://chatgpt.com/cb'], now() - interval '8 days')`,
    )
    await sql(
      `insert into session.oauth_grant
       (id, principal, code, generation, revoked, client_id, redirect_uri, challenge, code_hash, code_expires, connected)
       values ('grant', 'owner@example.com', 'used', 0, true, 'used', 'https://b.example/cb', 'c', 'h', 0, now())`,
    )
    expect((await register()).status).toBe(201)
    const kept = await sql<{ id: string }>("select id from session.oauth_client where name <> 'Claude' order by id")
    expect(kept.map((row) => row.id)).toEqual(["https://chatgpt.com/oauth/client.json", "recent", "used"])
  })
})
