import { randomBytes } from "node:crypto"
import { doomRoutes, mcpRoutes, readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Client, type Pool } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { editDoom, runPositions } from "./doom/doom-deck.js"
import { historyToTrim, trimAfterSave, trimBound, trimHistory } from "./doom/history-trim.js"
import { startIds } from "./doom/doom-start.js"
import type { Sql } from "./platform/pool.js"
import { standIn } from "./testing/stand-in.js"

const mails: Mail[] = []
let base = ""
let admin = new Client()
let owner = { email: "", cookie: "" }
let decks: Sql
let close = async () => {}

const person: doom.Author = { kind: "person", id: "tab-1" }
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })
const first = { id: startIds.slide, at: doom.orderKeyBetween(null, null) }

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "history-trim-session")
  const deck = openPool(info.deck, "history-trim-deck")
  decks = deck
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const served = await serve({
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => void mails.push(mail),
    trimHistory: true,
  })
  base = served.base
  const email = `trim${randomBytes(4).toString("hex")}@example.com`
  owner = { email, cookie: await signInByCode(base, mails, email) }
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end(), admin.end()])
  }
})

afterAll(async () => {
  await close()
})

const post = async (path: string, body: unknown) =>
  (await ask(base, "POST", path, body, owner.cookie)).json as Record<string, any>

const named = (deck: string): DeckId => {
  const read = readDeckId(deck)
  if (!read.ok) throw new Error(`not a deck id: ${deck}`)
  return read.deck
}

async function newDeck() {
  const deck = `trim${randomBytes(6).toString("hex")}`
  expect((await post(doomRoutes.create.path, { deck })).ok).toBe(true)
  return deck
}

async function landed(deck: string, edit: Record<string, unknown>) {
  const answer: Record<string, unknown> =
    (edit.author as doom.Author).kind === "agent"
      ? await editDoom(decks, { deck: named(deck), edit }, standIn(owner.email, edit.author as doom.Author))
      : await post(doomRoutes.edit.path, { deck, edit })
  expect(answer).toMatchObject({ ok: true })
  return answer.rev as number
}

const moved = (deck: string, once: string, x: number) =>
  landed(deck, { once, author: person, writes: [{ node: startIds.title, prop: "box", value: box(x) }] })

const age = (deck: string, upTo: number, interval: string) =>
  admin.query("update deck.doom_edit set landed = now() - $3::interval where deck = $1 and rev <= $2", [
    deck,
    upTo,
    interval,
  ])

const log = async (deck: string) =>
  (
    await admin.query<{ rev: number; once: string; edit: Record<string, unknown>; replaced: unknown }>(
      "select rev, once, edit, replaced from deck.doom_edit where deck = $1 order by rev",
      [deck],
    )
  ).rows

const floorOf = async (deck: string) =>
  (await admin.query<{ trimmed: number }>("select trimmed from deck.doom where id = $1", [deck])).rows[0]!.trimmed

async function trimmedAll(deck: string) {
  for (let rounds = 0; rounds < 10_000; rounds += 1) if ((await trimHistory(decks, named(deck))).length === 0) return
  throw new Error("the trim never finished")
}

async function folded(deck: string) {
  const answer = await post(doomRoutes.open.path, { deck })
  expect(answer.ok).toBe(true)
  return answer.fold as { readonly rev: number; readonly nodes: Record<string, Record<string, unknown>> }
}

async function connectAgent() {
  const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), {
      requestInit: { headers: { cookie: owner.cookie } },
    }),
  )
  const raw = async (name: string, args: Record<string, unknown>) =>
    (await client.callTool({ name: `airdesign_${name}`, arguments: args })).structuredContent as Record<string, any>
  const call = async (name: string, args: Record<string, unknown>) => {
    const answer = await raw(name, args)
    if (answer.ok !== true) throw new Error(JSON.stringify(answer))
    return answer
  }
  return { client, call, raw }
}

