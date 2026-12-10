import { forwardSecretHeader, oauthRoutes, visitorAddressHeader } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { ask, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool } from "./index.js"

const registration = { client_name: "Claude", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] }
const frontSecret = "forward-secret-registration-12345"

describe("anonymous client registration", () => {
  let base = ""
  let fronted = ""
  let admin = ""
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    admin = info.admin
    const session = openPool(info.session, "oauth-registration")
    const deck = openPool(info.deck, "oauth-registration-deck")
    const listen = new DeckListen(info.listen)
    const shared = {
      session,
      deck,
      listen,
      publicOrigin: "https://app.example",
      siteOrigin: "https://site.example",
      send: async () => {},
    }
    const served = await serve(shared)
    const behindFront = await serve({ ...shared, forwardSecret: frontSecret })
    base = served.base
    fronted = behindFront.base
    close = async () => {
      await served.close()
      await behindFront.close()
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
  const registerFrom = (visitor: string) =>
    ask(fronted, "POST", oauthRoutes.register.path, registration, undefined, {
      [forwardSecretHeader]: frontSecret,
      [visitorAddressHeader]: visitor,
    })

  it("caps registrations from one visitor at 60 an hour, and counts every caller the front did not vouch for together", async () => {
    await sql(
      `insert into session.oauth_client (id, name, redirect_uris, source)
       select 'seed-' || n, 'Seed', array['https://seed.example/cb'], '198.51.100.7' from generate_series(1, 60) n`,
    )
    const refused = await registerFrom("198.51.100.7")
    expect(refused.status).toBe(429)
    expect(refused.json).toEqual({ error: "temporarily_unavailable" })
    expect((await registerFrom("198.51.100.8")).status).toBe(201)
    await sql(
      `insert into session.oauth_client (id, name, redirect_uris)
       select 'unvouched-' || n, 'Seed', array['https://seed.example/cb'] from generate_series(1, 59) n`,
    )
    expect((await register()).status).toBe(201)
    expect((await register()).status).toBe(429)
    expect((await registerFrom("198.51.100.9")).status).toBe(201)
    const sources = await sql<{ source: string | null }>(
      "select source from session.oauth_client where name = 'Claude' order by registered, source",
    )
    expect(sources.map((row) => row.source).sort()).toEqual(["198.51.100.8", "198.51.100.9", null])
  })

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

  it("removes registrations and client documents no one connected within a week, and keeps used ones", async () => {
    await sql("insert into session.account (email) values ('owner@example.com') on conflict do nothing")
    await sql(
      `insert into session.oauth_client (id, name, redirect_uris, registered) values
       ('unused', 'Unused', array['https://a.example/cb'], now() - interval '8 days'),
       ('used', 'Used', array['https://b.example/cb'], now() - interval '8 days'),
       ('recent', 'Recent', array['https://c.example/cb'], now() - interval '6 days'),
       ('https://chatgpt.com/oauth/client.json', 'ChatGPT', array['https://chatgpt.com/cb'], now() - interval '8 days'),
       ('https://chatgpt.com/oauth/used/client.json', 'ChatGPT', array['https://chatgpt.com/cb'], now() - interval '8 days')`,
    )
    await sql(
      `insert into session.oauth_grant
       (id, principal, code, generation, revoked, client_id, redirect_uri, challenge, code_hash, code_expires, connected)
       values ('grant', 'owner@example.com', 'used', 0, true, 'used', 'https://b.example/cb', 'c', 'h', 0, now()),
       ('document', 'owner@example.com', 'used', 0, true, 'https://chatgpt.com/oauth/used/client.json',
        'https://chatgpt.com/cb', 'c', 'h2', 0, now())`,
    )
    expect((await register()).status).toBe(201)
    const kept = await sql<{ id: string }>("select id from session.oauth_client where name <> 'Claude' order by id")
    expect(kept.map((row) => row.id)).toEqual(["https://chatgpt.com/oauth/used/client.json", "recent", "used"])
  })
})
