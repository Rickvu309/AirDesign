import type { ChildProcess } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"

import { airaRoutes } from "@airdesign/catalog"
import { Client as Agent, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Client } from "pg"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { startApi } from "./start-api.js"
import { address, grant } from "./testing/agents-drive.js"
import { ask, postgresInfo, type PostgresInfo } from "./testing/harness.js"
import { childEnvFrom, printed, reportedPort, spawnEntry, stopped, untilHealth } from "./testing/start-entry.js"

const childEnv = childEnvFrom(process.env)

type Api = { readonly child: ChildProcess; readonly base: string }

const addSlide = 'insert({ kind: "slide" })'
const reply = [
  {
    type: "message_start",
    message: {
      id: "msg_swap",
      type: "message",
      role: "assistant",
      model: "test",
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 1 },
    },
  },
  { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Finished" } },
  { type: "content_block_stop", index: 0 },
  { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } },
  { type: "message_stop" },
]
  .map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
  .join("")

describe("a release that replaces the API while work is in progress", () => {
  const token = randomBytes(16).toString("hex")
  const email = `swap${randomBytes(4).toString("hex")}@example.com`
  const cookie = `airdesign.session=${token}`
  const children: ChildProcess[] = []
  const agents: Agent[] = []
  const model = { asked: () => undefined as void, answer: Promise.resolve() }
  let stand: Server
  let admin: Client
  let locker: Client
  let old: Api
  let next: Api
  let deck = ""

  const apiEnv = (info: PostgresInfo) =>
    childEnv({
      SESSION_DATABASE_URL: info.session,
      DECK_DATABASE_URL: info.deck,
      LISTEN_DATABASE_URL: info.listen,
      AIRA_ANTHROPIC_KEY: "test-key-not-real",
      AIRA_USER_SECRET: "test-user-secret-not-real-0123456789abcdef",
      AIRA_COUNTRY_CHECK: "off",
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${String((stand.address() as AddressInfo).port)}`,
    })

  async function started(): Promise<Api> {
    const child = spawnEntry(apiEnv(await postgresInfo()))
    children.push(child)
    const { port } = await reportedPort(child)
    await untilHealth(port, child)
    return { child, base: `http://127.0.0.1:${String(port)}` }
  }

  async function agentOn({ base }: Api, latest = false, headers: Record<string, string> = { cookie }): Promise<Agent> {
    const agent = new Agent(
      { name: "airdesign-test", version: "0.0.0" },
      latest ? { versionNegotiation: { mode: "auto" } } : {},
    )
    await agent.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers } }))
    agents.push(agent)
    return agent
  }

  const post = (api: Pick<Api, "base">, path: string, body: unknown) => ask(api.base, "POST", path, body, cookie)
  const since = (api: Api, rev: number) => post(api, "/doom/since", { deck, rev, wait: true })
  const turn = (api: Pick<Api, "base">) =>
    post(api, airaRoutes.turn.path, { deck, messages: [{ role: "user", content: "Hi" }] })
  const named = (value: string, once: string) => ({
    deck,
    edit: { once, author: { kind: "person", id: "tab" }, writes: [{ node: "s:1", prop: "name", value }] },
  })

  async function savedRev(): Promise<number> {
    const { rows } = await admin.query<{ rev: number }>("select rev from deck.doom where id = $1", [deck])
    return Number(rows[0]?.rev)
  }

  async function lockDeck(): Promise<void> {
    await locker.query("begin")
    await locker.query("select 1 from deck.doom where id = $1 for update", [deck])
  }

  const untilBlocked = (count: number) =>
    vi.waitFor(async () => {
      const { rows } = await admin.query<{ blocked: number }>(
        "select count(*)::int as blocked from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
      )
      expect(rows[0]?.blocked).toBe(count)
    }, 5_000)

  function replace(api: Api) {
    const leaving = printed(api.child, /^api stopping, requests in progress (\d+)$/m)
    const exit = stopped(api.child)
    api.child.kill("SIGTERM")
    return { leaving, exit }
  }

  beforeAll(async () => {
    const info = await postgresInfo()
    admin = new Client({ connectionString: info.admin, application_name: "swap-admin" })
    locker = new Client({ connectionString: info.admin, application_name: "swap-lock" })
    await admin.connect()
    await locker.connect()
    await admin.query("insert into session.account (email) values ($1)", [email])
    await admin.query("insert into session.access (token, email, issued) values ($1, $2, now())", [
      createHash("sha256").update(token).digest("hex"),
      email,
    ])
    stand = createServer((req, res) => {
      req.resume()
      req.on("end", () => {
        if (req.url?.includes("count_tokens")) {
          res.writeHead(200, { "content-type": "application/json" }).end('{"input_tokens":10}')
          return
        }
        model.asked()
        void model.answer.then(() => res.writeHead(200, { "content-type": "text/event-stream" }).end(reply))
      })
    })
    await new Promise<void>((resolve) => stand.listen(0, "127.0.0.1", resolve))
  })

  beforeEach(async () => {
    ;[old, next] = await Promise.all([started(), started()])
    deck = `swap${randomBytes(4).toString("hex")}`
    expect((await post(old, "/doom/create", { deck })).status).toBe(200)
  }, 20_000)

  afterEach(async () => {
    await locker.query("rollback")
    for (const agent of agents.splice(0)) await agent.close()
    for (const child of children.splice(0)) child.kill("SIGKILL")
  })

  afterAll(async () => {
    stand.closeAllConnections()
    stand.close()
    await admin.end()
    await locker.end()
  })

  it("answers an agent's call and a save that were in progress, each written once", async () => {
    const before = await savedRev()
    const agent = await agentOn(old)
    await lockDeck()
    const call = agent.callTool({ name: "airdesign_execute", arguments: { deck, script: addSlide } })
    await untilBlocked(1)
    const save = post(old, "/doom/edit", named("Kept", "swap-save"))
    await untilBlocked(2)

    const { leaving, exit } = replace(old)
    expect((await leaving)[1]).toBe("2")
    await expect(ask(old.base, "GET", "/health")).rejects.toThrow("ECONNREFUSED")
    await locker.query("commit")

    expect((await call).structuredContent).toMatchObject({ ok: true })
    expect((await save).json).toMatchObject({ ok: true })
    expect((await exit).code).toBe(0)
    expect(await savedRev()).toBe(before + 2)
    expect((await post(next, "/doom/edit", named("Kept", "swap-save"))).json).toMatchObject({ ok: true })
    expect(await savedRev()).toBe(before + 2)
  }, 30_000)

  it("edits once when the server dies after the edit and before the answer, and the agent tries again", async () => {
    address.base = old.base
    const headers = { authorization: `Bearer ${await grant({ email, cookie }, "swap")}` }
    const before = await savedRev()
    const agent = await agentOn(old, false, headers)
    await locker.query("begin")
    await locker.query("lock table deck.doom_edit in share mode")
    const call = agent.callTool({ name: "airdesign_execute", arguments: { deck, script: addSlide } }).then(
      () => "answered",
      () => "lost",
    )
    await untilBlocked(1)
    old.child.kill("SIGSTOP")
    await locker.query("commit")
    await vi.waitFor(async () => expect(await savedRev()).toBe(before + 1), 5_000)
    old.child.kill("SIGKILL")
    expect(await call).toBe("lost")

    const again = await agentOn(next, false, headers)
    const retried = await again.callTool({ name: "airdesign_execute", arguments: { deck, script: addSlide } })
    expect(retried.structuredContent).toMatchObject({
      ok: true,
      rev: before + 1,
      note: `This call landed before, at rev ${String(before + 1)}.`,
    })
    expect(await savedRev()).toBe(before + 1)
  }, 30_000)

  it("finishes an Aira turn, and the next server takes the next one at once", async () => {
    let answer = () => undefined as void
    model.answer = new Promise((resolve) => {
      answer = resolve
    })
    const asked = new Promise<void>((resolve) => {
      model.asked = resolve
    })
    const first = turn(old)
    await asked
    const { leaving, exit } = replace(old)
    await leaving
    answer()
    expect((await first).text).toContain('"type":"end","ok":true')
    expect((await exit).code).toBe(0)
    const { rows } = await admin.query("select outcome from session.aira_turn where email = $1", [email])
    expect(rows).toEqual([{ outcome: "settled" }])
    expect((await turn(next)).text).toContain('"type":"end","ok":true')
  }, 30_000)

  it("closes an Aira turn that outlasts the wait, so the account is not locked out of its next one", async () => {
    model.answer = new Promise(() => undefined)
    const asked = new Promise<void>((resolve) => {
      model.asked = resolve
    })
    const lines: string[] = []
    const env = apiEnv(await postgresInfo())
    vi.stubEnv("ANTHROPIC_BASE_URL", env.ANTHROPIC_BASE_URL)
    const short = startApi(env, (_stream, line) => lines.push(line), 50)
    if ("refusal" in short) throw new Error(short.refusal)
    await new Promise<void>((resolve) => short.server.listen(0, "127.0.0.1", resolve))
    const base = `http://127.0.0.1:${String((short.server.address() as AddressInfo).port)}`
    const cut = expect(turn({ base })).rejects.toThrow("socket hang up")
    await asked
    await short.stop()
    await cut
    vi.unstubAllEnvs()
    expect(lines).toContain("api stopped, requests cut 1")
    const { rows } = await admin.query("select outcome from session.aira_turn where email = $1", [email])
    expect(rows.map(({ outcome }) => outcome)).not.toContain("open")
    model.answer = Promise.resolve()
    expect((await turn(next)).text).toContain('"type":"end","ok":true')
  }, 30_000)

  it("turns away an agent that starts listening while the last work finishes", async () => {
    const agent = await agentOn(old, true)
    await lockDeck()
    const save = post(old, "/doom/edit", named("Kept", "swap-late"))
    await untilBlocked(1)
    await locker.query("lock table session.access in access exclusive mode")
    const listening = expect(agent.listen({ toolsListChanged: true })).rejects.toThrow()
    await untilBlocked(2)
    const { leaving, exit } = replace(old)
    await leaving
    await locker.query("commit")
    expect((await save).json).toMatchObject({ ok: true })
    await listening
    expect((await exit).code).toBe(0)
  }, 30_000)

  it("lets a waiting editor and a listening agent go at once, so the next server tells them of the next edit", async () => {
    const rev = await savedRev()
    const agent = await agentOn(old, true)
    const listening = await agent.listen({ toolsListChanged: true })
    const waiting = since(old, rev)
    await ask(old.base, "GET", "/health")
    const { leaving, exit } = replace(old)
    expect((await leaving)[1]).toBe("2")
    const quiet = await waiting
    expect(quiet.json).toMatchObject({ ok: true, rev, edits: [] })
    expect(quiet.headers.connection).toBe("close")
    expect(await listening.closed).toBe("graceful")
    expect((await exit).code).toBe(0)

    const told = since(next, rev)
    await ask(next.base, "GET", "/health")
    await post(next, "/doom/edit", named("Told", "swap-told"))
    expect((await told).json).toMatchObject({ ok: true, rev: rev + 1 })
  }, 30_000)
})
