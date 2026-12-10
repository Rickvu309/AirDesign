import { randomBytes } from "node:crypto"
import { doomRoutes, mcpRoutes, readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import fc from "fast-check"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { editDoom, runPositions } from "./doom/doom-deck.js"
import { trimHistory } from "./doom/history-trim.js"
import { startIds } from "./doom/doom-start.js"
import type { Sql } from "./platform/pool.js"
import { standIn } from "./testing/stand-in.js"

const mails: Mail[] = []
let base = ""
let admin = new Client()
let owner = { email: "", cookie: "" }
let decks: Sql
let mcp = new McpClient({ name: "airdesign-test", version: "0.0.0" })
let agentId = ""
let shift = 0
let close = async () => {}

const person: doom.Author = { kind: "person", id: "tab-1" }
const box = (x: number, rotation = 0) => ({ x, y: 0, w: 100, h: 50, rotation, flipH: false, flipV: false })
const frames = [doom.nodeId("p:1"), doom.nodeId("p:2")]
const layers = [startIds.title, ...frames]
const ages = ["1 day", "6 days 23 hours", "7 days 1 minute", "8 days", "30 days"]
const place = (id: doom.NodeId) => ({ id, at: doom.orderKeyBetween(null, null) })
const second = doom.nodeId("q:1")
const holders = [startIds.slide, second, ...frames]

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "history-trim-property-session")
  const deck = openPool(info.deck, "history-trim-property-deck")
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
    now: () => Date.now() + shift,
  })
  base = served.base
  const email = `trimprop${randomBytes(4).toString("hex")}@example.com`
  owner = { email, cookie: await signInByCode(base, mails, email) }
  await mcp.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), {
      requestInit: { headers: { cookie: owner.cookie } },
    }),
  )
  const made = (await tool("execute", { script: 'createDeck({ name: "Probe" })' })) as { deck: string }
  await tool("execute", { deck: made.deck, script: 'insert({ kind: "slide" })' })
  const runs = (await post(doomRoutes.open.path, { deck: made.deck })).fold.runs as Record<string, { agent: string }>
  agentId = Object.values(runs)[0]!.agent
  close = async () => {
    await mcp.close()
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end(), admin.end()])
  }
}, 60_000)

afterAll(async () => {
  await close()
})

const post = async (path: string, body: unknown) =>
  (await ask(base, "POST", path, body, owner.cookie)).json as Record<string, any>

const tool = async (name: string, args: Record<string, unknown>) => {
  shift += 300_001
  return (await mcp.callTool({ name: `airdesign_${name}`, arguments: args })).structuredContent as Record<
    string,
    unknown
  >
}

const named = (deck: string): DeckId => {
  const read = readDeckId(deck)
  if (!read.ok) throw new Error(`not a deck id: ${deck}`)
  return read.deck
}

type Step =
  | { readonly kind: "move"; readonly layer: number; readonly x: number }
  | { readonly kind: "nest"; readonly into: number }
  | { readonly kind: "drop"; readonly back: boolean }
  | {
      readonly kind: "run"
      readonly layer: number
      readonly x: number
      readonly more: boolean
      readonly insert: boolean
      readonly hop: boolean
    }
  | { readonly kind: "turn"; readonly run: number; readonly redo: boolean }
  | { readonly kind: "age"; readonly share: number; readonly days: number }

const steps = fc.array(
  fc.oneof(
    fc.record({ kind: fc.constant("move" as const), layer: fc.nat(2), x: fc.integer({ min: 0, max: 900 }) }),
    fc.record({ kind: fc.constant("nest" as const), into: fc.nat(3) }),
    fc.record({ kind: fc.constant("drop" as const), back: fc.boolean() }),
    fc.record({
      kind: fc.constant("run" as const),
      layer: fc.nat(2),
      x: fc.integer({ min: 0, max: 900 }),
      more: fc.boolean(),
      insert: fc.boolean(),
      hop: fc.boolean(),
    }),
    fc.record({ kind: fc.constant("turn" as const), run: fc.nat(5), redo: fc.boolean() }),
    fc.record({
      kind: fc.constant("age" as const),
      share: fc.double({ min: 0, max: 1, noNaN: true }),
      days: fc.nat(4),
    }),
  ),
  { minLength: 3, maxLength: 9 },
)

async function landed(deck: string, edit: Record<string, unknown>) {
  const answer =
    (edit.author as doom.Author).kind === "agent"
      ? await editDoom(decks, { deck: named(deck), edit }, standIn(owner.email, edit.author as doom.Author))
      : await post(doomRoutes.edit.path, { deck, edit })
  if (answer.ok !== true) throw new Error(JSON.stringify(answer))
}

const onceless = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value), (key, held: unknown) => (key === "once" || key === "onces" ? undefined : held))

const unnamed = (answer: Record<string, unknown>) => {
  const { deck: _, ...rest } = answer
  return rest
}

async function seeded() {
  const deck = `trimprop${randomBytes(6).toString("hex")}`
  await post(doomRoutes.create.path, { deck })
  await landed(deck, {
    once: "frames",
    author: person,
    writes: [
      { node: second, prop: "type", value: "slide" },
      {
        node: second,
        prop: "parent",
        value: { id: startIds.row, at: doom.orderKeyBetween(place(startIds.row).at, null) },
      },
      ...frames.flatMap((frame, at) => [
        { node: frame, prop: "type", value: "frame" },
        { node: frame, prop: "parent", value: place(startIds.slide) },
        { node: frame, prop: "box", value: box(at * 300, at * 15) },
      ]),
    ],
  })
  return deck
}

