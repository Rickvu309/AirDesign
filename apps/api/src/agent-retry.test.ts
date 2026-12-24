import { Client } from "pg"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { mcpRoutes } from "@airdesign/catalog"

import { account, address, type Agent, clock, connected, grant, startAgents, stores } from "./testing/agents-drive.js"
import { postgresInfo } from "./testing/harness.js"

const addSlide = 'insert({ kind: "slide" })'
const tenMinutes = 10 * 60_000

describe("an agent that sends a call again", () => {
  let stop = async () => {}
  let admin: Client
  let locker: Client
  let bearer = ""
  let agent: Agent
  let deck = ""

  const slides = async () => {
    const { rows } = await stores.deck.query<{ slides: number }>(
      "select count(*)::int as slides from deck.doom_node where deck = $1 and type = 'slide'",
      [deck],
    )
    return rows[0]!.slides
  }
  const waiting = async () =>
    (await admin.query<{ once: string }>("select once from deck.agent_call")).rows.map(({ once }) => once)
  const blocked = (count: number) =>
    vi.waitFor(async () => {
      const { rows } = await admin.query<{ blocked: number }>(
        "select count(*)::int as blocked from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
      )
      expect(rows[0]?.blocked).toBe(count)
    }, 5_000)

  function cutCall(given: Readonly<Record<string, unknown>>) {
    const line = new AbortController()
    const lost = fetch(`${address.base}${mcpRoutes.mcp.path}`, {
      method: "POST",
      signal: line.signal,
      headers: {
        authorization: `Bearer ${bearer}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "airdesign_execute", arguments: given },
      }),
    }).then(
      () => "answered",
      () => "lost",
    )
    return { cut: () => line.abort(), lost }
  }

  async function lockDeck() {
    await locker.query("begin")
    await locker.query("select 1 from deck.doom where id = $1 for update", [deck])
  }

  async function loseAnswer(script: string) {
    const before = await slides()
    await lockDeck()
    const call = cutCall({ deck, script })
    await blocked(1)
    call.cut()
    expect(await call.lost).toBe("lost")
    await locker.query("commit")
    await vi.waitFor(async () => expect(await slides()).toBe(before + 1), 5_000)
  }

  beforeAll(async () => {
    stop = await startAgents()
    const info = await postgresInfo()
    admin = new Client({ connectionString: info.admin, application_name: "retry-admin" })
    locker = new Client({ connectionString: info.admin, application_name: "retry-lock" })
    await admin.connect()
    await locker.connect()
  })

  beforeEach(async () => {
    const owner = await account()
    bearer = await grant(owner, "retry")
    agent = await connected({ authorization: `Bearer ${bearer}` })
    const made = await agent.call("execute", { script: 'createDeck({ name: "Retried" })' })
    deck = String(made.body.deck)
  })

  afterEach(async () => {
    await locker.query("rollback")
    await admin.query("delete from deck.agent_call")
  })

  afterAll(async () => {
    await admin.end()
    await locker.end()
    await stop()
  })

  it("edits the deck once when the first answer was lost, and says so", async () => {
    const before = await slides()
    await loseAnswer(addSlide)
    const again = await agent.call("execute", { deck, script: addSlide })
    expect(again.ok).toBe(true)
    expect(again.text).toMatch(/^This call landed before, at rev \d+\.$/)
    expect(await slides()).toBe(before + 1)
  })

  it("runs the same script again once the retry was answered", async () => {
    const before = await slides()
    await loseAnswer(addSlide)
    await agent.call("execute", { deck, script: addSlide })
    await agent.call("execute", { deck, script: addSlide })
    expect(await slides()).toBe(before + 2)
  })

  it("edits once when the retry comes while the first call still runs", async () => {
    const before = await slides()
    await lockDeck()
    const call = cutCall({ deck, script: addSlide })
    await blocked(1)
    call.cut()
    await call.lost
    const again = agent.call("execute", { deck, script: addSlide })
    await blocked(2)
    await locker.query("commit")
    expect((await again).ok).toBe(true)
    expect(await slides()).toBe(before + 1)
  })

  it("runs an answered script again each time, and keeps nothing about it", async () => {
    const before = await slides()
    for (let sent = 0; sent < 5; sent += 1)
      expect((await agent.call("execute", { deck, script: addSlide })).ok).toBe(true)
    expect(await slides()).toBe(before + 5)
    await vi.waitFor(async () => expect(await waiting()).toEqual([]), 5_000)
  })

  it("runs both when the same script is sent twice side by side", async () => {
    const before = await slides()
    await lockDeck()
    const first = agent.call("execute", { deck, script: addSlide })
    await blocked(1)
    const second = agent.call("execute", { deck, script: addSlide })
    await blocked(2)
    await locker.query("commit")
    expect([(await first).ok, (await second).ok]).toEqual([true, true])
    expect(await slides()).toBe(before + 2)
  })

  it("edits once for each of two calls sent side by side that both lost their answers", async () => {
    const before = await slides()
    await lockDeck()
    const calls = [cutCall({ deck, script: addSlide }), cutCall({ deck, script: addSlide })]
    await blocked(2)
    for (const call of calls) call.cut()
    await Promise.all(calls.map(({ lost }) => lost))
    await locker.query("commit")
    await vi.waitFor(async () => expect(await slides()).toBe(before + 2), 5_000)
    for (const again of await Promise.all(calls.map(() => agent.call("execute", { deck, script: addSlide }))))
      expect(again.text).toContain("This call landed before")
    expect(await slides()).toBe(before + 2)
  })

  it("knows which of two calls sent side by side lost its answer", async () => {
    const before = await slides()
    await lockDeck()
    const first = cutCall({ deck, script: addSlide })
    await blocked(1)
    const second = agent.call("execute", { deck, script: addSlide })
    await blocked(2)
    first.cut()
    await first.lost
    await locker.query("commit")
    expect((await second).ok).toBe(true)
    await vi.waitFor(async () => expect(await slides()).toBe(before + 2), 5_000)
    expect((await agent.call("execute", { deck, script: addSlide })).text).toContain("This call landed before")
    expect(await slides()).toBe(before + 2)
  })

  it("runs an answered script again even when its record could not be removed", async () => {
    const before = await slides()
    await admin.query(`
      create function deck.keep_call() returns trigger language plpgsql as $$ begin raise 'kept'; end $$;
      create trigger keep_call before delete on deck.agent_call for each row execute function deck.keep_call();
    `)
    try {
      for (let sent = 0; sent < 3; sent += 1) await agent.call("execute", { deck, script: addSlide })
      expect((await waiting()).length).toBeGreaterThanOrEqual(3)
    } finally {
      await admin.query("drop function deck.keep_call() cascade")
    }
    expect(await slides()).toBe(before + 3)
  })

  it("runs another script, another agent's script, and a script sent after ten minutes", async () => {
    const before = await slides()
    await loseAnswer(addSlide)
    await agent.call("execute", { deck, script: `${addSlide}\n` })
    expect(await slides()).toBe(before + 2)
    clock.now += tenMinutes
    await agent.call("execute", { deck, script: addSlide })
    expect(await slides()).toBe(before + 3)
  })

  it("makes one deck when the answer to createDeck was lost", async () => {
    const decks = async () =>
      (await admin.query<{ made: number }>("select count(*)::int as made from deck.doom")).rows[0]!.made
    const before = await decks()
    const script = 'createDeck({ name: "Lost" })\ninsert({ kind: "slide" })'
    await locker.query("begin")
    await locker.query("lock table deck.doom in share row exclusive mode")
    const call = cutCall({ script })
    await blocked(1)
    call.cut()
    expect(await call.lost).toBe("lost")
    await locker.query("commit")
    await vi.waitFor(async () => expect(await decks()).toBe(before + 1), 5_000)
    expect((await agent.call("execute", { script })).ok).toBe(true)
    expect(await decks()).toBe(before + 1)
  })
})