describe("trimming edit history older than 7 days", () => {
  it("leaves each edit older than 7 days as its marks and keeps every younger edit whole", async () => {
    const deck = await newDeck()
    const once = await moved(deck, "old-1", 10)
    const twice = await moved(deck, "old-2", 20)
    const young = await moved(deck, "young", 30)
    await age(deck, twice, "8 days")
    const before = await log(deck)
    const fold = await folded(deck)

    await trimmedAll(deck)

    const after = await log(deck)
    expect(await floorOf(deck)).toBe(twice)
    expect(after.map(({ rev, once }) => [rev, once])).toEqual(before.map(({ rev, once }) => [rev, once]))
    expect(after.find(({ rev }) => rev === once)).toMatchObject({ edit: { trimmed: true, author: person } })
    expect(after.find(({ rev }) => rev === once)!.edit).not.toHaveProperty("kept")
    expect(after.find(({ rev }) => rev === twice)!.edit).toEqual({
      trimmed: true,
      author: person,
      kept: [{ node: startIds.title, prop: "box", value: box(20) }],
    })
    expect(after.filter(({ rev }) => rev <= twice).every(({ edit }) => edit.trimmed === true)).toBe(true)
    expect(after.filter(({ rev }) => rev >= young)).toEqual(before.filter(({ rev }) => rev >= young))
    expect(await folded(deck)).toEqual(fold)
  })

  it("tells a tab whose cursor sits below the trim to read the deck again, and answers the same edits above it", async () => {
    const deck = await newDeck()
    await moved(deck, "old", 10)
    const young = await moved(deck, "young", 20)
    await age(deck, young - 1, "8 days")
    const above = await post(doomRoutes.since.path, { deck, rev: young - 1 })
    await trimmedAll(deck)

    expect(await post(doomRoutes.since.path, { deck, rev: young - 2 })).toMatchObject({ ok: false, refusal: "cursor" })
    expect(await post(doomRoutes.since.path, { deck, rev: 0 })).toMatchObject({ ok: false, refusal: "cursor" })
    expect(await post(doomRoutes.since.path, { deck, rev: young - 1 })).toEqual(above)
  })

  it("answers a once that landed before the trim as landed, so a queued edit sent again never lands twice", async () => {
    const deck = await newDeck()
    const queued = await moved(deck, "queued", 10)
    const later = await moved(deck, "later", 20)
    await age(deck, later, "30 days")
    await trimmedAll(deck)
    expect(await floorOf(deck)).toBe(later)

    expect(await post(doomRoutes.open.path, { deck, onces: ["queued"] })).toMatchObject({
      ok: true,
      fold: { onces: { queued } },
    })
    expect(
      await post(doomRoutes.edit.path, {
        deck,
        edit: { once: "queued", author: person, writes: [{ node: startIds.title, prop: "box", value: box(10) }] },
      }),
    ).toMatchObject({ ok: true, rev: queued })
    expect((await folded(deck)).nodes[startIds.title]).toMatchObject({ box: box(20) })
  })

  it("trims at most a bounded number of edits in one call, and each later save carries on from there", async () => {
    const deck = await newDeck()
    const edge = await moved(deck, "edge", 0)
    const many = trimBound.rows * 2 + 7
    await admin.query(
      `insert into deck.doom_edit (deck, rev, once, edit, landed)
       select $1, $2 + n, 'bulk-' || n, jsonb_build_object('once', 'bulk-' || n, 'author', $3::jsonb, 'writes', '[]'::jsonb),
         now() - interval '30 days'
       from generate_series(1, $4) n`,
      [deck, edge, JSON.stringify(person), many],
    )
    await admin.query("update deck.doom set rev = rev + $2 where id = $1", [deck, many])
    await age(deck, edge + many, "30 days")
    const fold = await folded(deck)

    expect(await trimHistory(decks, named(deck))).toEqual([
      { kind: "person edit", rows: trimBound.rows, bytes: expect.any(Number) },
    ])
    expect(await floorOf(deck)).toBe(trimBound.rows)
    expect(await folded(deck)).toEqual(fold)
    await moved(deck, "save-1", 1)
    expect(await floorOf(deck)).toBe(trimBound.rows * 2)
    await moved(deck, "save-2", 2)
    expect(await floorOf(deck)).toBe(edge + many)
  })

  it("skips the trim after a save while every connection is busy, and trims on a later save", async () => {
    const deck = await newDeck()
    const young = await moved(deck, "young", 5)
    await age(deck, young, "8 days")
    const pool = decks as Pool
    const held = await Promise.all(Array.from({ length: pool.options.max }, () => pool.connect()))
    try {
      await trimAfterSave(pool, deck, true)
    } finally {
      for (const client of held) client.release()
    }
    expect(await floorOf(deck)).toBe(0)
    await trimAfterSave(pool, deck, true)
    expect(await floorOf(deck)).toBe(young)
  })

  it("gives the bytes a trim frees back to the account's stored total, only for edits that total counted", async () => {
    const counted = async (deck: string) =>
      (
        await admin.query<{ stored: string; text: string }>(
          `select d.stored::text as stored,
             (select sum(octet_length(e.edit::text) + coalesce(octet_length(e.replaced::text), 0)) from deck.doom_edit e where e.deck = d.id)::text as text
           from deck.doom d where d.id = $1`,
          [deck],
        )
      ).rows[0]!
    const fresh = await newDeck()
    const before = await moved(fresh, "a", 1)
    await moved(fresh, "b", 2)
    const young = await moved(fresh, "c", 3)
    await age(fresh, young - 1, "8 days")
    const was = await counted(fresh)
    expect(before).toBe(2)
    await trimmedAll(fresh)
    const now = await counted(fresh)
    expect(BigInt(was.stored) - BigInt(now.stored)).toBe(BigInt(was.text) - BigInt(now.text))
    expect(BigInt(now.stored)).toBeGreaterThan(0n)

    const older = await newDeck()
    await moved(older, "a", 1)
    const last = await moved(older, "b", 2)
    await admin.query("update deck.doom set counted_after = rev where id = $1", [older])
    await moved(older, "c", 3)
    await age(older, last, "8 days")
    const kept = (await counted(older)).stored
    await trimmedAll(older)
    expect(await floorOf(older)).toBe(last)
    expect((await counted(older)).stored).toBe(kept)
  })

  it("counts in a dry run exactly what a real run then trims, and changes nothing while counting", async () => {
    const deck = await newDeck()
    await moved(deck, "a", 1)
    await moved(deck, "b", 2)
    const young = await moved(deck, "c", 3)
    await age(deck, young - 1, "9 days")
    const before = await log(deck)

    const counted = await historyToTrim(decks, deck)
    expect(await log(deck)).toEqual(before)
    expect(await floorOf(deck)).toBe(0)
    expect(counted.reduce((sum, { rows }) => sum + rows, 0)).toBe(young - 1)
    expect(await trimHistory(decks, named(deck))).toEqual(counted)
    expect(await historyToTrim(decks, deck)).toEqual([])
  })

  it("trims as of an earlier time when asked, and never as of a later one", async () => {
    const deck = await newDeck()
    const young = await moved(deck, "young", 5)
    await age(deck, young - 1, "8 days")
    const day = 86_400_000

    expect(await historyToTrim(decks, deck, new Date(Date.now() - 2 * day))).toEqual([])
    expect(await historyToTrim(decks, deck, new Date(Date.now() + 30 * day))).toEqual(await historyToTrim(decks, deck))
    expect(await trimHistory(decks, named(deck), new Date(Date.now() - 2 * day))).toEqual([])
    expect(await floorOf(deck)).toBe(0)
  })

  it("leaves the deck whole when a trim stops inside its call, and the next call carries on", async () => {
    const deck = await newDeck()
    const young = await moved(deck, "young", 5)
    await age(deck, young - 1, "8 days")
    const before = await log(deck)
    await admin.query("begin")
    await admin.query("select * from deck.trim_history($1, $2, $3, null, true)", [
      deck,
      doom.limits.undoDays,
      trimBound.rows,
    ])
    await admin.query("rollback")

    expect(await log(deck)).toEqual(before)
    expect(await floorOf(deck)).toBe(0)
    expect((await post(doomRoutes.since.path, { deck, rev: 0 })).ok).toBe(true)
    await trimmedAll(deck)
    expect(await floorOf(deck)).toBe(young - 1)
  })

  it("undoes an agent run 6 days 23 hours old after older edits are trimmed, and refuses one 7 days 1 minute old with today's words", async () => {
    const { client, call, raw } = await connectAgent()
    try {
      const { deck } = await call("execute", { script: 'createDeck({ name: "Edge" })' })
      const aged = await call("execute", { deck, script: 'insert({ kind: "slide" })' })
      const kept = await call("execute", { deck, script: 'insert({ kind: "slide" })' })
      const keptAt = (await log(deck)).find(({ edit }) => (edit.author as { run?: string }).run === kept.runId)!.rev
      await age(deck, keptAt - 1, "7 days 1 minute")
      await admin.query(
        "update deck.doom_edit set landed = now() - interval '6 days 23 hours' where deck = $1 and rev >= $2",
        [deck, keptAt],
      )
      await trimmedAll(deck)
      expect(await floorOf(deck)).toBe(keptAt - 1)

      const before = await folded(deck)
      expect(await raw("undo_run", { deck, runId: aged.runId })).toMatchObject({
        ok: false,
        reason: "failed",
        refusal: "expired",
        note: "Unable to undo. This run is more than 7 days old, and undo reaches back 7 days.",
      })
      expect((await folded(deck)).nodes).toEqual(before.nodes)
      await call("undo_run", { deck, runId: kept.runId })
      expect((await folded(deck)).nodes[kept.result as string]?.parent ?? null).toBeNull()
      await call("undo_run", { deck, runId: kept.runId, redo: true })
      expect((await folded(deck)).nodes[kept.result as string]?.parent).toEqual(
        before.nodes[kept.result as string]!.parent,
      )
    } finally {
      await client.close()
    }
  })

  it("refuses a run with a trimmed edit as too old even when the server clock later goes back", async () => {
    const deck = await newDeck()
    const agent = { kind: "agent", id: "aira", run: "run-1" }
    const started = await landed(deck, {
      once: "a1",
      author: agent,
      phase: "start",
      writes: [{ node: startIds.title, prop: "box", value: box(10) }],
    })
    await landed(deck, { once: "a2", author: agent, writes: [{ node: startIds.title, prop: "box", value: box(20) }] })
    await age(deck, started, "8 days")
    await trimmedAll(deck)
    await admin.query("update deck.doom_edit set landed = now() where deck = $1", [deck])

    expect(await post(doomRoutes.run.path, { deck, run: "run-1" })).toMatchObject({ ok: false, refusal: "expired" })
  })

  it("keeps which edits started and stopped a run", async () => {
    const deck = await newDeck()
    const agent = { kind: "agent", id: "aira", run: "run-1" }
    const writes = (x: number) => [{ node: startIds.title, prop: "box", value: box(x) }]
    await landed(deck, { once: "a1", author: agent, phase: "start", writes: writes(10) })
    await landed(deck, { once: "a2", author: agent, writes: writes(20) })
    const stopped = await landed(deck, { once: "a3", author: agent, phase: "stop", writes: [] })
    const phases = async () => (await log(deck)).map(({ rev, edit }) => [rev, edit.phase])
    const before = await phases()
    await age(deck, stopped, "8 days")

    await trimmedAll(deck)

    expect(await floorOf(deck)).toBe(stopped)
    expect(before.map(([, phase]) => phase)).toEqual(expect.arrayContaining(["start", "stop"]))
    expect(await phases()).toEqual(before)
  })

  it("reads a run's start positions and run times from trimmed edits the same as from whole ones", async () => {
    const deck = await newDeck()
    const group = doom.nodeId("trim:1")
    await landed(deck, {
      once: "group",
      author: person,
      writes: [
        { node: group, prop: "type", value: "frame" },
        { node: group, prop: "parent", value: first },
        { node: group, prop: "box", value: { ...box(0), rotation: 30 } },
        { node: startIds.title, prop: "parent", value: { id: group, at: doom.orderKeyBetween(null, null) } },
      ],
    })
    const old = await moved(deck, "drag", 15)
    const run = await landed(deck, {
      once: "run",
      author: { kind: "agent", id: "aira", run: "run-1" },
      phase: "start",
      writes: [{ node: startIds.title, prop: "box", value: box(25) }],
    })
    await moved(deck, "after", 35)
    await age(deck, old, "8 days")
    const nodes = [startIds.title]
    const positions = async () => {
      const read = await runPositions(decks, { deck: named(deck), rev: run - 1, nodes }, owner.email)
      return { parent: read?.parent(startIds.title), rotation: read?.rotation(group) }
    }
    const times = () => post(doomRoutes.runs.path, { deck, runs: ["run-1"] })
    const whole = { positions: await positions(), times: await times() }
    await trimmedAll(deck)

    expect(await floorOf(deck)).toBe(old)
    expect(whole.positions).toEqual({ parent: group, rotation: 30 })
    expect({ positions: await positions(), times: await times() }).toEqual(whole)
  })
})
