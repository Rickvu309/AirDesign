import { randomBytes } from "node:crypto"
import { request as httpRequest } from "node:http"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { toolLimit, toolLimited } from "./testing/mcp-expected.js"
import { postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"

const origins = { publicOrigin: "https://app.example", siteOrigin: "https://site.example" }

const listCall = {
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name: "airdesign_get_app_state", arguments: {} },
}

const address = (mark: string) => `${mark}${randomBytes(4).toString("hex")}@example.com`

async function served(mark: string, now: () => number, wrap: (pool: Sql) => Sql = (pool) => pool) {
  const mails: Mail[] = []
  const info = await postgresInfo()
  const session = openPool(info.session, `mcp-tool-limit-${mark}-session`)
  const deck = openPool(info.deck, `mcp-tool-limit-${mark}-deck`)
  const listen = new DeckListen(info.listen)
  const server = await serve({
    ...origins,
    session: wrap(session),
    deck,
    listen,
    now,
    send: async (mail) => {
      mails.push(mail)
    },
  })
  return {
    base: server.base,
    sign: (email: string) => signInByCode(server.base, mails, email),
    close: async () => {
      await server.close()
      await listen.close()
      await Promise.all([session.end(), deck.end()])
    },
  }
}

async function withMcp(base: string, cookie: string, use: (client: Client) => Promise<void>): Promise<void> {
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { cookie } } }),
  )
  try {
    await use(client)
  } finally {
    await client.close()
  }
}

const call = (client: Client, name: string, args: Record<string, unknown> = {}) =>
  client.callTool({ name: `airdesign_${name}`, arguments: args })

describe("the tool call limit through mcp", () => {
  let clock = 1_000_000
  let app: Awaited<ReturnType<typeof served>>

  beforeAll(async () => {
    app = await served("clock", () => clock)
  })

  afterAll(async () => {
    await app.close()
  })

  it("counts a refusal toward the limit and refuses the next call until the window moves on", async () => {
    await withMcp(app.base, await app.sign(address("clock")), async (client) => {
      const missing = await call(client, "execute", { deck: "neverthere", script: "get()" })
      expect((missing.structuredContent as { refusal?: string }).refusal).toBe("deck")
      for (let count = 1; count < 300; count += 1) expect((await call(client, "get_app_state")).isError).toBeFalsy()
      const blocked = await call(client, "get_app_state")
      expect(blocked.isError).toBe(true)
      expect(blocked.structuredContent).toEqual(toolLimited)
      clock += 300_000
      expect((await call(client, "get_app_state")).isError).toBeFalsy()
    })
  }, 60_000)

  it("refuses the call past the limit after a new sign-in", async () => {
    const email = address("cap")
    await withMcp(app.base, await app.sign(email), async (client) => {
      for (let count = 0; count < 300; count += 1) expect((await call(client, "get_app_state")).isError).toBeFalsy()
      expect((await call(client, "get_app_state")).structuredContent).toEqual(toolLimited)
    })
    await withMcp(app.base, await app.sign(email), async (client) => {
      expect((await call(client, "get_app_state")).structuredContent).toEqual(toolLimited)
    })
  }, 60_000)

  it("counts overlapping tool calls once each", async () => {
    const requests = 303
    let lookups = 0
    let markAllSignedIn = () => {}
    const allSignedIn = new Promise<void>((resolve) => {
      markAllSignedIn = resolve
    })
    const counted = await served(
      "overlap",
      () => 1_000_000,
      (pool) =>
        new Proxy(pool, {
          get(target, prop, receiver) {
            if (prop !== "query") return Reflect.get(target, prop, receiver)
            const query = target.query.bind(target) as (sql: unknown, params?: unknown[]) => Promise<unknown>
            return async (sql: unknown, params?: unknown[]) => {
              const result = await query(sql, params)
              if (typeof sql === "string" && sql.includes("session.access")) {
                lookups += 1
                if (lookups === requests) markAllSignedIn()
              }
              return result
            }
          },
        }) as Sql,
    )
    try {
      const cookie = await app.sign(address("race"))
      const payload = Buffer.from(JSON.stringify(listCall))
      const url = new URL(`${counted.base}/mcp`)
      const held = Array.from({ length: requests }, () => {
        let release = () => {}
        const answer = new Promise<string>((resolve, reject) => {
          const sent = httpRequest(
            {
              hostname: "127.0.0.1",
              port: url.port,
              path: url.pathname,
              method: "POST",
              headers: {
                "content-type": "application/json",
                accept: "application/json, text/event-stream",
                "content-length": String(payload.length),
                cookie,
              },
            },
            (res) => {
              const chunks: Buffer[] = []
              res.on("data", (chunk: Buffer) => chunks.push(chunk))
              res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")))
            },
          )
          sent.on("error", reject)
          sent.write(payload.subarray(0, 1))
          release = () => sent.end(payload.subarray(1))
        })
        return { release, answer }
      })
      await allSignedIn
      await new Promise((resolve) => setImmediate(resolve))
      for (const each of held) each.release()
      const texts = await Promise.all(held.map((each) => each.answer))
      expect(texts.filter((text) => !text.includes(toolLimit))).toHaveLength(300)
      expect(texts.filter((text) => text.includes(toolLimit))).toHaveLength(3)
    } finally {
      await counted.close()
    }
  }, 60_000)
})