async function play(deck: string, history: readonly Step[], runs: string[]) {
  for (const [at, step] of history.entries()) {
    if (step.kind === "move")
      await landed(deck, {
        once: `move-${String(at)}`,
        author: person,
        writes: [{ node: layers[step.layer]!, prop: "box", value: box(step.x) }],
      })
    else if (step.kind === "nest")
      await landed(deck, {
        once: `nest-${String(at)}`,
        author: person,
        writes: [{ node: startIds.title, prop: "parent", value: place(holders[step.into]!) }],
      })
    else if (step.kind === "drop")
      await landed(deck, {
        once: `drop-${String(at)}`,
        author: person,
        writes: [{ node: startIds.subtitle, prop: "parent", value: step.back ? place(startIds.slide) : null }],
      })
    else if (step.kind === "run") {
      const run = `run-${String(at)}`
      const author = { kind: "agent", id: agentId, run }
      const inserted = doom.nodeId(`n:${String(at)}`)
      await landed(deck, {
        once: `${run}-1`,
        author,
        phase: "start",
        writes: [{ node: layers[step.layer]!, prop: "box", value: box(step.x) }],
      })
      if (step.more || step.insert || step.hop)
        await landed(deck, {
          once: `${run}-2`,
          author,
          writes: [
            ...(step.more ? [{ node: layers[(step.layer + 1) % 3]!, prop: "box", value: box(step.x + 7) }] : []),
            ...(step.hop ? [{ node: startIds.title, prop: "parent", value: place(second) }] : []),
            ...(step.insert
              ? [
                  { node: inserted, prop: "type", value: "frame" },
                  { node: inserted, prop: "parent", value: place(frames[0]!) },
                  { node: inserted, prop: "box", value: box(step.x + 11) },
                ]
              : []),
          ],
        })
      await landed(deck, { once: `${run}-stop`, author, phase: "stop", writes: [] })
      runs.push(run)
    } else if (step.kind === "turn" && runs.length > 0)
      await tool("undo_run", { deck, runId: runs[step.run % runs.length]!, ...(step.redo ? { redo: true } : {}) })
    else if (step.kind === "age") {
      const { rev } = (await post(doomRoutes.open.path, { deck })).fold as { rev: number }
      await admin.query("update deck.doom_edit set landed = now() - $3::interval where deck = $1 and rev <= $2", [
        deck,
        Math.floor(step.share * rev),
        ages[step.days],
      ])
    }
  }
}

async function shown(deck: string) {
  const { fold } = await post(doomRoutes.open.path, { deck })
  const { onces: _, ...kept } = fold as Record<string, unknown>
  return kept
}

async function readers(deck: string, runs: readonly string[]) {
  const records = []
  for (const run of runs) {
    const record = unnamed(await post(doomRoutes.run.path, { deck, run }))
    const edits = record.ok === true ? (record.edits as readonly { rev: number }[]) : []
    const positions =
      edits.length === 0
        ? undefined
        : await runPositions(decks, { deck: named(deck), rev: edits[0]!.rev - 1, nodes: layers }, owner.email)
    records.push({
      record,
      positions: layers.map((layer) => [positions?.parent(layer), positions?.rotation(layer)]),
    })
  }
  return { records, times: unnamed(await post(doomRoutes.runs.path, { deck, runs })), fold: await shown(deck) }
}

const floorOf = async (deck: string) =>
  (await admin.query<{ trimmed: number }>("select trimmed from deck.doom where id = $1", [deck])).rows[0]!.trimmed

it(
  "gives every run undo and redo the same deck after a trim, and refuses after it only what was refused before",
  { timeout: 600_000 },
  async () => {
    await fc.assert(
      fc.asyncProperty(steps, async (history) => {
        const whole = await seeded()
        const trimmed = await seeded()
        const runs: string[] = []
        await play(whole, history, runs)
        await play(trimmed, history, [])
        const { rev } = (await shown(trimmed)) as { rev: number }
        const since = async () => {
          const answers = []
          for (let cursor = 0; cursor <= rev; cursor += 1)
            answers.push(await post(doomRoutes.since.path, { deck: trimmed, rev: cursor }))
          return answers
        }
        const before = { readers: await readers(trimmed, runs), since: await since() }
        while ((await trimHistory(decks, named(trimmed))).length > 0);
        const floor = await floorOf(trimmed)

        expect(await readers(trimmed, runs)).toEqual(before.readers)
        expect(onceless((await readers(whole, runs)).records)).toEqual(onceless(before.readers.records))
        for (const [cursor, kept] of (await since()).entries())
          if (cursor < floor) expect(kept).toMatchObject({ ok: false, refusal: "cursor" })
          else expect(kept).toEqual(before.since[cursor])
        for (const redo of [false, true])
          for (const run of runs) {
            const turn = { runId: run, ...(redo ? { redo: true } : {}) }
            const after = unnamed(await tool("undo_run", { deck: trimmed, ...turn }))
            expect(onceless(after)).toEqual(onceless(unnamed(await tool("undo_run", { deck: whole, ...turn }))))
            expect(onceless(await shown(trimmed))).toEqual(onceless(await shown(whole)))
          }
      }),
      { numRuns: 12 },
    )
  },
)
